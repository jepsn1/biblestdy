import { createHash, generateKeyPairSync, verify } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { appleClientSecret } from './apple';
import { publicOptions, signInConfigFrom } from './sign-in-config';

const { privateKey, publicKey } = generateKeyPairSync('ec', {
  namedCurve: 'P-256',
});
const pem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
const PROD = 'https://biblestdy.com';
const APPLE = {
  APPLE_TEAM_ID: 'TEAM123456',
  APPLE_KEY_ID: 'KEY1234567',
  APPLE_PRIVATE_KEY: pem.replaceAll('\n', '\\n'),
};

describe('sign-in config from env', () => {
  it('offers no Google and no Apple without keys', () => {
    const o = publicOptions(signInConfigFrom({}, PROD));
    expect(o).toEqual({
      google: null,
      apple: null,
      passkey: { rpId: 'wellwornbible.com' },
    });
  });

  it('passkeys: localhost in dev, the env wins', () => {
    const dev = signInConfigFrom({}, 'http://localhost:5321').passkey;
    expect(dev).toEqual({
      rpId: 'localhost',
      origins: ['http://localhost:5321'],
    });
    const other = signInConfigFrom({ PASSKEY_RP_ID: 'x.org' }, PROD).passkey;
    expect(other).toEqual({ rpId: 'x.org', origins: ['https://x.org'] });
  });

  it("accepts the Android app's origin, worked out from its certificate", () => {
    const hash = createHash('sha256').update('cert').digest();
    const cert = hash.toString('hex').match(/../g)!.join(':');
    const { origins } = signInConfigFrom(
      { ANDROID_CERT_SHA256: cert },
      PROD,
    ).passkey;
    expect(origins).toContain(
      `android:apk-key-hash:${hash.toString('base64url')}`,
    );
  });

  it('Google: the website needs a secret, the app only its own id', () => {
    const app = signInConfigFrom({ GOOGLE_IOS_CLIENT_ID: 'ios' }, PROD);
    expect(publicOptions(app).google).toEqual({
      web: false,
      webClientId: null,
      iosClientId: 'ios',
    });
    const both = signInConfigFrom(
      {
        GOOGLE_CLIENT_ID: 'web',
        GOOGLE_CLIENT_SECRET: 'hush',
        GOOGLE_IOS_CLIENT_ID: 'ios',
      },
      PROD,
    );
    expect(both.google?.audiences).toEqual(['web', 'ios']);
    expect(publicOptions(both).google?.web).toBe(true);
    expect(JSON.stringify(publicOptions(both))).not.toContain('hush');
  });

  it('Apple: off with a missing or broken key, else a fresh signed secret', () => {
    expect(signInConfigFrom({ APPLE_TEAM_ID: 'T' }, PROD).apple).toBeNull();
    expect(
      signInConfigFrom({ ...APPLE, APPLE_PRIVATE_KEY: 'nope' }, PROD).apple,
    ).toBeNull();

    const apple = signInConfigFrom(APPLE, PROD).apple!;
    expect(apple.bundleId).toBe('com.biblestdy.app');
    const [head, body, signature] = appleClientSecret(apple, 'svc').split('.');
    expect(
      verify(
        'sha256',
        Buffer.from(`${head}.${body}`),
        { key: publicKey, dsaEncoding: 'ieee-p1363' },
        Buffer.from(signature, 'base64url'),
      ),
    ).toBe(true);
    const claims = JSON.parse(
      Buffer.from(body, 'base64url').toString(),
    ) as Record<string, unknown>;
    expect(claims).toMatchObject({ iss: 'TEAM123456', sub: 'svc' });
    expect(Number(claims.exp) - Number(claims.iat)).toBeLessThan(3600);
  });
});
