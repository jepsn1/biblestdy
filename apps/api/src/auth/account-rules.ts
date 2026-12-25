import type { BetterAuthPlugin } from 'better-auth';
import {
  APIError,
  createAuthMiddleware,
  getSessionFromCtx,
} from 'better-auth/api';
import { setRequestCookie } from 'better-auth/cookies';
import { symmetricEncrypt } from 'better-auth/crypto';
import { appleRefreshToken } from './apple';
import { countTry, forgetTries, triesUsedUp } from './attempts';
import type { AppleConfig } from './sign-in-config';

/** Apple's "Hide My Email": the address works only while Apple is connected. */
export const isAppleRelay = (email: string) =>
  email.toLowerCase().endsWith('@privaterelay.appleid.com');

const fail = (
  status: 'BAD_REQUEST' | 'FORBIDDEN' | 'UNAUTHORIZED' | 'TOO_MANY_REQUESTS',
  code: string,
  message: string,
) => new APIError(status, { code, message });

/**
 * Our own rules on top of Better Auth (docs/login.md, "The rules").
 *
 * A password is stored only together with a right e-mail code: the code
 * sign-in takes `newPassword` along. That is both "create a password" and
 * "forgot password", so no password can lie waiting on an address nobody has
 * proven, and the two can't be told apart from outside.
 */
export function accountRules(apple: AppleConfig | null): BetterAuthPlugin {
  return {
    id: 'account-rules',
    hooks: {
      before: [
        {
          // Tries per address (attempts.ts), on top of those per IP
          matcher: (ctx) =>
            ctx.path === '/sign-in/email' && emailIn(ctx.body) !== null,
          handler: createAuthMiddleware(async (ctx) => {
            if (await countTry(ctx.context, 'password', emailIn(ctx.body)!))
              return;
            throw fail(
              'TOO_MANY_REQUESTS',
              'TOO_MANY_PASSWORD_TRIES',
              'Too many tries',
            );
          }),
        },
        {
          matcher: (ctx) => ctx.path === '/email-otp/send-verification-otp',
          handler: createAuthMiddleware(async (ctx) => {
            // The other types belong to routes that are off, and are mailed
            // to addresses with an account only
            if (
              (ctx.body as { type?: unknown } | undefined)?.type !== 'sign-in'
            )
              throw fail('BAD_REQUEST', 'INVALID_TYPE', 'Sign-in codes only');
            const email = emailIn(ctx.body);
            if (email && (await triesUsedUp(ctx.context, 'code', email)))
              underAttack.add(ctx.context);
          }),
        },
        {
          // Checked first: a short password mustn't use up the code
          matcher: (ctx) =>
            ctx.path === '/sign-in/email-otp' && hasNewPassword(ctx.body),
          handler: createAuthMiddleware((ctx) => {
            const { newPassword } = ctx.body as { newPassword: unknown };
            const { minPasswordLength: min, maxPasswordLength: max } =
              ctx.context.password.config;
            if (typeof newPassword !== 'string')
              throw fail('BAD_REQUEST', 'INVALID_PASSWORD', 'Not a password');
            if (newPassword.length < min)
              throw fail('BAD_REQUEST', 'PASSWORD_TOO_SHORT', 'Too short');
            if (newPassword.length > max)
              throw fail('BAD_REQUEST', 'PASSWORD_TOO_LONG', 'Too long');
            return Promise.resolve();
          }),
        },
        {
          matcher: (ctx) =>
            ctx.path === '/sign-in/email-otp' && emailIn(ctx.body) !== null,
          handler: createAuthMiddleware(async (ctx) => {
            await countTry(ctx.context, 'code', emailIn(ctx.body)!);
          }),
        },
        {
          // As Better Auth's own fresh-session check on passkeys: a new way in
          // outlives the session that added it
          matcher: (ctx) => ctx.path === '/link-social',
          handler: createAuthMiddleware(async (ctx) => {
            const session = await sessionOf(ctx);
            if (!session) throw fail('UNAUTHORIZED', 'UNAUTHORIZED', 'No');
            const age =
              Date.now() - new Date(session.session.createdAt).getTime();
            if (age >= ctx.context.sessionConfig.freshAge * 1000)
              throw fail('FORBIDDEN', 'SESSION_NOT_FRESH', 'Sign in again');
          }),
        },
        {
          matcher: (ctx) =>
            ctx.path === '/unlink-account' &&
            (ctx.body as { providerId?: string } | undefined)?.providerId ===
              'apple',
          handler: createAuthMiddleware(async (ctx) => {
            const session = await sessionOf(ctx);
            if (!session) throw fail('UNAUTHORIZED', 'UNAUTHORIZED', 'No');
            if (isAppleRelay(session.user.email))
              throw fail(
                'BAD_REQUEST',
                'LAST_WAY_IN',
                'This address depends on Apple',
              );
          }),
        },
      ],
      after: [
        {
          // The owner is in. A right code opens a resting password too
          matcher: (ctx) =>
            (ctx.path === '/sign-in/email' ||
              ctx.path === '/sign-in/email-otp') &&
            emailIn(ctx.body) !== null,
          handler: createAuthMiddleware(async (ctx) => {
            if (!ctx.context.newSession) return;
            const email = emailIn(ctx.body)!;
            await forgetTries(ctx.context, 'password', email);
            if (ctx.path === '/sign-in/email-otp')
              await forgetTries(ctx.context, 'code', email);
          }),
        },
        {
          matcher: (ctx) =>
            ctx.path === '/sign-in/email-otp' && hasNewPassword(ctx.body),
          handler: createAuthMiddleware(async (ctx) => {
            const signedIn = ctx.context.newSession;
            if (!signedIn) return; // the code was wrong
            const { internalAdapter, password } = ctx.context;
            const userId = signedIn.user.id;
            const hash = await password.hash(
              (ctx.body as { newPassword: string }).newPassword,
            );
            const old = (await internalAdapter.findAccounts(userId)).find(
              (a) => a.providerId === 'credential',
            );
            if (!old) {
              await internalAdapter.createAccount({
                userId,
                providerId: 'credential',
                accountId: userId,
                password: hash,
              });
              return;
            }
            await internalAdapter.updateAccount(old.id, { password: hash });
            // Whoever knew the old one is out
            const others = (await internalAdapter.listSessions(userId))
              .map((s) => s.token)
              .filter((t) => t !== signedIn.session.token);
            if (others.length) await internalAdapter.deleteSessions(others);
          }),
        },
        {
          // The app's Apple sign-in: its one-time code is worth a refresh token
          matcher: (ctx) =>
            (ctx.path === '/sign-in/social' || ctx.path === '/link-social') &&
            appleCode(ctx.body) !== null,
          handler: createAuthMiddleware(async (ctx) => {
            if (!apple || ctx.context.returned instanceof APIError) return;
            const user = (
              ctx.context.newSession ?? (await getSessionFromCtx(ctx))
            )?.user;
            if (!user) return;
            const { idToken } = ctx.body as { idToken?: { token: string } };
            const sub = subjectOf(idToken?.token);
            const account = (
              await ctx.context.internalAdapter.findAccounts(user.id)
            ).find((a) => a.providerId === 'apple' && a.accountId === sub);
            if (!account) return;
            const token = await appleRefreshToken(apple, appleCode(ctx.body)!);
            if (!token) return;
            await ctx.context.internalAdapter.updateAccount(account.id, {
              refreshToken: await symmetricEncrypt({
                key: ctx.context.secretConfig,
                data: token,
              }),
            });
          }),
        },
      ],
    },
  };
}

