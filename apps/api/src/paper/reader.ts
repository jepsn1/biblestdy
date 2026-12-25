import type { PaperErrorCode } from '@biblestdy/shared';
import type { PageResult } from './prompt';

/**
 * The seam between paper notes and whoever reads the handwriting: one page in,
 * its text or a reason out. Claude or sample text (`fake`), picked by
 * PAPER_READER; null = off.
 */
export const PAPER_READER = Symbol('PAPER_READER');

export interface PaperReader {
  readonly kind: 'claude' | 'fake';
  /** What one attempt can cost at most, held back before it starts. */
  readonly reserveMicros: number;
  read(page: PageToRead, signal: AbortSignal): Promise<ReadOutcome>;
}

export interface PageToRead {
  jpeg: Buffer;
  /** Which sample to answer with; only the fake reader looks at these two. */
  fixture?: string;
  /** 0 = the reading's first page. */
  index?: number;
}

export interface Usage {
  tokensIn: number;
  tokensOut: number;
}

export type ReadOutcome =
  | { ok: true; page: PageResult; usage: Usage }
  | {
      ok: false;
      code: PaperErrorCode;
      /** Worth one automatic retry. */
      retryable: boolean;
      /** The service asked for this pause first. */
      retryAfterMs?: number;
      /** Absent = unknown (aborted or dropped): the reservation stands. */
      usage?: Usage;
    };

/** Photos the reader turned away: they are not kept. */
export const isTurnedAway = (code: PaperErrorCode) =>
  code === 'not_notes' || code === 'refused';

/** A page as read: one without any text is a failure, not an empty note. */
export function outcomeOf(page: PageResult, usage: Usage): ReadOutcome {
  const failed = (code: PaperErrorCode): ReadOutcome => ({
    ok: false,
    code,
    retryable: false,
    usage,
  });
  if (page.shows === 'other') return failed('not_notes');
  if (page.legibility === 'unreadable') return failed('unreadable');
  if (
    page.legibility === 'blank' ||
    (page.markdown.trim() === '' && !page.heading?.trim())
  ) {
    return failed('blank');
  }
  return { ok: true, page, usage };
}

interface Logger {
  warn(message: string): void;
  error(message: string): void;
}

/**
 * Who reads, from the environment. Unset: nobody in production, the fake
 * elsewhere. An API key alone never selects Claude, since it may be there for
 * another reason and reading costs money.
 */
export function selectReader(
  env: Record<string, string | undefined>,
  make: {
    claude: (apiKey: string) => PaperReader;
    fake: (fixture: string | undefined) => PaperReader;
  },
  log: Logger,
): PaperReader | null {
  const asked = env.PAPER_READER?.trim();
  const choice =
    asked || (env.NODE_ENV === 'production' ? 'off' : ('fake' as const));
  switch (choice) {
    case 'off':
      return null;
    case 'fake':
      return make.fake(env.PAPER_FAKE?.trim() || undefined);
    case 'claude': {
      const key = env.ANTHROPIC_API_KEY?.trim();
      if (key) return make.claude(key);
      log.error(
        'PAPER_READER=claude needs ANTHROPIC_API_KEY: paper notes are off',
      );
      return null;
    }
    default:
      log.error(
        'PAPER_READER must be claude, fake or off: paper notes are off',
      );
      return null;
  }
}
