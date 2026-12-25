import type { AddressInfo } from 'node:net';
import express, { json } from 'express';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { noteBodyParser } from './body-limit';

/** The two parsers in main.ts' order, behind a stand-in for the routes. */
let base = '';
let close = () => {};
beforeAll(async () => {
  const app = express();
  app.set('env', 'test'); // no stack traces for the refused bodies
  app.use('/api/notes', noteBodyParser());
  app.use(json());
  app.use((req, res) => {
    const { body } = req.body as { body: string };
    res.json({ length: body.length });
  });
  await new Promise<void>((done) => {
    const server = app.listen(0, () => done());
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    close = () => server.close();
  });
});
afterAll(() => close());

const send = (method: string, path: string, body: string) =>
  fetch(base + path, {
    method,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ body }),
  });

describe('Note body size', () => {
  it('takes the longest legal note, three bytes a character', async () => {
    const longest = '\u2192'.repeat(100_000);
    for (const [method, path] of [
      ['POST', '/api/notes'],
      ['PATCH', '/api/notes/n1'],
    ]) {
      const res = await send(method, path, longest);
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ length: 100_000 });
    }
  });

  it('stops at 512 kB, and other routes keep the default', async () => {
    expect((await send('POST', '/api/notes', 'x'.repeat(530_000))).status).toBe(
      413,
    );
    expect((await send('POST', '/api/tags', 'x'.repeat(110_000))).status).toBe(
      413,
    );
  });
});
