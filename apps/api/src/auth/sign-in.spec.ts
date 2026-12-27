import { generateKeyPairSync, sign, type KeyObject } from 'node:crypto';
import { betterAuth } from 'better-auth';
import { memoryAdapter } from 'better-auth/adapters/memory';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { authOptions } from './options';
import { signInConfigFrom } from './sign-in-config';

/**
 * The real sign-in set-up (options.ts, account-rules.ts) on an in-memory
 * database. Google's and Apple's servers are stood in for: tokens are signed
 * with keys made here, and `fetch` hands out the public halves.
 */
const WEB = 'http://localhost:5173';
const SHELL = 'capacitor://localhost';
const PASS = 'correct horse battery staple';

const keys = generateKeyPairSync('rsa', { modulusLength: 2048 });
const ec = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const b64 = (v: object) => Buffer.from(JSON.stringify(v)).toString('base64url');

function idToken(claims: object, key: KeyObject = keys.privateKey) {
  const now = Math.floor(Date.now() / 1000);
  const body = `${b64({ alg: 'RS256', kid: 'k1', typ: 'JWT' })}.${b64({ iat: now, exp: now + 600, ...claims })}`;
  return `${body}.${sign('sha256', Buffer.from(body), key).toString('base64url')}`;
}
const google = (claims: object) =>
  idToken({
    iss: 'https://accounts.google.com',
    aud: 'google-ios',
    ...claims,
  });
const apple = (claims: object) =>
  idToken({
    iss: 'https://appleid.apple.com',
    aud: 'com.biblestdy.app',
    ...claims,
  });

type Row = Record<string, unknown>;
interface Tables {
  user: Row[];
  session: Row[];
  account: Row[];
  verification: Row[];
  passkey: Row[];
  rateLimit: Row[];
}

/** What was posted to Apple: path and form. */
const toApple: { path: string; form: Record<string, string> }[] = [];

function make() {
  const codes = new Map<string, string>();
  const links = new Map<string, string>();
  const tables: Tables = {
    user: [],
    session: [],
    account: [],
    verification: [],
    passkey: [],
    rateLimit: [],
  };
  const auth = betterAuth({
    ...authOptions({
      webUrl: WEB,
      shellOrigins: [SHELL],
      config: signInConfigFrom(
        {
          GOOGLE_CLIENT_ID: 'google-web',
          GOOGLE_CLIENT_SECRET: 'x',
          GOOGLE_IOS_CLIENT_ID: 'google-ios',
          APPLE_CLIENT_ID: 'com.biblestdy.app.web',
          APPLE_TEAM_ID: 'T',
          APPLE_KEY_ID: 'K',
          APPLE_PRIVATE_KEY: ec.privateKey
            .export({ type: 'pkcs8', format: 'pem' })
            .toString(),
        },
        WEB,
      ),
      send: (email, { otp, url }) => {
        if (otp) codes.set(email, otp);
        if (url) links.set(email, url);
      },
    }),
    baseURL: WEB,
    secret: 'test-secret-test-secret-test-secret-123',
    database: memoryAdapter(tables as unknown as Record<string, Row[]>),
    // Per IP off; the tries per address (attempts.ts) live in its table
    rateLimit: { enabled: false, storage: 'database' },
    advanced: { disableOriginCheck: false },
    logger: { disabled: true },
  });

  async function call(
    path: string,
    body?: unknown,
    { cookie, bearer, origin = WEB, headers = {} }: Who = {},
  ) {
    const res = await auth.handler(
      new Request(`${WEB}/api/auth${path}`, {
        method: body ? 'POST' : 'GET',
        headers: {
          origin,
          ...(body ? { 'content-type': 'application/json' } : {}),
          ...(cookie ? { cookie } : {}),
          ...(bearer ? { authorization: `Bearer ${bearer}` } : {}),
          ...headers,
        },
        body: body ? JSON.stringify(body) : undefined,
      }),
    );
    const text = await res.text();
    return {
      status: res.status,
      headers: res.headers,
      body: (text ? JSON.parse(text) : null) as Row | null,
      cookie: res.headers
        .getSetCookie()
        .map((c) => c.split(';')[0])
        .join('; '),
    };
  }
  async function sendCode(email: string) {
    // The newest code counts, by the millisecond: here a wrong try and the next
    // code can share one, and the old code would win
    const now = Date.now();
    while (Date.now() === now) await new Promise((r) => setTimeout(r, 1));
    return call('/email-otp/send-verification-otp', { email, type: 'sign-in' });
  }
  /** Code sign-in, with a password to set or without. */
  async function byCode(email: string, newPassword?: string, who?: Who) {
    await sendCode(email);
    return call(
      '/sign-in/email-otp',
      { email, otp: codes.get(email), newPassword },
      who,
    );
  }
  const byPassword = (email: string, password: string) =>
    call('/sign-in/email', { email, password });
  const social = (provider: string, token: string, extra: object = {}) =>
    call('/sign-in/social', { provider, idToken: { token }, ...extra });
  const signedIn = async (who: Pick<Who, 'cookie' | 'bearer' | 'origin'>) =>
    (await call('/get-session', undefined, who)).body !== null;
  /** An account someone else prepared: a password, the address unproven. */
  function squat(email: string) {
    const now = new Date();
    const id = 'squatter';
    tables.user.push({
      id,
      email,
      name: '',
      emailVerified: false,
      createdAt: now,
      updatedAt: now,
    });
    return auth.$context.then(async (ctx) => {
      await ctx.internalAdapter.createAccount({
        userId: id,
        providerId: 'credential',
        accountId: id,
        password: await ctx.password.hash('squatters password'),
      });
    });
  }
  return {
    auth,
    tables,
    codes,
    links,
    call,
    sendCode,
    byCode,
    byPassword,
    social,
    signedIn,
    squat,
  };
}
interface Who {
  cookie?: string;
  bearer?: string;
  origin?: string;
  headers?: Record<string, string>;
}

