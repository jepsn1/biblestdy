/**
 * Where the margin notes stand beside the page, and how their arrows run.
 * Plain data in, plain data out: no DOM, and nothing here is ever stored —
 * a box the reader dragged or resized keeps its place, the others make room.
 * Its own chunk (margin-layout-loader.ts): only a margin with notes needs it.
 */
import { arrowStroke, hashSeed, mulberry32 } from "./scribble";

export type Side = "left" | "right";

/** A box nobody placed. `want`: the middle of its words. */
export type FreeBox = {
  key: string;
  want: number;
  /** Its whole text, and one line of it. */
  height: number;
  line: number;
  /** Never shorten it (it is being written in). */
  whole?: boolean;
};
export type Range = { top: number; bottom: number };
/** `lines`: show only this many lines (null = all of it). */
export type Placed = { y: number; height: number; lines: number | null };

/** Air between two boxes. */
export const STACK_GAP = 6;

/**
 * Middles for one margin's boxes, given in text order: none overlap, the
 * order is kept, and together they stand as near their words as they can
 * (least squares) between and around the `fixed` ones.
 *
 * More than the page is high: every box is held to the same number of lines,
 * the most that fits. If even one line each is too much, they stand evenly
 * down the page and may touch — the only case where they do.
 */
export function stackBoxes(boxes: FreeBox[], fixed: Range[], room: Range, gap = STACK_GAP): Map<string, Placed> {
  if (boxes.length === 0) return new Map();
  const linesOf = (b: FreeBox) => Math.max(1, Math.round(b.height / b.line));
  const most = Math.max(...boxes.map(linesOf));
  for (const slots of fixed.length > 0 ? [freeSlots(fixed, room, gap), [room]] : [[room]])
    for (let n = most; n >= 1; n--) {
      const cut = boxes.map((b) => !b.whole && linesOf(b) > n);
      const heights = boxes.map((b, i) => (cut[i] ? n * b.line : b.height));
      const ys = fill(boxes.map((b) => b.want), heights, slots, gap);
      if (ys) return new Map(boxes.map((b, i) => [b.key, { y: ys[i], height: heights[i], lines: cut[i] ? n : null }]));
    }
  const step = (room.bottom - room.top) / boxes.length;
  return new Map(
    boxes.map((b, i) => [b.key, { y: room.top + (i + 0.5) * step, height: b.whole ? b.height : b.line, lines: b.whole ? null : 1 }]),
  );
}

/** What the fixed boxes leave of the margin, top to bottom. */
function freeSlots(fixed: Range[], room: Range, gap: number): Range[] {
  const slots: Range[] = [];
  let top = room.top;
  for (const f of [...fixed].sort((a, b) => a.top - b.top)) {
    if (f.top - gap > top) slots.push({ top, bottom: Math.min(room.bottom, f.top - gap) });
    top = Math.max(top, f.bottom + gap);
  }
  if (room.bottom > top) slots.push({ top, bottom: room.bottom });
  return slots;
}

/** Share the boxes, in order, over the slots at the least total distance;
 * null when they don't fit. */
function fill(wants: number[], heights: number[], slots: Range[], gap: number): number[] | null {
  type Best = { cost: number; ys: number[] };
  // best[i]: the first i boxes placed in the slots so far
  let best: (Best | null)[] = [{ cost: 0, ys: [] }, ...wants.map(() => null)];
  for (const slot of slots) {
    const next = [...best];
    for (let from = 0; from < wants.length; from++) {
      const before = best[from];
      if (!before) continue;
      for (let to = from + 1; to <= wants.length; to++) {
        const ys = settle(wants.slice(from, to), heights.slice(from, to), slot, gap);
        if (!ys) break; // one more won't fit either
        const cost = before.cost + ys.reduce((sum, y, i) => sum + (y - wants[from + i]) ** 2, 0);
        const have = next[to];
        if (!have || cost < have.cost) next[to] = { cost, ys: [...before.ys, ...ys] };
      }
    }
    best = next;
  }
  return best[wants.length]?.ys ?? null;
}

