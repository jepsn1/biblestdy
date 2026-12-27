import { afterEach, describe, expect, it, vi } from 'vitest';
import { claudeClient, ClaudeReader } from './claude-reader';
import { costMicros } from './limits';
import { PAPER_PROMPT } from './prompt';

/** The SDK is real, the network is not: `fetch` is replaced before the client
 * is made, so nothing here can reach the API. */
function make(
  answer: (signal: AbortSignal) => Response | Promise<Response>,
  deadlineMs?: number,
) {
  const fetch = vi.fn((_url: string, init: RequestInit) =>
    Promise.resolve(answer(init.signal!)),
  );
  vi.stubGlobal('fetch', fetch);
  const log = { warn: vi.fn(), error: vi.fn() };
  const reader = new ClaudeReader(claudeClient('test-key'), log, deadlineMs);
  const read = (signal = new AbortController().signal) =>
    reader.read({ jpeg: Buffer.from('the photo') }, signal);
  const logged = () =>
    JSON.stringify([log.warn.mock.calls, log.error.mock.calls]);
  return { fetch, log, logged, read };
}

const PAGE = {
  shows: 'notes',
  legibility: 'good',
  language: 'da',
  heading: 'Hemmelig overskrift',
  markdown: 'Se v. 5',
  references: [{ written: 'v. 5', reading: null }],
  left_out: [],
};

