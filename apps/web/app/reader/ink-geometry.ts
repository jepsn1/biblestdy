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

/** A note chip that wants a slot in the margin rail. */
export type RailRequest = {
  id: string;
  side: "left" | "right";
  /** Vertical center of the mark's first line. */
  centerY: number;
};

/** Where the rail is, per side, and what already sits in it. */
export type RailGeometry = {
  /** Left rail: chips end at this x. */
  leftEnd: number;
  /** Right rail: chips start at this x. */
  rightStart: number;
  /** Outer limits of the region (chips stay inside, with `edge` margin). */
  regionWidth: number;
  edge: number;
  /** The left edge's own clearance, when wider (the tool palette's column). */
  leftEdge?: number;
  /** Chip height (the 24px target) and the gap between stacked chips. */
  chipH: number;
  gap: number;
  /** Widest chip (px). */
  maxWidth: number;
  /** Things already in a rail (default-placed annotation boxes). */
  obstacles: { side: "left" | "right"; top: number; bottom: number }[];
};

export type RailChip = { id: string; side: "left" | "right"; x: number; y: number; width: number };

/** Chips go in the margin rail beside their mark's first line, stacked
 * downward (text order) so they never overlap each other or the rail's
 * obstacles. Null width room (< one 24px target) → the caller falls back to
 * inline markers. */
