import { connect, constants, type ClientHttp2Session } from 'node:http2';
import { Logger } from '@nestjs/common';
import { appleJwt } from '../auth/apple';
import { BUNDLE_ID, pem, read } from '../auth/sign-in-config';

/**
 * Notifications through Apple's push service (APNs), straight over HTTP/2.
 * The device number is never logged.
 */
export interface ApnsConfig {
  teamId: string;
  keyId: string;
  /** PEM. */
  privateKey: string;
  /** The app's bundle id. */
  topic: string;
}

export interface Push {
  /** Apple's number for the app on that phone. */
  token: string;
  title: string;
  body: string;
  /** The scan request; a later one with the same id takes its place. */
  request: string;
  expiresAt: Date;
}

/** `gone`: the app is no longer on that phone. */
export type PushOutcome = 'accepted' | 'gone' | 'failed';

export interface PushSender {
  /** One answer per push, in order. Never throws. */
  send(pushes: readonly Push[]): Promise<PushOutcome[]>;
}

const logger = new Logger('Push');

/** Null, with one line in the log, when a key is missing or unreadable. */
export function apnsConfigFrom(
  env: Record<string, string | undefined>,
): ApnsConfig | null {
  const teamId = read(env, 'APPLE_TEAM_ID');
  const keyId = read(env, 'APNS_KEY_ID');
  const raw = read(env, 'APNS_PRIVATE_KEY');
  if (!teamId || !keyId || !raw) {
    const missing = [
      !teamId && 'APPLE_TEAM_ID',
      !keyId && 'APNS_KEY_ID',
      !raw && 'APNS_PRIVATE_KEY',
    ].filter(Boolean);
    logger.log(`Notifications are off: ${missing.join(', ')} not set`);
    return null;
  }
  const privateKey = pem(
    raw,
    'APNS_PRIVATE_KEY is not a readable key: notifications are off',
  );
  if (!privateKey) return null;
  const topic = read(env, 'APPLE_BUNDLE_ID') ?? BUNDLE_ID;
  return { teamId, keyId, privateKey, topic };
}

/** TestFlight and App Store builds; only one run from Xcode has another. */
const APNS = 'https://api.push.apple.com';
const TIMEOUT_MS = 3000;
/** Apple takes one for an hour, and minds a new one every few minutes. */
const JWT_MS = 50 * 60_000;

export class ApnsSender implements PushSender {
  private jwt: { value: string; madeAt: number } | null = null;

  constructor(
    private readonly config: ApnsConfig,
    private readonly options: {
      origin?: string;
      timeoutMs?: number;
      now?: () => number;
    } = {},
  ) {}

  /** A connection for each round: they are few and far between, and one kept
   * open may have died unnoticed. */
  async send(pushes: readonly Push[]): Promise<PushOutcome[]> {
    if (pushes.length === 0) return [];
    let session: ClientHttp2Session | undefined;
    try {
      const jwt = this.token();
      const signal = AbortSignal.timeout(this.options.timeoutMs ?? TIMEOUT_MS);
      const open = connect(this.options.origin ?? APNS);
      session = open;
      // Each request fails with it and says so
      open.on('error', () => {});
      return await Promise.all(
        pushes.map((push) => this.one(open, jwt, push, signal)),
      );
    } catch (e) {
      logger.error(`No notification sent: ${(e as Error).message}`);
      return pushes.map(() => 'failed');
    } finally {
      session?.destroy();
    }
  }

  private token(): string {
    const now = (this.options.now ?? Date.now)();
    if (!this.jwt || now - this.jwt.madeAt > JWT_MS) {
      const claims = { iss: this.config.teamId, iat: Math.floor(now / 1000) };
      this.jwt = { value: appleJwt(this.config, claims), madeAt: now };
    }
    return this.jwt.value;
  }

  private async one(
    session: ClientHttp2Session,
    jwt: string,
    push: Push,
    signal: AbortSignal,
  ): Promise<PushOutcome> {
    try {
      const { status, body } = await this.post(session, jwt, push, signal);
      if (status === 200) return 'accepted';
      if (status === 410) return 'gone';
      logger.error(`Apple refused a notification: ${status} ${reasonIn(body)}`);
    } catch (e) {
      const why = signal.aborted ? 'no answer in time' : (e as Error).message;
      logger.error(`No notification sent: ${why}`);
    }
    return 'failed';
  }

  private post(
    session: ClientHttp2Session,
    jwt: string,
    push: Push,
    signal: AbortSignal,
  ): Promise<{ status: number; body: string }> {
    return new Promise((resolve, reject) => {
      const req = session.request(
        {
          [constants.HTTP2_HEADER_METHOD]: 'POST',
          [constants.HTTP2_HEADER_PATH]: `/3/device/${push.token}`,
          authorization: `bearer ${jwt}`,
          'content-type': 'application/json',
          'apns-topic': this.config.topic,
          'apns-push-type': 'alert',
          'apns-priority': '10',
          'apns-expiration': String(Math.floor(+push.expiresAt / 1000)),
          'apns-collapse-id': push.request,
        },
        { signal },
      );
      let status = 0;
      let body = '';
      req.setEncoding('utf8');
      req.on('response', (h) => (status = Number(h[':status'])));
      req.on('data', (chunk: string) => (body += chunk));
      req.on('end', () => resolve({ status, body }));
      req.on('error', reject);
      req.on('close', () => reject(new Error('the connection closed')));
      req.end(
        JSON.stringify({
          aps: {
            alert: { title: push.title, body: push.body },
            sound: 'default',
          },
          request: push.request,
        }),
      );
    });
  }
}

/** Apple's word for it, e.g. InvalidProviderToken. */
function reasonIn(body: string): string {
  try {
    return String((JSON.parse(body) as { reason?: string }).reason ?? '');
  } catch {
    return '';
  }
}