const realFetch = globalThis.fetch;
beforeEach(() => {
  toApple.length = 0;
  vi.stubGlobal(
    'fetch',
    (input: string | URL | Request, init?: RequestInit) => {
      const url = String(input instanceof Request ? input.url : input);
      if (/oauth2\/v3\/certs|appleid\.apple\.com\/auth\/keys/.test(url)) {
        const jwk = keys.publicKey.export({ format: 'jwk' });
        return Promise.resolve(
          Response.json({ keys: [{ ...jwk, kid: 'k1', alg: 'RS256' }] }),
        );
      }
      if (url.startsWith('https://appleid.apple.com/auth/')) {
        toApple.push({
          path: new URL(url).pathname,
          form: Object.fromEntries(
            init?.body as URLSearchParams as unknown as Iterable<
              [string, string]
            >,
          ),
        });
        return Promise.resolve(
          Response.json({ refresh_token: 'apple-refresh' }),
        );
      }
      throw new Error(`No network in tests: ${url}`);
    },
  );
});
afterEach(() => vi.stubGlobal('fetch', realFetch));

describe('staying signed in', () => {
  const DAY = 24 * 60 * 60 * 1000;
  const daysLeft = (row: Row) =>
    Math.round((+new Date(row.expiresAt as Date) - Date.now()) / DAY);

  it('90 days from the last visit; a sign-in from before that joins at its next', async () => {
    const t = make();
    const { cookie, headers } = await t.byCode('stay@example.com');
    expect(headers.getSetCookie().join()).toContain(`Max-Age=${90 * 86_400}`);
    expect(daysLeft(t.tables.session[0])).toBe(90);
    t.tables.session[0].expiresAt = new Date(Date.now() + 3 * DAY);
    expect(await t.signedIn({ cookie })).toBe(true);
    expect(daysLeft(t.tables.session[0])).toBe(90);
  });
});

