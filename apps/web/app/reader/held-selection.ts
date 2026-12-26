import type { Anchor, WordPos } from "@biblestdy/shared";

/**
 * Phone tap-select (#206, panel spec docs/reviews/2026-11-17-phone-selection-trigger.md):
 * a tap on a plain word selects it with two drag handles and a small pill
 * (Highlight · Note · More · Close). A long press does the same (iOS). The drawer never opens by itself — More,
 * or a second tap on the selection, opens it.
 */

/** Is the word inside the anchor's range? */
export function inAnchor(a: Anchor, p: WordPos): boolean {
  const at = (v: number, w: number) => v * 100000 + w;
  const x = at(p.verse, p.word);
  return at(a.startVerse, a.startWord) <= x && x <= at(a.endVerse, a.endWord);
}

type Box = { left: number; right: number; top: number; bottom: number };

/** Clear of a handle's knob, over the first line or under the last. */
export const PILL_CLEAR = 28;
/** Kept from the text area's top and bottom. */
export const PILL_GAP = 8;
/** Kept from its sides. */
export const PILL_EDGE = 16;

/** Which side of the selection the pill is on; "edge" = the selection fills
 * the screen, so the pill lies on it, at the bottom. */
export type PillSide = "above" | "below" | "edge";

/**
 * The pill's side (all in viewport px; `view` = the text's visible part).
 * It belongs to the text and scrolls with it, so it stays where it is for as
 * long as it is wholly in view; crossing the edge it goes to the other side,
 * if there is room. Above comes first, as iOS's own menu. null = nowhere
 * better: leave it (while scrolling, or with the selection out of sight).
 * `screen`: the text's whole box, where a word shows beside a floating row.
 */
export function pillSide(
  now: PillSide | null,
  start: Box,
  end: Box,
  height: number,
  view: Box,
  settled: boolean,
  screen: { top: number; bottom: number } = view,
): PillSide | null {
  const seen = start.top < screen.bottom && end.bottom > screen.top;
  if (!seen) return null;
  const fits = (side: PillSide) => {
    if (side === "edge") return false;
    const top = pillTop(side, start, end, height, view);
    return top >= view.top + PILL_GAP && top + height <= view.bottom - PILL_GAP;
  };
  if (now && fits(now)) return now;
  if (fits("above")) return "above";
  if (fits("below")) return "below";
  return settled ? "edge" : null;
}

export function pillTop(side: PillSide, start: Box, end: Box, height: number, view: Box): number {
  if (side === "above") return start.top - PILL_CLEAR - height;
  if (side === "below") return end.bottom + PILL_CLEAR;
  return view.bottom - PILL_GAP - height;
}

/** Centred on the selection, never off the sides; a wide one keeps even edges. */
export function pillLeft(start: Box, end: Box, width: number, view: Box): number {
  const centre = (Math.min(start.left, end.left) + Math.max(start.right, end.right)) / 2 - width / 2;
  const edge = Math.min(PILL_EDGE, (view.right - view.left - width) / 2);
  return Math.max(view.left + edge, Math.min(centre, view.right - edge - width));
}

/**
 * How far the text scrolls once the finger is up, so both handles of a new
 * selection stand clear of what floats (`reach` from a line's middle: a handle's
 * touch area). Longer than the screen: the end in sight that is covered. 0 = clear.
 */
export function clearScroll(start: Box, end: Box, view: Box, screen: { top: number; bottom: number }, reach: number): number {
  const first = (start.top + start.bottom) / 2;
  const last = (end.top + end.bottom) / 2;
  const up = first - reach - view.top;
  const down = last + reach - view.bottom;
  if (up >= 0 && down <= 0) return 0;
  if (last - first + 2 * reach <= view.bottom - view.top) return down > 0 ? down : up;
  if (down > 0 && last < screen.bottom) return down;
  return up < 0 && first > screen.top ? up : 0;
}

/** Within this far (px) of the text's top or bottom edge, a handle drag scrolls. */
export const EDGE_ZONE = 48;

/** Auto-scroll for a handle held at `y` in a viewport [top, bottom]: px per
 * frame, ramping 2 → 14 towards the edge; negative = up, 0 = not at an edge. */
export function edgeScroll(y: number, top: number, bottom: number): number {
  const ramp = (d: number) => Math.round(2 + 12 * Math.min(1, Math.max(0, 1 - d / EDGE_ZONE)));
  if (y < top + EDGE_ZONE) return -ramp(y - top);
  if (y > bottom - EDGE_ZONE) return ramp(bottom - y);
  return 0;
}

/** A finger that hardly moves scrolls nothing, wherever it lies: it first goes
 * `moved` px (down = more) towards the edge that scrolls `by`, or away from it. */
export function startsScroll(moved: number, by: number, slop: number): boolean {
  return Math.abs(moved) > slop && moved * by >= 0;
}
