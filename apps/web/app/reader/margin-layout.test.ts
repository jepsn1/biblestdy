import { describe, expect, it } from "vitest";
import { routeArrows, stackBoxes, STACK_GAP, type Arrow, type FreeBox, type Range, type Route } from "./margin-layout";

const room = { top: 0, bottom: 800 };
const box = (key: string, want: number, height = 20, more: Partial<FreeBox> = {}): FreeBox => ({ key, want, height, line: 20, ...more });
const ys = (m: ReturnType<typeof stackBoxes>) => [...m.values()].map((p) => p.y);
const ranges = (m: ReturnType<typeof stackBoxes>): Range[] =>
  [...m.values()].map((p) => ({ top: p.y - p.height / 2, bottom: p.y + p.height / 2 }));
const apart = (a: Range, b: Range) => a.bottom <= b.top + 0.01 || b.bottom <= a.top + 0.01;

describe("stackBoxes", () => {
  it("leaves boxes with room at their own words", () => {
    expect(ys(stackBoxes([box("a", 100), box("b", 200)], [], room))).toEqual([100, 200]);
  });

  it("moves two on one line apart, half each, in text order", () => {
    expect(ys(stackBoxes([box("a", 100), box("b", 100)], [], room))).toEqual([87, 113]);
  });

  it("keeps text order when a tall passage's middle lies below a later word", () => {
    const [a, b] = ys(stackBoxes([box("tall", 200), box("word", 150)], [], room));
    expect(b - a).toBe(20 + STACK_GAP);
    expect((a + b) / 2).toBe(175);
  });

  it("stays on the page", () => {
    expect(ys(stackBoxes([box("a", 2), box("b", 3)], [], room))).toEqual([10, 36]);
    expect(ys(stackBoxes([box("a", 799), box("b", 800)], [], room))).toEqual([764, 790]);
  });

  it("goes round a box the reader placed, to the nearer side", () => {
    const fixed = [{ top: 90, bottom: 130 }];
    expect(ys(stackBoxes([box("a", 95)], fixed, room))).toEqual([74]);
    expect(ys(stackBoxes([box("a", 125)], fixed, room))).toEqual([146]);
    // Two of them: one over it, one under
    expect(ys(stackBoxes([box("a", 105), box("b", 115)], fixed, room))).toEqual([74, 146]);
  });

  it("shows fewer lines of each when the page is too short, never of the open one", () => {
    const many = Array.from({ length: 6 }, (_, i) => box(`n${i}`, 100, i === 2 ? 60 : 200, { whole: i === 2 }));
    const placed = stackBoxes(many, [], { top: 0, bottom: 400 });
    expect(placed.get("n0")!.lines).toBe(3);
    expect(placed.get("n2")).toMatchObject({ lines: null, height: 60 });
    expect(ranges(placed).at(-1)!.bottom).toBeLessThanOrEqual(400);
  });

  it("spreads them evenly when not even one line each fits", () => {
    const placed = stackBoxes(Array.from({ length: 10 }, (_, i) => box(`n${i}`, 50, 40)), [], { top: 0, bottom: 100 });
    expect(ys(placed)).toEqual([5, 15, 25, 35, 45, 55, 65, 75, 85, 95]);
  });

  it("never overlaps, whatever the page holds", () => {
    const rnd = random(7);
    for (let round = 0; round < 400; round++) {
      const boxes = Array.from({ length: 1 + Math.floor(rnd() * 9) }, (_, i) => box(`n${i}`, rnd() * 800, 20 * (1 + Math.floor(rnd() * 5)))).sort(
        (a, b) => a.want - b.want,
      );
      const fixed = Array.from({ length: Math.floor(rnd() * 3) }, () => rnd() * 700).map((top) => ({ top, bottom: top + 20 + rnd() * 60 }));
      const at = ranges(stackBoxes(boxes, fixed, room));
      at.forEach((r, i) => {
        if (i > 0) expect(r.top).toBeGreaterThanOrEqual(at[i - 1].bottom);
        for (const f of fixed) expect(apart(r, f)).toBe(true);
        expect(r.top).toBeGreaterThanOrEqual(-0.01);
        expect(r.bottom).toBeLessThanOrEqual(800.01);
      });
    }
  });
});