type Event = Record<string, unknown> & { type: string };
const sse = (events: Event[]) =>
  new Response(
    events
      .map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`)
      .join(''),
    { headers: { 'content-type': 'text/event-stream' } },
  );

const opening = (text: string): Event[] => [
  {
    type: 'message_start',
    message: {
      id: 'msg',
      type: 'message',
      role: 'assistant',
      model: 'm',
      content: [],
      stop_reason: null,
      stop_sequence: null,
      usage: { input_tokens: 5000, output_tokens: 1 },
    },
  },
  {
    type: 'content_block_start',
    index: 0,
    content_block: { type: 'text', text: '' },
  },
  {
    type: 'content_block_delta',
    index: 0,
    delta: { type: 'text_delta', text },
  },
];

const reply = (text: string, stop_reason = 'end_turn') =>
  sse([
    ...opening(text),
    { type: 'content_block_stop', index: 0 },
    {
      type: 'message_delta',
      delta: { stop_reason, stop_sequence: null },
      usage: { output_tokens: 900 },
    },
    { type: 'message_stop' },
  ]);

const httpError = (
  status: number,
  type: string,
  headers: Record<string, string> = {},
) =>
  new Response(
    JSON.stringify({ type: 'error', error: { type, message: 'Hemmelig' } }),
    {
      status,
      headers: { 'content-type': 'application/json', ...headers },
    },
  );

const USAGE = { tokensIn: 5000, tokensOut: 900 };

afterEach(() => vi.unstubAllGlobals());

describe('ClaudeReader', () => {
  it('sends the photo and the prompt, and nothing about the user', async () => {
    const t = make(() => reply(JSON.stringify(PAGE)));
    expect(await t.read()).toEqual({ ok: true, page: PAGE, usage: USAGE });
    expect(costMicros(USAGE)).toBe(19_000);

    const init = t.fetch.mock.calls[0][1];
    const body = JSON.parse(init.body as string) as Record<string, unknown>;
    expect(body).toMatchObject({
      model: 'claude-sonnet-5-5',
      max_tokens: 16_000,
      stream: true,
      system: PAPER_PROMPT,
      output_config: { effort: 'low', format: { type: 'json_schema' } },
    });
    expect(body).not.toHaveProperty('metadata');
    expect(JSON.stringify(body.messages)).toContain(
      Buffer.from('the photo').toString('base64'),
    );
    expect(new Headers(init.headers).get('authorization')).toBe(
      'Bearer test-key',
    );
  });

  it('asks for what the owner of the pages wants kept or left alone', () => {
    // Amendment A3
    expect(PAPER_PROMPT).toMatch(/two pages\. Copy both/i);
    expect(PAPER_PROMPT).toMatch(/shadow/i);
    expect(PAPER_PROMPT).toMatch(/underlin/i);
    expect(PAPER_PROMPT).toMatch(/misspell/i);
    expect(PAPER_PROMPT).toContain('⟦?⟧');
  });

  it('keeps its remarks about the photo out of the note', async () => {
    const layout = 'Two pages, side by side.';
    const t = make(() => reply(JSON.stringify({ layout, ...PAGE })));
    expect(await t.read()).toEqual({ ok: true, page: PAGE, usage: USAGE });
    const init = t.fetch.mock.calls[0][1];
    expect(init.body as string).toContain('"layout"');
  });

  it('drops null characters, which the database cannot hold', async () => {
    const t = make(() =>
      reply(JSON.stringify({ ...PAGE, markdown: 'a\u0000b' })),
    );
    expect(await t.read()).toMatchObject({ page: { markdown: 'ab' } });
  });

  it.each([
    ['max_tokens', 'too_long'],
    ['refusal', 'refused'],
    ['pause_turn', 'service'],
  ])(
    'a reply that stopped for %s is %s, paid for, not retried',
    async (stop, code) => {
      // Cut off in the middle of the JSON
      const t = make(() => reply('{"legibility":"go', stop));
      expect(await t.read()).toEqual({
        ok: false,
        code,
        retryable: false,
        usage: USAGE,
      });
      expect(t.fetch).toHaveBeenCalledTimes(1);
    },
  );

  it.each([
    ['not JSON', 'Hemmelig'],
    ['another shape', '{"markdown":"Hemmelig"}'],
    ['nothing', ''],
  ])(
    'a reply with %s is a service failure that was paid for',
    async (_, text) => {
      const t = make(() => reply(text));
      expect(await t.read()).toEqual({
        ok: false,
        code: 'service',
        retryable: false,
        usage: USAGE,
      });
      expect(t.logged()).not.toContain('Hemmelig');
    },
  );

  it.each(['blank', 'unreadable'])(
    'a page that is %s fails as that',
    async (legibility) => {
      const t = make(() =>
        reply(JSON.stringify({ ...PAGE, legibility, markdown: '' })),
      );
      expect(await t.read()).toEqual({
        ok: false,
        code: legibility,
        retryable: false,
        usage: USAGE,
      });
    },
  );

  it.each([
    [401, 'authentication_error'],
    [402, 'billing_error'],
    [403, 'permission_error'],
  ])(
    'HTTP %i is our configuration: unavailable, logged as an error',
    async (status, type) => {
      const t = make(() => httpError(status, type));
      expect(await t.read()).toEqual({
        ok: false,
        code: 'unavailable',
        retryable: false,
        usage: { tokensIn: 0, tokensOut: 0 },
      });
      expect(t.log.error).toHaveBeenCalledTimes(1);
      expect(t.logged()).not.toContain('Hemmelig');
    },
  );

  it.each([
    [400, false],
    [413, false],
    [429, true],
    [500, true],
    [529, true],
  ])(
    'HTTP %i may be retried: %s; the SDK itself never does',
    async (status, retryable) => {
      const t = make(() => httpError(status, 'some_error'));
      expect(await t.read()).toMatchObject({
        code: 'service',
        retryable,
        usage: { tokensIn: 0, tokensOut: 0 },
      });
      expect(t.fetch).toHaveBeenCalledTimes(1);
      expect(t.logged()).not.toContain('Hemmelig');
    },
  );

  it('says how long it was told to wait', async () => {
    const t = make(() =>
      httpError(429, 'rate_limit_error', { 'retry-after': '7' }),
    );
    expect(await t.read()).toMatchObject({
      retryable: true,
      retryAfterMs: 7000,
    });
  });

  it.each([
    ['overloaded_error', true],
    ['api_error', true],
    ['invalid_request_error', false],
  ])(
    '%s inside the stream may be retried: %s, at an unknown cost',
    async (type, retryable) => {
      const t = make(() =>
        sse([
          ...opening('{'),
          { type: 'error', error: { type, message: 'Hemmelig' } },
        ]),
      );
      expect(await t.read()).toEqual({ ok: false, code: 'service', retryable });
      expect(t.logged()).not.toContain('Hemmelig');
    },
  );

  it('may retry a connection that failed or dropped, at an unknown cost', async () => {
    const outcome = { ok: false, code: 'service', retryable: true };
    const failed = make(() => Promise.reject(new TypeError('fetch failed')));
    expect(await failed.read()).toEqual(outcome);
    const dropped = make(() => sse(opening('{"legibility":')));
    expect(await dropped.read()).toEqual(outcome);
  });

  it.each(['ECONNREFUSED', 'ENOTFOUND', 'UND_ERR_CONNECT_TIMEOUT'])(
    'costs nothing when no connection was made: %s',
    async (code) => {
      const t = make(() =>
        Promise.reject(
          new TypeError('fetch failed', {
            cause: Object.assign(new Error('connect'), { code }),
          }),
        ),
      );
      expect(await t.read()).toEqual({
        ok: false,
        code: 'service',
        retryable: true,
        usage: { tokensIn: 0, tokensOut: 0 },
      });
    },
  );

  it('does not know what a dropped connection cost', async () => {
    const reset = Object.assign(new Error('reset'), { code: 'ECONNRESET' });
    const t = make(() =>
      Promise.reject(new TypeError('fetch failed', { cause: reset })),
    );
    expect(await t.read()).not.toHaveProperty('usage');
  });

  it('stops when cancelled or past the deadline, and does not retry', async () => {
    const never = (signal: AbortSignal) =>
      new Promise<Response>((_, reject) =>
        signal.addEventListener('abort', () =>
          reject(new DOMException('', 'AbortError')),
        ),
      );
    const outcome = { ok: false, code: 'service', retryable: false };
    const cancel = new AbortController();
    const reading = make(never).read(cancel.signal);
    cancel.abort();
    expect(await reading).toEqual(outcome);
    expect(await make(never, 5).read()).toEqual(outcome);
  });
});
