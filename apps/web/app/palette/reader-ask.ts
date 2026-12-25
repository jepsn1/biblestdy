import type { ReaderActions } from "./commands";

/**
 * What the Search page wants done in Read, which isn't on screen then ("Choose
 * translation…", "Compare John 3:16"): kept here while the page changes, taken
 * once by the reader when its chapter shows (lazy-palette.tsx).
 */
export type ReaderAsk = (reader: ReaderActions) => void;

/** A chapter that took longer opens as itself: nobody waits for a drawer now. */
export const ASK_MS = 15_000;

let waiting: { ask: ReaderAsk; at: number } | null = null;

export function askReader(ask: ReaderAsk) {
  waiting = { ask, at: Date.now() };
}

export function takeAsk(): ReaderAsk | null {
  const w = waiting;
  waiting = null;
  return w && Date.now() - w.at < ASK_MS ? w.ask : null;
}
