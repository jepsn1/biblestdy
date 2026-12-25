import { betterAuth } from 'better-auth';
import { memoryAdapter } from 'better-auth/adapters/memory';
import { emailOTP, magicLink } from 'better-auth/plugins';
import { describe, expect, it } from 'vitest';
import { baseURLFor } from './web-hosts';

const MAIN = 'https://main.test';
const EMAIL = 'reader@example.com';

function setup(extraHosts?: string) {
  const sent = { url: '', otp: '' };
  const auth = betterAuth({
    baseURL: baseURLFor(MAIN, extraHosts),
    secret: 'test-secret-test-secret-test-secret-123',
    database: memoryAdapter({
      user: [],
      session: [],
      account: [],
      verification: [],
    }),
    rateLimit: { enabled: false },
    // Better Auth skips its origin check under NODE_ENV=test; prod runs it
    advanced: { disableOriginCheck: false },
    plugins: [
      magicLink({
        sendMagicLink: ({ url }) => {
          sent.url = url;
          return Promise.resolve();
        },
      }),
      emailOTP({
        sendVerificationOTP: ({ otp }) => {
          sent.otp = otp;
          return Promise.resolve();
        },
      }),
    ],
  });
  const call = (host: string, path: string, body?: unknown, origin = host) =>
    auth.handler(
      new Request(`http://api:3001/api/auth${path}`, {
        method: body ? 'POST' : 'GET',
        headers: {
          host,
          cookie: 'x=1',
          ...(body
            ? {
                origin: `https://${origin}`,
                'content-type': 'application/json',
              }
            : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      }),
    );
  return { auth, sent, call };
}

async function signIn({ call, sent }: ReturnType<typeof setup>, host: string) {
  const send = await call(host, '/email-otp/send-verification-otp', {
    email: EMAIL,
    type: 'sign-in',
  });
  expect(send.status).toBe(200);
  return call(host, '/sign-in/email-otp', { email: EMAIL, otp: sent.otp });
}

describe('one app on several domains', () => {
  it.each(['main.test', 'second.test'])(
    'signs in with a code on %s, and the session is read back',
    async (host) => {
      const app = setup('second.test');
      const res = await signIn(app, host);
      expect(res.status).toBe(200);
      const cookie = res.headers.get('set-cookie')!;
      expect(cookie).toMatch(/^__Secure-better-auth\.session_token=/);
      expect(cookie).not.toMatch(/domain=/i);
      // The way SessionGuard asks
      const session = await app.auth.api.getSession({
        headers: new Headers({ host, cookie: cookie.split(';')[0] }),
      });
      expect(session?.user.email).toBe(EMAIL);
    },
  );

  it('keeps the cookie name a single domain has, so nobody is signed out', async () => {
    const name = async (extra?: string) =>
      (await signIn(setup(extra), 'main.test')).headers
        .get('set-cookie')!
        .split('=')[0];
    expect(await name('second.test')).toBe(await name());
  });

  it.each(['main.test', 'second.test'])(
    'the emailed link opens on %s and stays there',
    async (host) => {
      const { call, sent } = setup('second.test');
      await call(host, '/sign-in/magic-link', {
        email: EMAIL,
        callbackURL: '/notes',
      });
      const link = new URL(sent.url);
      expect(link.host).toBe(host);
      const res = await call(
        host,
        link.pathname.replace('/api/auth', '') + link.search,
      );
      expect(res.status).toBe(302);
      expect(res.headers.get('location')).toBe(`https://${host}/notes`);
    },
  );

  it('refuses a page on any other domain, and never links to one', async () => {
    const { call, sent } = setup('second.test');
    const body = { email: EMAIL, callbackURL: '/' };
    const bad = await call(
      'main.test',
      '/sign-in/magic-link',
      body,
      'evil.test',
    );
    expect(bad.status).toBe(403);
    await call('evil.test', '/sign-in/magic-link', body, 'main.test');
    expect(new URL(sent.url).host).toBe('main.test');
  });

  it('is the plain address when there are no extra domains', () => {
    expect(baseURLFor(MAIN, undefined)).toBe(MAIN);
    expect(baseURLFor(MAIN, ' , ')).toBe(MAIN);
  });
});