/** Requests for a code to an address someone is guessing at. */
const underAttack = new WeakSet<object>();
export const isUnderAttack = (ctx: object | undefined) =>
  !!ctx && underAttack.has(ctx);

/** The session, the app's too: a hook that runs before the route doesn't get
 * the cookie that shell-bearer.ts makes of the app's header. */
function sessionOf(ctx: Parameters<typeof getSessionFromCtx>[0]) {
  const header = ctx.headers?.get('authorization');
  if (!header || !/^bearer /i.test(header)) return getSessionFromCtx(ctx);
  const headers = new Headers(ctx.headers);
  let token = header.slice(7).trim();
  try {
    token = decodeURIComponent(token);
  } catch {
    // as it is, then: no session will fit it
  }
  // Its signature is checked like any cookie's
  const { name } = ctx.context.authCookies.sessionToken;
  setRequestCookie(headers, name, token);
  return getSessionFromCtx({ ...ctx, headers });
}

function emailIn(body: unknown): string | null {
  const email = (body as { email?: unknown } | undefined)?.email;
  return typeof email === 'string' && email ? email : null;
}

function hasNewPassword(body: unknown): boolean {
  return (
    (body as { newPassword?: unknown } | undefined)?.newPassword !== undefined
  );
}

function appleCode(body: unknown): string | null {
  const b = body as
    | { provider?: string; additionalData?: { authorizationCode?: unknown } }
    | undefined;
  const code = b?.additionalData?.authorizationCode;
  return b?.provider === 'apple' && typeof code === 'string' && code
    ? code
    : null;
}

/** Whose token this is; Better Auth has verified it by now. */
function subjectOf(jwt: string | undefined): string | null {
  try {
    const body = Buffer.from(jwt!.split('.')[1], 'base64url').toString();
    return (JSON.parse(body) as { sub?: string }).sub ?? null;
  } catch {
    return null;
  }
}