/** One slot: boxes that would touch move apart around their common middle. */
function settle(wants: number[], heights: number[], slot: Range, gap: number): number[] | null {
  // Each box's distance under the first when they stand close together
  const down: number[] = [];
  heights.forEach((h, i) => down.push(i === 0 ? 0 : down[i - 1] + (heights[i - 1] + h) / 2 + gap));
  const lo = slot.top + heights[0] / 2;
  const hi = slot.bottom - heights[heights.length - 1] / 2 - down[down.length - 1];
  if (hi < lo) return null;
  // The first box's place as each box wants it: must never decrease
  const groups: { sum: number; n: number }[] = [];
  wants.forEach((w, i) => {
    groups.push({ sum: w - down[i], n: 1 });
    while (groups.length > 1) {
      const [a, b] = groups.slice(-2);
      if (a.sum / a.n <= b.sum / b.n) break;
      groups.splice(-2, 2, { sum: a.sum + b.sum, n: a.n + b.n });
    }
  });
  return groups
    .flatMap((g) => Array<number>(g.n).fill(Math.min(hi, Math.max(lo, g.sum / g.n))))
    .map((first, i) => first + down[i]);
}

/** An arrow from a box in the margin to its words. */
export type Arrow = {
  key: string;
  side: Side;
  /** Where it leaves the box: its inner edge, at its middle. */
  x: number;
  y: number;
  /** "gap": the words stand inside the line, so it runs between two lines.
   * "edge": they (or their bracket) reach the column's edge: straight in. */
  land: "gap" | "edge";
  /** gap: the middle of the words' line. edge: the heights it may land on. */
  line: number;
  reach: Range;
};
/** Down (or up) the margin at `turnX`, then in along `level`; from under
 * the words' line ("up") or from over it ("down"). */
export type Route = { turnX: number; level: number; approach: "up" | "down" };

/** First turn this far from the box; the next arrows this much further in. */
const TURN = 7;
const TURN_STEP = 5;
/** Two arrows in one gap between lines keep this apart. */
const LEVEL_STEP = 3;

/**
 * Routes for one page's margin arrows. Every up-and-down stretch stands in
 * the margin and every stretch across the text runs in a gap between two
 * lines, so none strikes through words. Boxes in text order get arrows that
 * don't cross: see the comments. `walls`: how far in the up-and-down
 * stretches may stand, per side. `lineHeight`: from one line to the next.
 */
