/** Where iOS's magnifier stands, and its size (UIKit, as measured by
 * Flutter's CupertinoTextMagnifier). */

/** The loupe's magnification, and how far it stays off the screen's sides. */
export const LOUPE_SCALE = 1.25;
export const LOUPE_EDGE = 10;
/** The loupe's foot above the line's middle. */
const LOUPE_ABOVE = 26;
/** The point this far under its line: the finger covers nothing, no loupe. */
const LOUPE_HIDE = 48;
/** The loupe follows a finger off the line at a tenth of its pace. */
const LOUPE_DRAG = 10;

/** The loupe's size: UIKit's 80 × 47.5 capsule, bigger only when a line of
 * large text needs it. */
export function loupeSize(lineHeight: number): { width: number; height: number } {
  const height = Math.max(47.5, lineHeight * LOUPE_SCALE + 4);
  return { height, width: (height * 80) / 47.5 };
}

/** Where the loupe goes (viewport px): over the line, following the point
 * sideways, never off the screen. null = not needed. */
export function loupePlace(
  at: { x: number; y: number },
  line: { middle: number; height: number },
  screen: { width: number; top: number },
): { left: number; top: number } | null {
  const off = at.y - line.middle;
  if (off > LOUPE_HIDE) return null;
  const { width, height } = loupeSize(line.height);
  const top = line.middle + Math.max(0, off) / LOUPE_DRAG - Math.max(LOUPE_ABOVE, line.height / 2 + 6) - height;
  return {
    left: Math.max(LOUPE_EDGE, Math.min(at.x - width / 2, screen.width - LOUPE_EDGE - width)),
    top: Math.max(screen.top + 4, top),
  };
}
