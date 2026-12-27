import { generateKeyPairSync, verify } from 'node:crypto';
import {
  createServer,
  type Http2Server,
  type IncomingHttpHeaders,
} from 'node:http2';
import type { AddressInfo } from 'node:net';
import { Logger } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apnsConfigFrom, ApnsSender, type Push } from './apns.sender';

const { privateKey, publicKey } = generateKeyPairSync('ec', {
  namedCurve: 'P-256',
});
const pem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
const config = {
  teamId: 'TEAM123456',
  keyId: 'KEY1234567',
  privateKey: pem,
  topic: 'com.biblestdy.app',
};
const push: Push = {
  token: 'abcd01',
  title: 'Scan paper note',
  body: 'Tap to scan it.',
  request: '0b7c1d2e-3f40-4a5b-8c6d-7e8f9a0b1c2d',
  expiresAt: new Date('2026-12-30T10:30:00.500Z'),
};

type Asked = { headers: IncomingHttpHeaders; body: string };

/** Stands in for Apple on this machine; `null` = no answer at all. */
let server: Http2Server | undefined;
async function apple(
  answer: (path: string) => { status: number; reason?: string } | null,
) {
  const asked: Asked[] = [];
  server = createServer();
  server.on('stream', (stream, headers) => {
    let body = '';
    stream.on('error', () => {});
    stream.setEncoding('utf8');
    stream.on('data', (chunk: string) => (body += chunk));
    stream.on('end', () => {
      asked.push({ headers, body });
      const a = answer(String(headers[':path']));
      if (!a) return;
      stream.respond({ ':status': a.status });
      stream.end(a.reason ? JSON.stringify({ reason: a.reason }) : undefined);
    });
  });
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', r));
  const { port } = server.address() as AddressInfo;
  return { asked, origin: `http://127.0.0.1:${port}` };
}

const said: string[] = [];
beforeEach(() => {
  said.length = 0;
  for (const level of ['log', 'error'] as const)
    vi.spyOn(Logger.prototype, level).mockImplementation((m: unknown) => {
      said.push(String(m));
    });
});
afterEach(() => {
  vi.restoreAllMocks();
  server?.close();
  server = undefined;
});

const decode = (part: string) =>
  JSON.parse(Buffer.from(part, 'base64url').toString()) as object;

describe('ApnsSender', () => {
  it('asks Apple as it wants to be asked', async () => {
    const { asked, origin } = await apple(() => ({ status: 200 }));
    const now = Date.parse('2026-12-30T10:00:00Z');
    const sender = new ApnsSender(config, { origin, now: () => now });

    expect(await sender.send([push])).toEqual(['accepted']);

    const [{ headers, body }] = asked;
    expect(headers).toMatchObject({
      ':method': 'POST',
      ':path': '/3/device/abcd01',
      'apns-topic': 'com.biblestdy.app',
      'apns-push-type': 'alert',
      'apns-priority': '10',
      'apns-expiration': String(Date.parse('2026-12-30T10:30:00Z') / 1000),
      'apns-collapse-id': push.request,
    });
    expect(JSON.parse(body)).toEqual({
      aps: {
        alert: { title: push.title, body: push.body },
        sound: 'default',
      },
      request: push.request,
    });

    const [, jwt] = /^bearer (.+)$/.exec(headers.authorization!)!;
    const [head, claims, signature] = jwt.split('.');
    expect(decode(head)).toMatchObject({ alg: 'ES256', kid: 'KEY1234567' });
    expect(decode(claims)).toEqual({ iss: 'TEAM123456', iat: now / 1000 });
    expect(
      verify(
        'sha256',
        Buffer.from(`${head}.${claims}`),
        { key: publicKey, dsaEncoding: 'ieee-p1363' },
        Buffer.from(signature, 'base64url'),
      ),
    ).toBe(true);
  });

  it('keeps its signature for 50 minutes', async () => {
    const { asked, origin } = await apple(() => ({ status: 200 }));
    let now = 0;
    const sender = new ApnsSender(config, { origin, now: () => now });
    for (const minute of [0, 49, 51]) {
      now = minute * 60_000;
      await sender.send([push]);
    }
    const [a, b, c] = asked.map((x) => x.headers.authorization);
    expect(b).toBe(a);
    expect(c).not.toBe(a);
  });

  it('tells a phone without the app from a refusal, each on its own', async () => {
    const { origin } = await apple((path) =>
      path.endsWith('/dead')
        ? { status: 410, reason: 'Unregistered' }
        : path.endsWith('/bad')
          ? { status: 403, reason: 'InvalidProviderToken' }
          : { status: 200 },
    );
    const sender = new ApnsSender(config, { origin });
    const to = (token: string) => ({ ...push, token });
    expect(await sender.send([to('dead'), to('bad'), to('00ff')])).toEqual([
      'gone',
      'failed',
      'accepted',
    ]);
    expect(said).toEqual([
      'Apple refused a notification: 403 InvalidProviderToken',
    ]);
  });

  it('gives up on an Apple that does not answer', async () => {
    const { origin } = await apple(() => null);
    const sender = new ApnsSender(config, { origin, timeoutMs: 100 });
    expect(await sender.send([push])).toEqual(['failed']);
    expect(said).toEqual(['No notification sent: no answer in time']);
  });

  it('survives an Apple that cannot be reached', async () => {
    const { origin } = await apple(() => null);
    await new Promise((r) => server!.close(r));
    server = undefined;
    const sender = new ApnsSender(config, { origin });
    expect(await sender.send([push, push])).toEqual(['failed', 'failed']);
    expect(said.join()).not.toContain(push.token);
  });

  it('survives a key of the wrong kind, and connects for nobody', async () => {
    const sender = new ApnsSender({ ...config, privateKey: 'nonsense' });
    expect(await sender.send([push])).toEqual(['failed']);
    expect(await sender.send([])).toEqual([]);
  });
});

describe('the push keys', () => {
  const env = {
    APPLE_TEAM_ID: config.teamId,
    APNS_KEY_ID: config.keyId,
    APNS_PRIVATE_KEY: `"${pem.trim().replaceAll('\n', '\\n')}"`,
  };

  it('takes the key on one line', () => {
    expect(apnsConfigFrom(env)).toEqual({ ...config, privateKey: pem.trim() });
    expect(said).toEqual([]);
  });

  it('is off without them, and says so once', () => {
    expect(apnsConfigFrom({ APPLE_TEAM_ID: 'T' })).toBeNull();
    expect(said).toEqual([
      'Notifications are off: APNS_KEY_ID, APNS_PRIVATE_KEY not set',
    ]);
  });

  it('names the right key when it is unreadable, without showing it', () => {
    expect(apnsConfigFrom({ ...env, APNS_PRIVATE_KEY: 'oops' })).toBeNull();
    expect(said).toEqual([
      'APNS_PRIVATE_KEY is not a readable key: notifications are off',
    ]);
  });
});