export function routeArrows(arrows: Arrow[], walls: Record<Side, number>, lineHeight: number): Map<string, Route> {
  const routes = new Map<string, Route>();
  for (const side of ["left", "right"] as const) {
    const list = arrows.filter((a) => a.side === side).sort((a, b) => a.y - b.y);
    if (list.length === 0) continue;
    const made = list.map((a, i) => {
      if (a.land === "edge") return { a, level: Math.min(Math.max(a.y, a.reach.top), a.reach.bottom), over: a.y < a.reach.top };
      const same = (b: Arrow | undefined) => b?.land === "gap" && Math.abs(b.line - a.line) < lineHeight / 4;
      // Several on one line part over and under it, the top box's first.
      // Left: the nearest words belong to the top box, and only the nearest
      // can be passed; so one over, the rest under. Right: the other way.
      const [prev, next] = [same(list[i - 1]), same(list[i + 1])];
      const over = !prev && !next ? a.y < a.line - 4 : side === "left" ? !prev : next;
      return { a, level: a.line + (over ? -1 : 1) * (lineHeight / 2), over };
    });
    // A box over a tall bracket goes in at its top: the next box's arrow, to
    // words in that bracket's first line, then comes from under them
    made.forEach((m, i) => {
      const next = made[i + 1];
      if (m.a.land !== "edge" || next?.a.land !== "gap" || !next.over || next.level > m.a.reach.top) return;
      const after = made[i + 2]?.a;
      const last = !(after?.land === "gap" && Math.abs(after.line - next.a.line) < lineHeight / 4);
      if (next.a.y < m.a.reach.top || (side === "right" && !last)) return;
      next.over = false;
      next.level = next.a.line + lineHeight / 2;
    });
    // Arrows that share a gap run one under the other, in box order
    for (let i = 0; i < made.length; ) {
      let n = 1;
      while (made[i + n] && made[i].a.land === "gap" && made[i + n].a.land === "gap" && Math.abs(made[i + n].level - made[i].level) < lineHeight / 4) n++;
      const step = Math.min(LEVEL_STEP, (lineHeight * 0.3) / Math.max(1, n - 1));
      for (let k = 0; k < n; k++) made[i + k].level += (k - (n - 1) / 2) * step;
      i += n;
    }
    // A tall bracket is reached above the arrows that go in under its box
    for (let i = made.length - 2; i >= 0; i--) {
      const m = made[i];
      if (m.a.land === "edge") m.level = Math.max(m.a.reach.top, Math.min(m.level, made[i + 1].level - 2 * LEVEL_STEP));
    }
    // Up and down in the margin: of the arrows going up, the top box's stands
    // nearest the boxes; of those going down, the lowest box's.
    const out = side === "left" ? 1 : -1;
    const base = side === "left" ? Math.max(...list.map((a) => a.x)) : Math.min(...list.map((a) => a.x));
    const spans = made.map((m) => ({ up: m.level < m.a.y, top: Math.min(m.level, m.a.y), bottom: Math.max(m.level, m.a.y) }));
    const depth = made.map(() => 0);
    const nest = (i: number, before: number[]) => {
      for (const j of before)
        if (spans[j].up === spans[i].up && spans[j].top < spans[i].bottom + 3 && spans[i].top < spans[j].bottom + 3)
          depth[i] = Math.max(depth[i], depth[j] + 1);
    };
    made.forEach((_, i) => spans[i].up && nest(i, [...Array(i).keys()]));
    for (let i = made.length - 1; i >= 0; i--)
      if (!spans[i].up) nest(i, [...Array(made.length - 1 - i).keys()].map((k) => made.length - 1 - k));
    const room = Math.max(0, (walls[side] - base) * out - TURN);
    const step = Math.min(TURN_STEP, room / Math.max(1, ...depth));
    made.forEach((m, i) =>
      routes.set(m.a.key, { turnX: base + out * (TURN + depth[i] * step), level: m.level, approach: m.over ? "down" : "up" }),
    );
  }
  return routes;
}

/**
 * An arrow whose way is given (`routeArrows`): out of the box, up or down
 * the margin at `turnX`, in along `level` between two lines of text, and a
 * soft arrival at (x2, y2). The same pen as `leaderPath`.
 */
export function routedPath(
  x1: number,
  y1: number,
  turnX: number,
  level: number,
  x2: number,
  y2: number,
  seed: string,
): string {
  const rnd = mulberry32(hashSeed(seed + ":leader"));
  const out = Math.sign(x2 - x1) || 1;
  const wob = () => (rnd() - 0.5) * 0.9;
  const drop = level - y1;
  const pts: [number, number][] = [[x1, y1]];
  if (Math.abs(drop) > 3) {
    const r = Math.min(5, Math.abs(drop) / 2);
    const sy = Math.sign(drop);
    pts.push([turnX - out * Math.min(r, Math.abs(turnX - x1) / 2), y1], [turnX, y1 + sy * r]);
    const n = Math.floor(Math.abs(drop) / 24);
    for (let i = 1; i <= n; i++) pts.push([turnX + wob(), y1 + sy * r + ((drop - 2 * sy * r) * i) / (n + 1)]);
    pts.push([turnX, level - sy * r], [turnX + out * r, level]);
  } else pts.push([turnX, level]);
  // Level until just before the words, then up or down to them
  const from = pts[pts.length - 1][0];
  const until = x2 - out * Math.min(16, Math.abs(x2 - from) / 2);
  const n = Math.floor(Math.abs(until - from) / 28);
  for (let i = 1; i <= n; i++) pts.push([from + ((until - from) * i) / (n + 1), level + wob()]);
  pts.push([until, level], [until + (x2 - until) * 0.6, level + (y2 - level) * 0.45], [x2, y2]);
  return arrowStroke(pts, rnd);
}