const LH = 28;
const walls = { left: 284, right: 716 }; // the text runs 300–700
const inLine = (key: string, side: "left" | "right", y: number, line: number): Arrow => ({
  key,
  side,
  x: side === "left" ? 256 : 744,
  y,
  land: "gap",
  line,
  reach: { top: line - 12, bottom: line + 12 },
});
/** The way as straight pieces; `tip` = where its words begin. */
const pieces = (a: Arrow, r: Route, tip: number) => [
  [a.x, a.y, r.turnX, a.y],
  [r.turnX, a.y, r.turnX, r.level],
  [r.turnX, r.level, tip, r.level],
];
const cross = (p: number[], q: number[]) => {
  const flat = (s: number[]) => s[1] === s[3];
  if (flat(p) === flat(q)) return false;
  const [h, v] = flat(p) ? [p, q] : [q, p];
  return (
    v[0] > Math.min(h[0], h[2]) && v[0] < Math.max(h[0], h[2]) && h[1] > Math.min(v[1], v[3]) && h[1] < Math.max(v[1], v[3])
  );
};

describe("routeArrows", () => {
  it("runs in the gap under the line for a box at its own line", () => {
    const r = routeArrows([inLine("a", "left", 100, 100)], walls, LH).get("a")!;
    expect(r).toEqual({ turnX: 263, level: 114, approach: "up" });
  });

  it("comes from over the line for a box above it", () => {
    expect(routeArrows([inLine("a", "right", 80, 100)], walls, LH).get("a")).toMatchObject({ level: 86, approach: "down" });
  });

  it("goes straight to a bracket beside it", () => {
    const a: Arrow = { ...inLine("a", "left", 140, 150), land: "edge", reach: { top: 100, bottom: 200 } };
    expect(routeArrows([a], walls, LH).get("a")!.level).toBe(140);
  });

  it("comes from under words in a bracket's first line, clear of the bracket's own arrow", () => {
    const bracket: Arrow = { ...inLine("a", "left", 70, 142), land: "edge", reach: { top: 96, bottom: 188 } };
    const r = routeArrows([bracket, inLine("b", "left", 95, 100)], walls, LH);
    expect(r.get("a")!.level).toBe(96);
    expect(r.get("b")).toMatchObject({ level: 114, approach: "up" });
  });

  it("parts several on one line over and under it", () => {
    for (const side of ["left", "right"] as const) {
      const two = routeArrows([inLine("a", side, 87, 100), inLine("b", side, 113, 100)], walls, LH);
      expect([two.get("a")!.approach, two.get("b")!.approach]).toEqual(["down", "up"]);
    }
    const three = (side: "left" | "right") =>
      [...routeArrows([inLine("a", side, 74, 100), inLine("b", side, 100, 100), inLine("c", side, 126, 100)], walls, LH).values()].map((r) => r.approach);
    expect(three("left")).toEqual(["down", "up", "up"]);
    expect(three("right")).toEqual(["down", "down", "up"]);
  });

  it("keeps every up-and-down stretch in the margin, every level one between lines, and none crossing", () => {
    const rnd = random(3);
    for (let round = 0; round < 400; round++) {
      for (const side of ["left", "right"] as const) {
        // Words in text order, on lines 14 + n·28
        const words = Array.from({ length: 1 + Math.floor(rnd() * 6) }, () => ({ line: 100 + LH * Math.floor(rnd() * 8), x: 320 + rnd() * 360 }))
          .sort((a, b) => a.line - b.line || a.x - b.x);
        const at = stackBoxes(words.map((w, i) => box(`n${i}`, w.line, 20 * (1 + Math.floor(rnd() * 3)))), [], room);
        const arrows = words.map((w, i) => inLine(`n${i}`, side, at.get(`n${i}`)!.y, w.line));
        const routes = routeArrows(arrows, walls, LH);
        const ways = arrows.map((a, i) => pieces(a, routes.get(a.key)!, words[i].x));
        arrows.forEach((a) => {
          const r = routes.get(a.key)!;
          expect(side === "left" ? r.turnX > 256 && r.turnX <= 284 : r.turnX < 744 && r.turnX >= 716).toBe(true);
          expect(Math.abs(Math.abs(r.level - a.line) - LH / 2)).toBeLessThanOrEqual(LH * 0.16);
        });
        ways.forEach((p, i) =>
          ways.slice(i + 1).forEach((q) => expect(p.some((s) => q.some((u) => cross(s, u))), JSON.stringify({ side, arrows, routes: [...routes] })).toBe(false)),
        );
      }
    }
  });
});

/** The same numbers on every run. */
function random(seed: number) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
