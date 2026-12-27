import {
  copenhagenDay,
  msUntilCopenhagenMidnight,
} from '../reading-quota/policy';
import type { Usage } from './reader';

/** How much paper one user, one day and the disk may take. */
export interface PaperLimits {
  /** Pages a user may have read per Copenhagen day. */
  pagesPerDay: number;
  /** Unfinished readings a user may have. */
  openReadings: number;
  /** Photos kept per user, and bytes for everyone together. */
  photosPerUser: number;
  storageBytes: number;
  /** Spending per Copenhagen day and month, in millionths of a US dollar. */
  dayMicros: number;
  monthMicros: number;
}

/** Held back per attempt: 16,000 tokens out ($0.16) plus the photo and the
 * prompt ($0.02). */
export const RESERVE_MICROS = 180_000;

/** Unfinished readings, and the photos in them, are kept this long. */
export const UNFINISHED_MS = 7 * 86_400_000;
/** A request for pages that ran out is kept this long: a phone that was
 * offline can still send what it scanned. */
export const ENDED_REQUEST_MS = 86_400_000;
/** Usage rows are kept this long (the longest limit is a month). */
export const USAGE_MS = 90 * 86_400_000;

export function paperLimits(
  env: Record<string, string | undefined>,
): PaperLimits {
  const amount = (name: string, fallback: number) => {
    const raw = env[name]?.trim();
    const n = raw ? Number(raw) : NaN;
    return Number.isFinite(n) && n >= 0 ? n : fallback;
  };
  return {
    pagesPerDay: amount('PAPER_PAGES_PER_DAY', 30),
    openReadings: 3,
    photosPerUser: 300,
    storageBytes: amount('PAPER_STORAGE_MAX_GB', 1) * 1024 ** 3,
    dayMicros: Math.round(amount('PAPER_DAILY_BUDGET_USD', 5) * 1e6),
    monthMicros: Math.round(amount('PAPER_MONTHLY_BUDGET_USD', 50) * 1e6),
  };
}

/** $2 / $10 per million tokens in / out. */
export function costMicros(usage: Usage): number {
  return usage.tokensIn * 2 + usage.tokensOut * 10;
}

/** What an attempt ended as. Those the user got an answer for, or cancelled,
 * count toward the day's pages; a failure on our side does not. */
export const COUNTED_OUTCOMES = [
  'read',
  'unreadable',
  'blank',
  'too_long',
  'refused',
  'not_notes',
  'aborted',
] as const;

/** The Copenhagen midnight that began the day `now` is in. */
export function dayStart(now: number): number {
  let start = now - 26 * 3_600_000;
  for (;;) {
    const next = start + msUntilCopenhagenMidnight(start);
    if (next > now) return start;
    start = next;
  }
}

/** The Copenhagen midnight that began the month `now` is in. */
export function monthStart(now: number): number {
  const [year, month] = copenhagenDay(now).split('-').map(Number);
  return dayStart(Date.UTC(year, month - 1, 1, 12));
}
