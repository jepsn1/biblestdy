import { createPrivateKey } from 'node:crypto';
import { Logger } from '@nestjs/common';

/**
 * Which ways of signing in this server offers, from env (docs/login.md lists
 * the names). A provider without all its keys is null: no button, no route.
 */
export interface GoogleConfig {
  /** Website client; null = the redirect can't run, native sign-in still can. */
  webClientId: string | null;
  clientSecret: string | null;
  iosClientId: string | null;
  /** Every client id an ID token may be made out to, the website's first. */
  audiences: string[];
}

export interface AppleConfig {
  /** The Services ID; null = native sign-in only. */
  webClientId: string | null;
  bundleId: string;
  teamId: string;
  keyId: string;
  /** PEM. */
  privateKey: string;
}

export interface PasskeyConfig {
  rpId: string;
  /** Where a passkey may be used from: the site, and the Android app. */
  origins: string[];
}

export interface SignInConfig {
  google: GoogleConfig | null;
  apple: AppleConfig | null;
  passkey: PasskeyConfig;
}

/** What the client may know (GET /api/sign-in-options): no secrets. */
export interface SignInOptions {
  google: {
    web: boolean;
    webClientId: string | null;
    iosClientId: string | null;
  } | null;
  apple: { web: boolean } | null;
  passkey: { rpId: string };
}

type Env = Record<string, string | undefined>;

const PRODUCT_DOMAIN = 'wellwornbible.com';
export const BUNDLE_ID = 'com.biblestdy.app';

const logger = new Logger('SignIn');
export const read = (env: Env, name: string) => env[name]?.trim() || null;

/** The .p8's text, its line breaks as they are or written \n; null, and
 * `problem` in the log, when it isn't a key: the server still starts. */
export function pem(raw: string, problem: string): string | null {
  const text = raw.replace(/^["']|["']$/g, '').replaceAll('\\n', '\n');
  try {
    createPrivateKey(text);
    return text;
  } catch {
    logger.error(problem);
    return null;
  }
}

function google(env: Env): GoogleConfig | null {
  const id = read(env, 'GOOGLE_CLIENT_ID');
  const secret = read(env, 'GOOGLE_CLIENT_SECRET');
  const ios = read(env, 'GOOGLE_IOS_CLIENT_ID');
  const android = read(env, 'GOOGLE_ANDROID_CLIENT_ID');
  const audiences = [id, ios, android].filter((x): x is string => !!x);
  if (audiences.length === 0) return null;
  return { webClientId: id, clientSecret: secret, iosClientId: ios, audiences };
}

function apple(env: Env): AppleConfig | null {
  const teamId = read(env, 'APPLE_TEAM_ID');
  const keyId = read(env, 'APPLE_KEY_ID');
  const raw = read(env, 'APPLE_PRIVATE_KEY');
  // The key also for the app alone: deleting an account must be able to
  // revoke its tie with Apple
  if (!teamId || !keyId || !raw) return null;
  const privateKey = pem(
    raw,
    'APPLE_PRIVATE_KEY is not a readable key: Apple is off',
  );
  if (!privateKey) return null;
  return {
    webClientId: read(env, 'APPLE_CLIENT_ID'),
    bundleId: read(env, 'APPLE_BUNDLE_ID') ?? BUNDLE_ID,
    teamId,
    keyId,
    privateKey,
  };
}

/** The signing certificates' SHA-256s (`AA:BB:…`, comma-separated). */
export function androidCerts(env: Env): string[] {
  return (env.ANDROID_CERT_SHA256 ?? '')
    .split(',')
    .map((c) => c.trim().toUpperCase())
    .filter((c) => /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(c));
}

function passkey(env: Env, webUrl: string): PasskeyConfig {
  const { hostname, origin } = new URL(webUrl);
  const local = hostname === 'localhost';
  const rpId =
    read(env, 'PASSKEY_RP_ID') ?? (local ? 'localhost' : PRODUCT_DOMAIN);
  return {
    rpId,
    origins: [
      rpId === 'localhost' ? origin : `https://${rpId}`,
      ...androidCerts(env).map(
        (c) =>
          `android:apk-key-hash:${Buffer.from(c.replaceAll(':', ''), 'hex').toString('base64url')}`,
      ),
    ],
  };
}

export function signInConfigFrom(env: Env, webUrl: string): SignInConfig {
  return {
    google: google(env),
    apple: apple(env),
    passkey: passkey(env, webUrl),
  };
}

export function publicOptions(config: SignInConfig): SignInOptions {
  const { google: g, apple: a } = config;
  return {
    google: g && {
      web: Boolean(g.webClientId && g.clientSecret),
      webClientId: g.webClientId,
      iosClientId: g.iosClientId,
    },
    apple: a && { web: Boolean(a.webClientId) },
    passkey: { rpId: config.passkey.rpId },
  };
}
