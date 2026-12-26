/** Which way a touch goes, once it is clear. */
export function heading(dx: number, dy: number): "back" | "other" | null {
  if (Math.hypot(dx, dy) < 4) return null;
  return dx > Math.abs(dy) * 1.2 ? "back" : "other";
}

/** Let go at `x` of `width`, moving at `speed` px/ms: does it go back? */
export function goesBack(x: number, width: number, speed: number): boolean {
  if (speed < -0.2) return false;
  return x > width / 2 || (speed > 0.35 && x > 20);
}

/** The rest of the way, in ms: a flick finishes sooner. */
export function restMs(rest: number, speed: number): number {
  return Math.round(Math.min(280, Math.max(120, rest / Math.max(Math.abs(speed), 1.2))));
}
