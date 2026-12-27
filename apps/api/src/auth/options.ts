import { passkey } from '@better-auth/passkey';
import type { BetterAuthOptions } from 'better-auth';
import { APIError } from 'better-auth/api';
import { symmetricDecrypt } from 'better-auth/crypto';
import { emailOTP, magicLink } from 'better-auth/plugins';
import { SHELL_ORIGINS } from '../http/shell-cors';
import { accountRules, isUnderAttack } from './account-rules';
import { appleClientSecret, revokeAppleToken } from './apple';
import { makeCode } from './attempts';
import { emailLanguage, type EmailLanguage } from './email';
import { AUTH_IP_ADDRESS, AUTH_RATE_LIMIT } from './rate-limit';
import { shellBearer } from './shell-bearer';
import type { SignInConfig } from './sign-in-config';

/** How long a sign-in lasts without a visit. */
export const STAY_SIGNED_IN_S = 90 * 24 * 60 * 60;

/** Better Auth routes we don't use. Each would be a second, laxer way to do
 * what account-rules.ts does, or would tell who has an account. */
export const DISABLED_PATHS = [
  '/sign-up/email',
  '/request-password-reset',
  '/reset-password',
  '/verify-password',
  '/send-verification-email',
  '/verify-email',
  '/change-email',
  '/delete-user',
  '/get-access-token',
  '/refresh-token',
  '/account-info',
  '/email-otp/check-verification-otp',
  '/email-otp/verify-email',
  '/email-otp/request-password-reset',
  '/email-otp/reset-password',
  '/email-otp/request-email-change',
  '/email-otp/change-email',
  '/forget-password/email-otp',
];

type SendPart = (
  email: string,
  part: { url?: string; otp?: string },
  lang: EmailLanguage,
) => void;

/** Of a provider's tokens only Apple's refresh token is of use (it revokes
 * the tie on deletion); the rest is personal data we don't need. */
function leanTokens<T extends Record<string, unknown>>(data: T): { data: T } {
  const lean: Record<string, unknown> = { ...data };
  for (const key of ['accessToken', 'idToken', 'accessTokenExpiresAt'])
    if (lean[key]) lean[key] = null;
  return { data: lean as T };
}

/**
 * The whole sign-in set-up, without the database, so tests run the real one
 * on an in-memory adapter. Ways in: e-mailed code or link, password, Google,
 * Apple, passkey. The rules behind it: docs/login.md.
 */
export function authOptions({
  webUrl,
  shellOrigins = SHELL_ORIGINS,
  config,
  send,
}: {
  webUrl: string;
  shellOrigins?: readonly string[];
  config: SignInConfig;
  send: SendPart;
}) {
  const { google, apple } = config;
  // No profile picture: it's never shown
  const mapProfileToUser = () => ({ image: undefined });
  return {
    appName: 'Well-Worn Bible',
    user: {
      additionalFields: {
        // Last-used highlight color; the "Highlight" button applies this.
        defaultHighlightColor: {
          type: 'string',
          required: false,
          defaultValue: 'gold',
        },
      },
    },
    // Counted from the last visit, renewed once a day (owner, 2026-12-27)
    session: { expiresIn: STAY_SIGNED_IN_S },
    emailAndPassword: {
      enabled: true,
      // A password comes with an e-mail code (account-rules.ts), never before
      disableSignUp: true,
      requireEmailVerification: true,
      minPasswordLength: 8,
      maxPasswordLength: 256,
    },
    socialProviders: {
      ...(google && {
        google: {
          clientId: google.audiences,
          clientSecret: google.clientSecret ?? '',
          prompt: 'select_account' as const,
          mapProfileToUser,
        },
      }),
      ...(apple && {
        // A function: the options object must reach Better Auth uncopied, or
        // the getter would be read once and its secret grow stale
        apple: () =>
          Promise.resolve({
            clientId: apple.webClientId ?? apple.bundleId,
            audience: [apple.bundleId, apple.webClientId].filter(
              (x): x is string => !!x,
            ),
            get clientSecret() {
              return appleClientSecret(
                apple,
                apple.webClientId ?? apple.bundleId,
              );
            },
            mapProfileToUser,
          }),
      }),
    },
    account: {
      encryptOAuthTokens: true,
      accountLinking: {
        enabled: true,
        // No trustedProviders: only an address the provider has verified
        // opens an existing account. From Settings the signed-in reader may
        // connect a Google or Apple account with another address
        allowDifferentEmails: true,
        // The e-mailed code always works (account-rules.ts has the exception)
        allowUnlinkingAll: true,
      },
    },
    databaseHooks: {
      user: {
        create: {
          // eslint-disable-next-line @typescript-eslint/require-await
          before: async (user) => {
            if (user.emailVerified) return;
            throw new APIError('FORBIDDEN', {
              code: 'EMAIL_NOT_VERIFIED',
              message: 'email not verified',
            });
          },
        },
      },
      account: {
        create: { before: (data) => Promise.resolve(leanTokens(data)) },
        update: { before: (data) => Promise.resolve(leanTokens(data)) },
        delete: {
          // Disconnected in Settings: Apple hears it too
          after: async (row, ctx) => {
            if (!apple || !ctx || row.providerId !== 'apple') return;
            if (!row.refreshToken) return;
            const token = await symmetricDecrypt({
              key: ctx.context.secretConfig,
              data: row.refreshToken,
            });
            await revokeAppleToken(apple, token);
          },
        },
      },
    },
    plugins: [
      magicLink({
        sendMagicLink: ({ email, url }, ctx) => {
          send(email, { url }, emailLanguage(ctx));
          return Promise.resolve();
        },
      }),
      emailOTP({
        generateOTP: (_, ctx) => makeCode(isUnderAttack(ctx?.context)),
        sendVerificationOTP: ({ email, otp }, ctx) => {
          send(email, { otp }, emailLanguage(ctx));
          return Promise.resolve();
        },
      }),
      passkey({
        rpID: config.passkey.rpId,
        rpName: 'Well-Worn Bible',
        origin: config.passkey.origins,
        // Kept on the device, so signing in needs no address
        authenticatorSelection: {
          residentKey: 'required',
          userVerification: 'preferred',
        },
      }),
      accountRules(apple),
      // The Capacitor shell's session transport (#18); web stays on cookies
      shellBearer(shellOrigins),
    ],
    disabledPaths: DISABLED_PATHS,
    // The web origin, plus the Capacitor shell's (http/shell-cors.ts) — its
    // sign-in POSTs carry Origin: capacitor://localhost (iOS) / https://localhost
    // Apple posts its answer from its own site
    trustedOrigins: [
      webUrl,
      ...shellOrigins,
      ...(apple ? ['https://appleid.apple.com'] : []),
    ],
    // Per-IP throttling (rate-limit.ts), keyed on the proxy-resolved client IP
    // (http/client-ip.ts).
    rateLimit: AUTH_RATE_LIMIT,
    advanced: { ipAddress: AUTH_IP_ADDRESS },
  } satisfies BetterAuthOptions;
}