describe('password', () => {
  it('is created together with a right code, and then opens the account', async () => {
    const t = make();
    const first = await t.byCode('ruth@example.com', PASS);
    expect(first.status).toBe(200);
    expect(await t.signedIn({ cookie: first.cookie })).toBe(true);
    const again = await t.byPassword('Ruth@example.com', PASS);
    expect(again.status).toBe(200);
    expect(t.tables.user).toHaveLength(1);
    expect(t.tables.user[0].emailVerified).toBe(true);
    expect(JSON.stringify(t.tables.account)).not.toContain(PASS);
  });

  it('is not stored with a wrong code', async () => {
    const t = make();
    await t.sendCode('ruth@example.com');
    const res = await t.call('/sign-in/email-otp', {
      email: 'ruth@example.com',
      otp: 'nope',
      newPassword: PASS,
    });
    expect(res.status).toBe(400);
    expect(t.tables.account).toHaveLength(0);
    expect(t.tables.user).toHaveLength(0);
  });

  it('too short or too long is refused without using up the code', async () => {
    const t = make();
    await t.sendCode('ruth@example.com');
    const send = (newPassword: unknown) =>
      t.call('/sign-in/email-otp', {
        email: 'ruth@example.com',
        otp: t.codes.get('ruth@example.com'),
        newPassword,
      });
    expect((await send('1234567')).body?.code).toBe('PASSWORD_TOO_SHORT');
    expect((await send('x'.repeat(257))).body?.code).toBe('PASSWORD_TOO_LONG');
    expect((await send(12345678)).status).toBe(400);
    expect((await send('x'.repeat(256))).status).toBe(200);
  });

  it('a wrong password and an unknown address get the same answer', async () => {
    const t = make();
    await t.byCode('ruth@example.com', PASS);
    await t.byCode('codeonly@example.com');
    const answers = await Promise.all([
      t.byPassword('ruth@example.com', 'wrong password'),
      t.byPassword('nobody@example.com', 'wrong password'),
      t.byPassword('codeonly@example.com', 'wrong password'),
    ]);
    for (const a of answers) {
      expect(a.status).toBe(401);
      expect(a.body).toEqual(answers[0].body);
    }
  });

  it('asking for a code answers the same with and without an account', async () => {
    const t = make();
    await t.byCode('ruth@example.com', PASS);
    const known = await t.sendCode('ruth@example.com');
    const unknown = await t.sendCode('nobody@example.com');
    expect([known.status, known.body]).toEqual([unknown.status, unknown.body]);
  });

  it('reset: the old password and other devices are out, this one is in', async () => {
    const t = make();
    const phone = await t.byCode('ruth@example.com', PASS);
    const laptop = await t.byCode('ruth@example.com', 'a brand new one');
    expect(await t.signedIn({ cookie: phone.cookie })).toBe(false);
    expect(await t.signedIn({ cookie: laptop.cookie })).toBe(true);
    expect((await t.byPassword('ruth@example.com', PASS)).status).toBe(401);
    expect(
      (await t.byPassword('ruth@example.com', 'a brand new one')).status,
    ).toBe(200);
  });

  it("a code-only reader's first password signs nobody out", async () => {
    const t = make();
    const phone = await t.byCode('ruth@example.com');
    await t.byCode('ruth@example.com', PASS);
    expect(await t.signedIn({ cookie: phone.cookie })).toBe(true);
  });

  it('changing it asks for the current one', async () => {
    const t = make();
    const { cookie } = await t.byCode('ruth@example.com', PASS);
    const change = (currentPassword: string) =>
      t.call(
        '/change-password',
        { currentPassword, newPassword: 'another password' },
        { cookie },
      );
    expect((await change('wrong one')).status).toBe(400);
    expect((await change(PASS)).status).toBe(200);
  });

  it("Better Auth's own sign-up and reset routes are off", async () => {
    const t = make();
    await t.byCode('ruth@example.com');
    for (const path of [
      '/sign-up/email',
      '/request-password-reset',
      '/reset-password',
      '/verify-password',
      '/email-otp/verify-email',
      '/email-otp/reset-password',
      '/email-otp/check-verification-otp',
    ])
      expect(
        (
          await t.auth.handler(
            new Request(`${WEB}/api/auth${path}`, {
              method: 'POST',
              headers: { origin: WEB, 'content-type': 'application/json' },
              body: JSON.stringify({ email: 'ruth@example.com' }),
            }),
          )
        ).status,
      ).toBe(404);
  });
});

