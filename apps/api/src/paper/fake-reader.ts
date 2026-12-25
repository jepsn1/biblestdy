import { FIXTURES, type Fixture } from './fixtures';
import {
  outcomeOf,
  type PageToRead,
  type PaperReader,
  type ReadOutcome,
} from './reader';

const DEFAULT = 'leviticus';
const DELAY_MS = 1500;

/** Answers with sample text after a moment, whatever the photo shows. No
 * calls, no cost. */
export class FakeReader implements PaperReader {
  readonly kind = 'fake';
  readonly reserveMicros = 0;

  constructor(
    private readonly fixture = DEFAULT,
    private readonly delayMs = DELAY_MS,
  ) {}

  async read(page: PageToRead, signal: AbortSignal): Promise<ReadOutcome> {
    const sample: Fixture =
      FIXTURES[page.fixture ?? ''] ??
      FIXTURES[this.fixture] ??
      FIXTURES[DEFAULT]!;
    const slow = ('slowBy' in sample && sample.slowBy) || 1;
    await pause(this.delayMs * slow, signal);
    if (signal.aborted) return { ok: false, code: 'service', retryable: false };
    if ('fails' in sample) {
      return {
        ok: false,
        code: sample.fails,
        retryable: sample.fails === 'service',
        usage: { tokensIn: 0, tokensOut: 0 },
      };
    }
    const { pages } = sample;
    return outcomeOf(pages[(page.index ?? 0) % pages.length], {
      tokensIn: 0,
      tokensOut: 0,
    });
  }
}

function pause(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted) return resolve();
    const timer = setTimeout(resolve, ms);
    signal.addEventListener('abort', () => {
      clearTimeout(timer);
      resolve();
    });
  });
}
