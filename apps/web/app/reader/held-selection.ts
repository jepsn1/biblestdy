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
/** Kept from the screen's (or a drawer's) edge. */
export const PILL_GAP = 8;
/** Kept from the screen's sides. */
export const PILL_EDGE = 16;

/**
 * Where the pill goes (viewport px), as iOS places its own menu: over the
 * first line, centred on the selection; under the last line when there is
 * no room above. A selection filling the screen: the bottom edge, over the
 * words. Never off the sides, nor under the status bar, a landscape notch
 * (`safe` insets, #251) or whatever starts at `bottom`.
 */
export function pillPlace(
  start: Box,
  end: Box,
  pill: { width: number; height: number },
  screenWidth: number,
  bottom: number,
  safe: { top: number; left: number; right: number } = { top: 0, left: 0, right: 0 },
): { left: number; top: number } {
  const centre = (Math.min(start.left, end.left) + Math.max(start.right, end.right)) / 2 - pill.width / 2;
  const left = Math.max(PILL_EDGE + safe.left, Math.min(centre, screenWidth - PILL_EDGE - safe.right - pill.width));
  const above = start.top - PILL_CLEAR - pill.height;
  if (above >= safe.top + PILL_GAP && above + pill.height <= bottom) return { left, top: above };
  const below = end.bottom + PILL_CLEAR;
  if (below + pill.height <= bottom && below >= safe.top + PILL_GAP) return { left, top: below };
  return { left, top: bottom - pill.height - PILL_GAP };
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