// 20+ real password hashes per test: slow on purpose, slower still in CI
describe('guessing, from any number of IPs', { timeout: 30_000 }, () => {
  const ruth = 'ruth@example.com';
  const guess = async (
    t: ReturnType<typeof make>,
    email: string,
    n: number,
  ) => {
    const seen: number[] = [];
    for (let i = 0; i < n; i++)
      seen.push((await t.byPassword(email, `no${i}`)).status);
    return seen;
  };
  const wrongCodes = async (t: ReturnType<typeof make>, n: number) => {
    for (let i = 0; i < n; i++) {
      if (i % 3 === 0) await t.sendCode(ruth);
      await t.call('/sign-in/email-otp', { email: ruth, otp: 'no' });
    }
  };

  it('rests the password after 20 tries, with or without an account', async () => {
    const t = make();
    await t.byCode(ruth, PASS);
    for (const email of [ruth, 'nobody@example.com']) {
      const seen = await guess(t, email, 21);
      expect(seen.slice(0, 20)).not.toContain(429);
      expect(seen[20]).toBe(429);
    }
    expect((await t.byPassword('RUTH@example.com', PASS)).status).toBe(429);
    expect(JSON.stringify(t.tables.rateLimit)).not.toContain('ruth');
  });

  it('all at once is no way round it', async () => {
    const t = make();
    await t.byCode(ruth, PASS);
    await guess(t, ruth, 1); // the row; Postgres keeps it single, memory doesn't
    const all = await Promise.all(
      Array.from({ length: 40 }, () => t.byPassword(ruth, 'no')),
    );
    expect(all.filter((a) => a.status === 401).length).toBe(19);
  });

  it('locks nobody out: a code works meanwhile and opens the password again', async () => {
    const t = make();
    await t.byCode(ruth, PASS);
    await guess(t, ruth, 25);
    expect((await t.byCode(ruth)).status).toBe(200);
    expect((await t.byPassword(ruth, PASS)).status).toBe(200);
  });

  it('…and an hour after the first try it opens by itself', async () => {
    const t = make();
    await t.byCode(ruth, PASS);
    await guess(t, ruth, 25);
    for (const row of t.tables.rateLimit)
      row.lastRequest = Number(row.lastRequest) - 3601_000;
    expect((await t.byPassword(ruth, PASS)).status).toBe(200);
  });

  it('codes grow longer after wrong ones, still work, and shrink again', async () => {
    const t = make();
    await t.sendCode(ruth);
    expect(t.codes.get(ruth)).toMatch(/^\d{6}$/);
    await wrongCodes(t, 6);
    const signedIn = await t.byCode(ruth);
    expect(t.codes.get(ruth)).toMatch(/^\d{10}$/);
    expect(signedIn.status).toBe(200);
    await t.sendCode(ruth);
    expect(t.codes.get(ruth)).toMatch(/^\d{6}$/);
  });

  it('mails sign-in codes only', async () => {
    const t = make();
    await t.byCode(ruth);
    t.codes.clear();
    for (const type of ['forget-password', 'email-verification'])
      expect(
        (
          await t.call('/email-otp/send-verification-otp', {
            email: ruth,
            type,
          })
        ).status,
      ).toBe(400);
    expect(t.codes.size).toBe(0);
  });
});

describe('one address, one account', () => {
  const who = { email: 'ruth@example.com', email_verified: true };

  it('code, password, Google, Apple and link open the same one', async () => {
    const t = make();
    await t.byCode(who.email, PASS);
    const g = await t.social('google', google({ sub: 'g1', ...who }));
    const a = await t.social('apple', apple({ sub: 'a1', ...who }));
    await t.call('/sign-in/magic-link', { email: who.email, callbackURL: '/' });
    expect([g.status, a.status]).toEqual([200, 200]);
    expect(t.tables.user).toHaveLength(1);
    expect(t.tables.account.map((x) => x.providerId).sort()).toEqual([
      'apple',
      'credential',
      'google',
    ]);
    expect((await t.byPassword(who.email, PASS)).status).toBe(200);
  });

  it('the other way round: Google first, then a code', async () => {
    const t = make();
    await t.social('google', google({ sub: 'g1', name: 'Ruth', ...who }));
    await t.byCode(who.email);
    expect(t.tables.user).toHaveLength(1);
    expect(t.tables.user[0].name).toBe('Ruth');
  });

  it('a password someone else left on the address dies when the owner proves it by code', async () => {
    const t = make();
    await t.squat(who.email);
    expect((await t.byPassword(who.email, 'squatters password')).status).toBe(
      403,
    );
    expect((await t.byCode(who.email)).status).toBe(200);
    expect((await t.byPassword(who.email, 'squatters password')).status).toBe(
      401,
    );
    expect(t.tables.account).toHaveLength(0);
  });

  it('…and the same by link', async () => {
    const t = make();
    await t.squat(who.email);
    await t.call('/sign-in/magic-link', { email: who.email, callbackURL: '/' });
    await t.auth.handler(new Request(t.links.get(who.email)!));
    expect((await t.byPassword(who.email, 'squatters password')).status).toBe(
      401,
    );
  });

  it('Google never joins an unproven account, and the squatter stays out', async () => {
    const t = make();
    await t.squat(who.email);
    const res = await t.social('google', google({ sub: 'g1', ...who }));
    expect(res.status).toBe(401);
    expect((await t.byPassword(who.email, 'squatters password')).status).toBe(
      403,
    );
    // The owner's way out of it: a code, and Google works from then on
    await t.byCode(who.email);
    expect(
      (await t.social('google', google({ sub: 'g1', ...who }))).status,
    ).toBe(200);
  });

  it("a Google account whose address isn't verified gets nowhere", async () => {
    const t = make();
    const token = google({
      sub: 'g9',
      email: who.email,
      email_verified: false,
    });
    expect((await t.social('google', token)).status).toBe(401);
    expect(t.tables.user).toHaveLength(0);
    await t.byCode(who.email);
    expect((await t.social('google', token)).status).toBe(401);
    expect(t.tables.account).toHaveLength(0);
  });

  it("refuses a token made out to another app, and one we can't verify", async () => {
    const t = make();
    const other = generateKeyPairSync('rsa', { modulusLength: 2048 });
    const bad = [
      google({ sub: 'g1', ...who, aud: 'someone-else' }),
      idToken(
        { iss: 'https://accounts.google.com', aud: 'google-web', ...who },
        other.privateKey,
      ),
    ];
    for (const token of bad)
      expect((await t.social('google', token)).status).toBe(401);
  });
});