export function placeRailChips(requests: RailRequest[], rail: RailGeometry): RailChip[] | null {
  const room = {
    left: rail.leftEnd - (rail.leftEdge ?? rail.edge),
    right: rail.regionWidth - rail.edge - rail.rightStart,
  };
  if (requests.some((r) => room[r.side] < rail.chipH)) return null;
  const out: RailChip[] = [];
  for (const side of ["left", "right"] as const) {
    const width = Math.min(rail.maxWidth, room[side]);
    const taken = rail.obstacles
      .filter((o) => o.side === side)
      .map((o) => ({ top: o.top, bottom: o.bottom }));
    const mine = requests.filter((r) => r.side === side).sort((a, b) => a.centerY - b.centerY);
    for (const r of mine) {
      let y = r.centerY - rail.chipH / 2;
      // Push below anything we'd touch; re-scan until clear (lists are tiny)
      for (let moved = true; moved; ) {
        moved = false;
        for (const t of taken) {
          if (y < t.bottom + rail.gap && y + rail.chipH + rail.gap > t.top) {
            y = t.bottom + rail.gap;
            moved = true;
          }
        }
      }
      taken.push({ top: y, bottom: y + rail.chipH });
      out.push({
        id: r.id,
        side,
        x: side === "left" ? rail.leftEnd - width : rail.rightStart,
        y,
        width,
      });
    }
  }
  return out;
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

/** What a chapter prints IN the text flow, beside its words (phone note
 * markers, inline pen lines, the open pen editor): when it changes, the
 * words move inside unchanged boxes — the ink must re-measure (#202). */
export function inFlowInkKey(
  markers: Iterable<readonly { id: string }[]>,
  lines: Iterable<readonly { id: string; text?: string | null }[]>,
  editingId: string | null,
): string {
  const ids = (groups: Iterable<readonly { id: string; text?: string | null }[]>) =>
    [...groups].flatMap((g) => g.map((x) => `${x.id}:${x.text?.length ?? 0}`)).join(",");
  return `${ids(markers)}|${ids(lines)}|${editingId ?? ""}`;
}

/** A note link's bracket in one text column, waiting for its lane (#211):
 * its lines' top/bottom. `pinned`: the open note's or the spotlit link —
 * never folded into a group, nearest the text first. */
export type LaneSpan = { id: string; top: number; bottom: number; pinned?: boolean };
/** Three or more links on overlapping lines (#211): one bracket over them
 * all, one "3 notes" label. */
export type LaneGroup = { ids: string[]; top: number; bottom: number; lane: number };

/** Nested brackets step this far outward per lane. */
export const LANE_STEP = 5;
/** At most this many brackets side by side; more fold into a group. */
export const MAX_LANES = 2;

const overlaps = (a: { top: number; bottom: number }, b: { top: number; bottom: number }) =>
  a.top < b.bottom - 1 && b.top < a.bottom - 1;

/**
 * Lanes for the note brackets of one text column (#211): overlapping
 * brackets nest outward, the shortest nearest the text, at most MAX_LANES
 * deep. Where they'd need a third lane, the unpinned links that overlap
 * there (and whatever overlaps them in turn) fold into one group bracket,
 * in the lane the pinned ones leave free. Pure.
 */
export function bracketLanes(spans: LaneSpan[]): { lanes: Record<string, number>; groups: LaneGroup[] } {
  const len = (s: LaneSpan) => s.bottom - s.top;
  const order = [...spans].sort(
    (a, b) => Number(!!b.pinned) - Number(!!a.pinned) || len(a) - len(b) || a.top - b.top,
  );
  const lanes: Record<string, number> = {};
  const crowded = new Set<string>();
  for (const s of order) {
    const taken = new Set(order.filter((o) => o.id in lanes && overlaps(o, s)).map((o) => lanes[o.id]));
    let lane = 0;
    while (taken.has(lane)) lane++;
    if (lane >= MAX_LANES && !s.pinned) crowded.add(s.id);
    else lanes[s.id] = lane;
  }
  if (!crowded.size) return { lanes, groups: [] };
  // Fold: every unpinned link connected (by overlap) to a crowded one
  const free = order.filter((s) => !s.pinned);
  const seen = new Set<string>();
  const groups: LaneGroup[] = [];
  for (const start of free) {
    if (!crowded.has(start.id) || seen.has(start.id)) continue;
    const members: LaneSpan[] = [];
    const queue = [start];
    seen.add(start.id);
    while (queue.length) {
      const s = queue.pop()!;
      members.push(s);
      for (const o of free)
        if (!seen.has(o.id) && overlaps(o, s)) {
          seen.add(o.id);
          queue.push(o);
        }
    }
    for (const m of members) delete lanes[m.id];
    const top = Math.min(...members.map((m) => m.top));
    const bottom = Math.max(...members.map((m) => m.bottom));
    const box = { top, bottom };
    const taken = new Set(spans.filter((p) => p.pinned && overlaps(p, box)).map((p) => lanes[p.id]));
    let lane = 0;
    while (taken.has(lane) && lane < MAX_LANES - 1) lane++;
    // In the caller's (text) order
    const ids = new Set(members.map((m) => m.id));
    groups.push({ ids: spans.filter((x) => ids.has(x.id)).map((x) => x.id), top, bottom, lane });
  }
  return { lanes, groups };
}

/**
 * Phones' gutter (#235): one bracket per verse, as there is one marker per
 * verse — the links starting on a verse share it (a group) unless pinned
 * (the open note's or spotlit link keeps its own). Then the lanes, as
 * bracketLanes (two side by side; a third folds). Same shape back, by the
 * spans' own ids. Pure.
 */
export function gutterBrackets(spans: (LaneSpan & { verse: number })[]): { lanes: Record<string, number>; groups: LaneGroup[] } {
  const units = new Map<string, LaneSpan & { ids: string[] }>();
  for (const s of spans) {
    const key = s.pinned ? `pin:${s.id}` : `verse:${s.verse}`;
    const u = units.get(key);
    if (u) {
      u.top = Math.min(u.top, s.top);
      u.bottom = Math.max(u.bottom, s.bottom);
      u.ids.push(s.id);
    } else units.set(key, { id: key, top: s.top, bottom: s.bottom, pinned: s.pinned, ids: [s.id] });
  }
  const laid = bracketLanes([...units.values()].map(({ id, top, bottom, pinned }) => ({ id, top, bottom, pinned })));
  const lanes: Record<string, number> = {};
  const groups: LaneGroup[] = [];
  for (const [key, lane] of Object.entries(laid.lanes)) {
    const u = units.get(key)!;
    if (u.ids.length === 1) lanes[u.ids[0]] = lane;
    else groups.push({ ids: u.ids, top: u.top, bottom: u.bottom, lane });
  }
  for (const g of laid.groups) groups.push({ ...g, ids: g.ids.flatMap((key) => units.get(key)!.ids) });
  return { lanes, groups };
}

/** Does a label need its connector at rest (#211 C2)? Only when stacking
 * pushed it more than half a line from its bracket's top hook. */
export function needsConnector(hookY: number, labelCenterY: number, lineH: number): boolean {
  return Math.abs(labelCenterY - hookY) > lineH / 2;
}

/** The connector (#211): a typeset straight elbow from a bracket's top hook
 * out to its label's near edge — across, down (or up), across. Never
 * hand-drawn: hand-drawn is the reader's own ink. */
export function connectorPath(hook: { x: number; y: number }, label: { x: number; y: number }): string {
  const mid = (hook.x + label.x) / 2;
  const f = (n: number) => n.toFixed(1);
  return `M ${f(hook.x)} ${f(hook.y)} H ${f(mid)} V ${f(label.y)} H ${f(label.x)}`;
}
