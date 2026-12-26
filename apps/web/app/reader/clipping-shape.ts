import type { AnnotationMark } from "@biblestdy/shared";
import type { Rect } from "./ink-geometry";
import { bracketPath, contourPath, hashSeed, mulberry32, roundedScribblePath, scribblePath, underlinePath } from "./scribble";

type Point = [x: number, y: number];
const line = (points: Point[]) => points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L");

/** The strip's paper: torn above and below, a little askew, and the same tear
 * each time for the same `seed`. `tears`: just the two torn edges. */
export function tornPaper(w: number, h: number, seed: string): { paper: string; tears: string } {
  const rnd = mulberry32(hashSeed(seed));
  const lean = (rnd() - 0.5) * 6;
  const edge = (left: number, right: number, y: (deep: number) => number): Point[] => {
    const steps = Math.max(2, Math.round((right - left) / 5));
    return Array.from({ length: steps + 1 }, (_, i) => [left + ((right - left) * i) / steps, y(2 + rnd() * 5)]);
  };
  const top = edge(0.5 + Math.max(0, lean), w - 0.5 + Math.min(0, lean), (d) => d);
  const bottom = edge(0.5 + Math.max(0, -lean), w - 0.5 + Math.min(0, -lean), (d) => h - d);
  return { paper: `M${line([...top, ...[...bottom].reverse()])}Z`, tears: `M${line(top)}M${line(bottom)}` };
}

/** The pen's mark around the marked words (`runs`: a box for each line of them,
 * in the strip's own px; `box`: all the verses' words). */
export function penMark(mark: AnnotationMark, runs: Rect[], box: { left: number; right: number }, seed: string): string {
  if (!runs.length) return "";
  if (mark === "contour") return contourPath(runs, seed);
  if (mark === "underline") return underlinePath(runs, seed);
  const all = {
    left: Math.min(...runs.map((r) => r.left)),
    right: Math.max(...runs.map((r) => r.right)),
    top: Math.min(...runs.map((r) => r.top)),
    bottom: Math.max(...runs.map((r) => r.bottom)),
  };
  if (mark === "bracket") return bracketPath(box.left - 9, all.top + 2, all.bottom - 2, seed);
  // Words that only wrapped (the end of a line, the start of the next): a loop
  // each. More: one loop around them, as in the Bible
  const apart = runs.length === 2 && Math.min(runs[0].right, runs[1].right) <= Math.max(runs[0].left, runs[1].left);
  if (runs.length > 1 && !apart) return roundedScribblePath(all.left, all.top, all.right - all.left, all.bottom - all.top, seed);
  return runs.map((r, i) => scribblePath(r.left, r.top + 2, r.right - r.left, r.bottom - r.top - 4, seed + i)).join(" ");
}

/** The highlighter behind the words (`runs`: a box for each line of them), as
 * highlight-marks draws it in the Bible: the line's full height and a hair more,
 * so two lines' washes meet and darken there. */
export function washOf(runs: Rect[], lineHeight: number): Rect[] {
  return runs.map((r) => {
    const pad = Math.max(0, (lineHeight - (r.bottom - r.top)) / 2) + 1.5;
    return { ...r, top: r.top - pad, bottom: r.bottom + pad };
  });
}