describe('Apple', () => {
  const relay = 'x7k2@privaterelay.appleid.com';
  const token = () =>
    apple({ sub: 'a1', email: relay, email_verified: 'true' });
  const first = {
    idToken: undefined as unknown,
    additionalData: { authorizationCode: 'one-time' },
  };

  it('keeps the name it gives the first time, and a refresh token, encrypted', async () => {
    const t = make();
    await t.call('/sign-in/social', {
      ...first,
      provider: 'apple',
      idToken: {
        token: token(),
        user: { name: { firstName: 'Ruth', lastName: 'Moab' } },
      },
    });
    const again = await t.social('apple', token());
    expect(again.status).toBe(200);
    expect(t.tables.user).toHaveLength(1);
    expect(t.tables.user[0]).toMatchObject({ name: 'Ruth Moab', email: relay });
    const [row] = t.tables.account;
    expect(row.refreshToken).toBeTruthy();
    expect(row.refreshToken).not.toContain('apple-refresh');
    expect(row.idToken ?? null).toBeNull();
    expect(row.accessToken ?? null).toBeNull();
    expect(toApple).toHaveLength(1);
    expect(toApple[0]).toMatchObject({
      path: '/auth/token',
      form: { client_id: 'com.biblestdy.app', code: 'one-time' },
    });
  });

  it("can't be disconnected from a hidden address, its last way in", async () => {
    const t = make();
    const { cookie } = await t.social('apple', token());
    const res = await t.call(
      '/unlink-account',
      { providerId: 'apple', accountId: 'a1' },
      { cookie },
    );
    expect(res.body?.code).toBe('LAST_WAY_IN');
    expect(t.tables.account).toHaveLength(1);
  });

  it('…nor from the app, whose session comes in a header', async () => {
    const t = make();
    const signedIn = await t.call(
      '/sign-in/social',
      { provider: 'apple', idToken: { token: token() } },
      { origin: SHELL },
    );
    const res = await t.call(
      '/unlink-account',
      { providerId: 'apple' },
      { origin: SHELL, bearer: signedIn.headers.get('set-auth-token')! },
    );
    expect(res.body?.code).toBe('LAST_WAY_IN');
    expect(t.tables.account).toHaveLength(1);
  });

  it('connects to an account with another address, and lets go again', async () => {
    const t = make();
    const { cookie } = await t.byCode('ruth@example.com');
    const linked = await t.call(
      '/link-social',
      {
        provider: 'apple',
        idToken: { token: token() },
        additionalData: { authorizationCode: 'one-time' },
      },
      { cookie },
    );
    expect(linked.status).toBe(200);
    expect((await t.social('apple', token())).body?.user).toMatchObject({
      email: 'ruth@example.com',
    });
    await t.call(
      '/unlink-account',
      { providerId: 'apple', accountId: 'a1' },
      { cookie },
    );
    expect(t.tables.account).toHaveLength(0);
    const revoked = toApple.filter((c) => c.path === '/auth/revoke');
    expect(revoked.map((c) => c.form.token)).toEqual([
      'apple-refresh',
      'apple-refresh',
    ]);
    expect((await t.byCode('ruth@example.com')).status).toBe(200);
  });
});

