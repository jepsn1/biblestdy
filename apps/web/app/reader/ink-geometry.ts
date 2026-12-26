/**
 * Pure geometry for the ink layers (#63): word rects → line runs, washes
 * clamped to their text column, the menu's anchor rect, margin-rail chip
 * slots, and the collision check that keeps every chip/box off the words.
 * Plain data in, plain data out — no DOM.
 */

export type Rect = { left: number; top: number; right: number; bottom: number };

/** Word rects on the same line further apart than this belong to the other
 * column of a spread. */
const COLUMN_JUMP = 60;

/** Merge word rects into one run per text line (same top, same column), in
 * the order the words came (= text order). */
export function lineRuns(rects: Rect[]): Rect[] {
  const runs: Rect[] = [];
  for (const r of rects) {
    const run = runs.find(
      (q) =>
        Math.abs(q.top - r.top) < 3 &&
        r.left - q.right < COLUMN_JUMP &&
        q.left - r.right < COLUMN_JUMP,
    );
    if (run) {
      run.left = Math.min(run.left, r.left);
      run.right = Math.max(run.right, r.right);
      run.top = Math.min(run.top, r.top);
      run.bottom = Math.max(run.bottom, r.bottom);
    } else {
      runs.push({ ...r });
    }
  }
  return runs;
}

/** The CSS-column flow: column slots repeat every `colWidth + gap` from `x`. */
export type ColumnFlow = { x: number; colWidth: number; gap: number };

/** Clamp a line run to the column it sits in — a word's trailing space
 * (or sub-pixel overhang) never pushes a wash past the text column. */
export function clampToColumn(run: Rect, flow: ColumnFlow): Rect {
  const stride = flow.colWidth + flow.gap;
  // By the run's middle: a glyph may start a hair left of its column edge
  const mid = (run.left + run.right) / 2;
  const i = stride > 0 ? Math.max(0, Math.floor((mid - flow.x) / stride)) : 0;
  const colLeft = flow.x + i * stride;
  const colRight = colLeft + flow.colWidth;
  const left = Math.max(run.left, colLeft);
  return { ...run, left, right: Math.max(left, Math.min(run.right, colRight)) };
}

/** A paged CSS-column flow: text columns every `colStride` from `x`, pages
 * every `pageStride` (a spread holds two columns; 0 = one scroll column). */
export type PagedFlow = { x: number; colStride: number; pageStride: number };

/** The text column a word sits in — by its middle: a glyph may start a hair
 * left of its column's edge. */
export function columnOf(rect: Rect, flow: PagedFlow): number {
  if (flow.colStride <= 0) return 0;
  return Math.max(0, Math.floor(((rect.left + rect.right) / 2 - flow.x) / flow.colStride));
}

/** The page a text column is on — by the column's middle, never a word's
 * left edge: on single-column pages every line starts right on the page
 * boundary, and a sub-pixel left of it read as the page before (#164). */
export function pageOfColumn(col: number, flow: PagedFlow): number {
  if (flow.pageStride <= 0) return 0;
  return Math.max(0, Math.floor(((col + 0.5) * flow.colStride) / flow.pageStride));
}

/** Which margin a span's bracket and chip take: the side of the page's
 * middle its own middle lies on. A span the column's full width (a
 * single-column page) sits on the middle: sub-pixel noise must not flip it
 * page to page, so near-ties go right — clear of the tool palette (#164). */
export function sideOfSpan(left: number, right: number, pageMid: number): "left" | "right" {
  return (left + right) / 2 < pageMid - SIDE_TIE ? "left" : "right";
}
const SIDE_TIE = 4;

/** The line of `rects` that `ref` sits on, as one rect — what a menu
 * anchors to. Falls back to `ref` alone. */
export function lineOf(rects: Rect[], ref: Rect): Rect {
  const same = rects.filter((r) => Math.abs(r.top - ref.top) < 3);
  // Seeded with ref: the first run is ref's line (the other column's words
  // on the same top form their own run)
  return lineRuns([ref, ...same])[0];
}

/** The menu's room above or below, with which it needn't cover the words. */
const MENU_ROOM = 260;

/** Where a menu's anchor starts: at the first of the selected lines over
 * `line` in its column, so it covers none of them; at `line` itself when the
 * selection leaves the menu too little room on either side. */
export function menuTop(rects: Rect[], line: Rect, screen: number): number {
  // In reading order: back from the line, up to where the text jumps down (the
  // foot of the column before)
  let i = rects.findIndex((r) => Math.abs(r.top - line.top) < 3 && r.left >= line.left - 1 && r.right <= line.right + 1);
  let top = line.top;
  while (i > 0 && rects[i - 1].top < top + 3) top = Math.min(top, rects[--i].top);
  return Math.max(top, screen - line.bottom) >= MENU_ROOM ? top : line.top;
}

/** True when two rects overlap by more than `slack` px each way. */
export function intersects(a: Rect, b: Rect, slack = 0.5): boolean {
  return (
    Math.min(a.right, b.right) - Math.max(a.left, b.left) > slack &&
    Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > slack
  );
}

/** Every (box, word) pair that overlaps — empty = annotations never cover text. */
export function collisions<B extends Rect, W extends Rect>(boxes: B[], words: W[]): [B, W][] {
  const hits: [B, W][] = [];
  for (const b of boxes) for (const w of words) if (intersects(b, w)) hits.push([b, w]);
  return hits;
}

/** What a chapter prints IN the text flow, beside its words (note icons,
 * inline pen lines): when it changes, the words move inside unchanged boxes
 * — the ink must re-measure (#202). `icons`: verse and number of notes. */
export function inFlowInkKey(
  icons: Iterable<readonly [verse: number, count: number]>,
  lines: Iterable<readonly { id: string; text?: string | null }[]>,
): string {
  return `${[...icons].join(";")}|${[...lines].flatMap((g) => g.map((x) => `${x.id}:${x.text?.length ?? 0}`)).join(",")}`;
}
