import { sign } from 'node:crypto';
import { Logger } from '@nestjs/common';
import type { AppleConfig } from './sign-in-config';

/**
 * What Apple wants beyond Better Auth: a client secret signed with our key,
 * and the tie cut when an account is deleted (App Store 5.1.1(v)).
 */
const APPLE = 'https://appleid.apple.com';
const TIMEOUT_MS = 5000;
const logger = new Logger('Apple');

const part = (value: object) =>
  Buffer.from(JSON.stringify(value)).toString('base64url');

/** A JWT signed with one of our .p8 keys (ES256), as Apple wants them. */
export function appleJwt(
  key: Pick<AppleConfig, 'keyId' | 'privateKey'>,
  claims: object,
): string {
  const body = [
    part({ alg: 'ES256', kid: key.keyId, typ: 'JWT' }),
    part(claims),
  ].join('.');
  const signature = sign('sha256', Buffer.from(body), {
    key: key.privateKey,
    dsaEncoding: 'ieee-p1363',
  }).toString('base64url');
  return `${body}.${signature}`;
}

/** Made when it is needed and good for five minutes: nothing to store, and
 * nothing that expires after six months. */
export function appleClientSecret(
  config: Pick<AppleConfig, 'teamId' | 'keyId' | 'privateKey'>,
  clientId: string,
  now = Date.now(),
): string {
  const iat = Math.floor(now / 1000);
  return appleJwt(config, {
    iss: config.teamId,
    iat,
    exp: iat + 300,
    aud: APPLE,
    sub: clientId,
  });
}

function post(
  path: string,
  config: AppleConfig,
  clientId: string,
  params: Record<string, string>,
): Promise<Response> {
  return fetch(APPLE + path, {
    method: 'POST',
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: appleClientSecret(config, clientId),
      ...params,
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
}

/** The app's one-time code for a refresh token, the only thing that can
 * revoke the tie later. Null when Apple says no: signing in goes on. */
export async function appleRefreshToken(
  config: AppleConfig,
  authorizationCode: string,
): Promise<string | null> {
  try {
    const res = await post('/auth/token', config, config.bundleId, {
      code: authorizationCode,
      grant_type: 'authorization_code',
    });
    if (!res.ok) throw new Error(`answered ${res.status}`);
    const { refresh_token: token } = (await res.json()) as {
      refresh_token?: string;
    };
    return token ?? null;
  } catch (e) {
    logger.error(`No refresh token: ${(e as Error).message}`);
    return null;
  }
}

/** Never throws: deleting an account mustn't depend on Apple's servers. The
 * token was given to the app or to the site, and the row doesn't say which,
 * so both are asked. */
export async function revokeAppleToken(
  config: AppleConfig,
  refreshToken: string,
): Promise<void> {
  const clients = [config.bundleId, config.webClientId].filter(
    (c): c is string => !!c,
  );
  const answers = await Promise.allSettled(
    clients.map((client) =>
      post('/auth/revoke', config, client, {
        token: refreshToken,
        token_type_hint: 'refresh_token',
      }),
    ),
  );
  if (!answers.some((a) => a.status === 'fulfilled' && a.value.ok))
    logger.error('A sign-in token could not be revoked');
}