describe('sessions', () => {
  it('the app connects Google while its session is fresh, not later', async () => {
    const t = make();
    const signedIn = await t.byCode('ruth@example.com', undefined, {
      origin: SHELL,
    });
    const bearer = signedIn.headers.get('set-auth-token')!;
    const link = (sub: string, token = bearer) =>
      t.call(
        '/link-social',
        {
          provider: 'google',
          idToken: {
            token: google({
              sub,
              email: 'r@example.com',
              email_verified: true,
            }),
          },
        },
        { origin: SHELL, bearer: token },
      );
    expect((await link('g1')).status).toBe(200);
    expect(t.tables.account).toHaveLength(1);
    for (const forged of [`${bearer}x`, bearer.split('.')[0], '%'])
      expect((await link('g2', forged)).status).toBe(401);
    for (const s of t.tables.session)
      s.createdAt = new Date(Date.now() - 25 * 3600_000);
    expect((await link('g2')).body?.code).toBe('SESSION_NOT_FRESH');
  });

  it('a new way in needs a session younger than a day', async () => {
    const t = make();
    const { cookie } = await t.byCode('ruth@example.com');
    for (const s of t.tables.session)
      s.createdAt = new Date(Date.now() - 25 * 3600_000);
    const link = await t.call(
      '/link-social',
      { provider: 'google', idToken: { token: google({ sub: 'g1' }) } },
      { cookie },
    );
    const key = await t.call('/passkey/generate-register-options', undefined, {
      cookie,
    });
    expect([link.body?.code, key.body?.code]).toEqual([
      'SESSION_NOT_FRESH',
      'SESSION_NOT_FRESH',
    ]);
  });

  it('the app gets its token from password, Google and Apple too; the web never', async () => {
    const t = make();
    const app = { origin: SHELL };
    const who = { email: 'ruth@example.com', email_verified: true };
    await t.byCode(who.email, PASS);
    const answers = [
      await t.call('/sign-in/email', { email: who.email, password: PASS }, app),
      await t.call(
        '/sign-in/social',
        {
          provider: 'google',
          idToken: { token: google({ sub: 'g1', ...who }) },
        },
        app,
      ),
      await t.call(
        '/sign-in/social',
        { provider: 'apple', idToken: { token: apple({ sub: 'a1', ...who }) } },
        app,
      ),
      await t.byCode(who.email, 'another password', app),
    ];
    const last = answers.at(-1)!;
    for (const a of answers)
      expect(a.headers.get('set-auth-token')).toMatch(/\./);
    expect(
      await t.signedIn({
        bearer: last.headers.get('set-auth-token')!,
        origin: SHELL,
      }),
    ).toBe(true);
    const web = await t.byPassword(who.email, 'another password');
    expect(web.headers.get('set-auth-token')).toBeNull();
  });

  it("the app carries a passkey's challenge in a header, the web in its cookie", async () => {
    const t = make();
    const app = { origin: SHELL };
    const path = '/passkey/generate-authenticate-options';
    const web = await t.call(path);
    expect(web.headers.get('set-auth-challenge')).toBeNull();

    const options = await t.call(path, undefined, app);
    const challenge = options.headers.get('set-auth-challenge')!;
    expect(challenge).toMatch(/\./);
    const verify = (headers: Record<string, string>) =>
      t.call(
        '/passkey/verify-authentication',
        { response: { id: 'unknown' } },
        { ...app, headers },
      );
    expect((await verify({})).body?.code).toBe('CHALLENGE_NOT_FOUND');
    expect(
      (await verify({ 'x-auth-challenge': challenge + 'x' })).body?.code,
    ).toBe('CHALLENGE_NOT_FOUND');
    // Known challenge, unknown passkey: one step further
    expect((await verify({ 'x-auth-challenge': challenge })).body?.code).toBe(
      'PASSKEY_NOT_FOUND',
    );
  });
});
