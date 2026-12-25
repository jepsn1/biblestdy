import type { WordPos } from "@biblestdy/shared";
import type { Rect } from "./ink-geometry";

/**
 * iOS's text selection, rebuilt on whole words. The rules are WebKit's own
 * (WebPageCocoa.mm, rangeForPointInRootViewCoordinates): a handle moves one
 * end while the other stays; the end goes to the text boundary nearest the
 * point; past the other end the selection flips over; it never gets empty.
 * Sizes are UIKit's, as measured by Flutter's Cupertino text controls.
 *
 * All rects here are in the text's own space, so scrolling changes nothing.
 */

/** The knob's diameter and the stem's width (UIKit). */
export const KNOB = 12;
export const STEM = 2;
/** The knob sits this far into the stem. */
export const KNOB_OVERLAP = 1.5;
/** A handle's touch area. */
export const HANDLE_HIT = 44;
/** A press this long on a word selects it (UIKit's long press). */
export const LONG_PRESS_MS = 500;

/** A word's boxes: its first and its last line's piece (the same one, unless
 * the word breaks over two lines). */
export type WordBox = { pos: WordPos; first: Rect; last: Rect };
/** Words `from`..`to` (indexes in the measured list, inclusive). */
export type WordRange = { from: number; to: number };

const mid = (r: Rect) => (r.top + r.bottom) / 2;

/** The boundary nearest a point: `i` = just before word i (`words.length` =
 * after the last). The nearest line first, then the nearest word edge on it. */
export function nearestBoundary(words: readonly WordBox[], x: number, y: number): number {
  let line = Infinity;
  for (const w of words) line = Math.min(line, Math.abs(mid(w.first) - y), Math.abs(mid(w.last) - y));
  let best = 0;
  let bestDx = Infinity;
  const offer = (r: Rect, edge: number, boundary: number) => {
    if (Math.abs(mid(r) - y) > line + 2) return;
    const dx = Math.abs(edge - x);
    if (dx < bestDx) [best, bestDx] = [boundary, dx];
  };
  words.forEach((w, i) => {
    offer(w.first, w.first.left, i);
    offer(w.last, w.last.right, i + 1);
  });
  return best;
}

/** The word nearest a point. */
export function nearestWord(words: readonly WordBox[], x: number, y: number): number {
  let best = 0;
  let bestAt = Infinity;
  words.forEach((w, i) => {
    for (const r of w.first === w.last ? [w.first] : [w.first, w.last]) {
      const dx = Math.max(r.left - x, 0, x - r.right);
      // A line apart outweighs any distance along the line
      const at = Math.abs(mid(r) - y) * 1000 + dx;
      if (at < bestAt) [best, bestAt] = [i, at];
    }
  });
  return best;
}

/** A handle dragged to `extent`, the other end staying at `base` (both
 * boundaries): flips past the base, and keeps at least one word. */
export function dragRange(base: number, extent: number, which: "start" | "end", count: number): WordRange {
  let e = extent;
  if (e === base) e = which === "end" ? base + 1 : base - 1;
  if (e > count) e = base - 1;
  if (e < 0) e = base + 1;
  return { from: Math.min(base, e), to: Math.max(base, e) - 1 };
}

/** The chapter measured once, at the start of a drag. */
export type Page = { words: WordBox[]; line: number };
/** One end of the selection: where its stem stands. */
export type Edge = { x: number; top: number; bottom: number };
export type Ends = { start: Edge; end: Edge };

export type Drag = {
  page: Page;
  pointerId: number;
  /** The end that stays (a boundary); "word" = a long press, growing from that word. */
  from: { base: number; which: "start" | "end" } | { word: number };
  /** Fingertip minus the text point it holds. */
  dx: number;
  dy: number;
  /** The fingertip (viewport px). */
  x: number;
  y: number;
  range: WordRange;
};

export const shifted = (r: Rect, o: { left: number; top: number }): Rect => ({
  left: r.left - o.left,
  right: r.right - o.left,
  top: r.top - o.top,
  bottom: r.bottom - o.top,
});

/** The stem runs the height of the wash (HighlightMarks' line box). */
export function edge(r: Rect, x: number, line: number): Edge {
  const pad = Math.max(0, (line - (r.bottom - r.top)) / 2);
  return { x, top: r.top - pad, bottom: r.bottom + pad };
}
