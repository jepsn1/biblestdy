import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { errorCode } from '../http/describe-error';
import { wholeCharacters } from './clean';
import { RESERVE_MICROS } from './limits';
import { PAPER_PROMPT, pageReplySchema, pageResultSchema } from './prompt';
import {
  outcomeOf,
  type PageToRead,
  type PaperReader,
  type ReadOutcome,
  type Usage,
} from './reader';

const MODEL = 'claude-sonnet-5-5';
/** Thinking counts toward it too. */
const MAX_TOKENS = 16_000;
const DEADLINE_MS = 240_000;

const UNBILLED: Usage = { tokensIn: 0, tokensOut: 0 };

/** Without the helper's `parse`: the SDK would run it on cut-off JSON and
 * throw before the stop reason can be looked at. */
const { type, schema } = zodOutputFormat(pageReplySchema);

interface Logger {
  warn(message: string): void;
  error(message: string): void;
}

/** What it uses of the SDK client. */
export type ClaudeClient = Pick<Anthropic, 'messages'>;

export function claudeClient(apiKey: string): ClaudeClient {
  return new Anthropic({
    apiKey,
    // Only the key we were given, never another credential in the environment
    authToken: null,
    // The worker retries, with a new reservation each time
    maxRetries: 0,
    // The SDK's error log can quote the reply: people's notes
    logLevel: 'off',
  });
}

/**
 * Reads a page with Claude: one streamed call per page, the photo and our
 * prompt, nothing about the user. Logs codes and numbers, never content.
 */
export class ClaudeReader implements PaperReader {
  readonly kind = 'claude';
  readonly reserveMicros = RESERVE_MICROS;

  constructor(
    private readonly client: ClaudeClient,
    private readonly log: Logger,
    private readonly deadlineMs = DEADLINE_MS,
  ) {}

  async read(page: PageToRead, signal: AbortSignal): Promise<ReadOutcome> {
    const stop = AbortSignal.any([
      signal,
      AbortSignal.timeout(this.deadlineMs),
    ]);
    let message: Anthropic.Message;
    try {
      message = await this.client.messages
        .stream(
          {
            model: MODEL,
            max_tokens: MAX_TOKENS,
            system: PAPER_PROMPT,
            output_config: { effort: 'low', format: { type, schema } },
            messages: [
              {
                role: 'user',
                content: [
                  {
                    type: 'image',
                    source: {
                      type: 'base64',
                      media_type: 'image/jpeg',
                      data: page.jpeg.toString('base64'),
                    },
                  },
                  { type: 'text', text: 'Copy this page.' },
                ],
              },
            ],
          },
          { signal: stop, maxRetries: 0 },
        )
        .finalMessage();
    } catch (err) {
      return this.failed(err, stop.aborted);
    }
    return this.answered(message);
  }

  private answered(message: Anthropic.Message): ReadOutcome {
    const usage: Usage = {
      tokensIn: message.usage.input_tokens,
      tokensOut: message.usage.output_tokens,
    };
    const no = (code: 'too_long' | 'refused' | 'service'): ReadOutcome => ({
      ok: false,
      code,
      retryable: false,
      usage,
    });
    switch (message.stop_reason) {
      case 'end_turn':
        break;
      case 'max_tokens':
        return no('too_long');
      case 'refusal':
        return no('refused');
      default:
        this.log.warn(`stopped early: ${message.stop_reason}`);
        return no('service');
    }
    const text = message.content.findLast((b) => b.type === 'text')?.text;
    const page = pageResultSchema.safeParse(parseJson(text ?? ''));
    if (!page.success) {
      this.log.warn('the reply did not match the schema');
      return no('service');
    }
    return outcomeOf(page.data, usage);
  }

  private failed(err: unknown, stopped: boolean): ReadOutcome {
    // Cancelled, or our deadline: never retried by itself
    if (stopped) return { ok: false, code: 'service', retryable: false };
    if (err instanceof Anthropic.APIError && err.status !== undefined) {
      return this.refusedByApi(err as Anthropic.APIError<number, Headers>);
    }
    // An error event inside the stream names its kind; anything else is a
    // connection that failed or dropped. What it used is unknown, unless
    // there never was one.
    const kind = err instanceof Anthropic.APIError ? err.type : null;
    this.log.warn(`stream failed: ${kind ?? 'connection'}`);
    return {
      ok: false,
      code: 'service',
      retryable:
        kind === null ||
        kind === 'overloaded_error' ||
        kind === 'rate_limit_error' ||
        kind === 'api_error',
      ...(neverSent(err) && { usage: UNBILLED }),
    };
  }

  /** An HTTP error: nothing was read, nothing is billed. */
  private refusedByApi(err: Anthropic.APIError<number, Headers>): ReadOutcome {
    const { status } = err;
    if (status === 401 || status === 402 || status === 403) {
      this.log.error(
        `configuration: the Claude API answered ${status} (${err.type ?? 'unknown'})`,
      );
      return {
        ok: false,
        code: 'unavailable',
        retryable: false,
        usage: UNBILLED,
      };
    }
    this.log.warn(`the Claude API answered ${status}`);
    const retryAfterMs = retryAfter(err.headers);
    return {
      ok: false,
      code: 'service',
      retryable: status === 429 || status >= 500,
      ...(retryAfterMs !== undefined && { retryAfterMs }),
      usage: UNBILLED,
    };
  }
}

const NO_CONNECTION: ReadonlySet<string> = new Set([
  'ENOTFOUND',
  'EAI_AGAIN',
  'ECONNREFUSED',
  'ENETUNREACH',
  'EHOSTUNREACH',
  'UND_ERR_CONNECT_TIMEOUT',
]);

/** Whether no connection was ever made, so nothing can have been billed. */
function neverSent(err: unknown): boolean {
  return NO_CONNECTION.has(errorCode(err) ?? '');
}

function parseJson(text: string): unknown {
  try {
    // Postgres can't store a null character, or half of one
    return JSON.parse(text.replaceAll('\\u0000', ''), (_, value: unknown) =>
      typeof value === 'string' ? wholeCharacters(value) : value,
    );
  } catch {
    return undefined;
  }
}

/** Retry-After in ms: seconds, or a date. */
function retryAfter(headers: Headers | undefined): number | undefined {
  const raw = headers?.get('retry-after');
  if (!raw) return undefined;
  const seconds = Number(raw);
  const ms = Number.isNaN(seconds)
    ? Date.parse(raw) - Date.now()
    : seconds * 1000;
  return Number.isNaN(ms) ? undefined : Math.max(0, ms);
}
