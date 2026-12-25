/** The arithmetic of looking closer at a photo. Pure; photo-view does the DOM. */

export interface Box {
  width: number;
  height: number;
}

export const ZOOM_MAX = 5;
const STEP = 1.5;

/** The photo's width at zoom 1: the whole page in sight, or the page as wide
 * as its box (text large enough to read, the rest scrolls). */
export function baseWidth(fit: "page" | "width", box: Box, photo: Box): number {
  if (!photo.width || !photo.height) return box.width;
  return fit === "width" ? box.width : Math.min(box.width, (box.height * photo.width) / photo.height);
}

/** Out as far as the whole page in sight, never smaller. */
export function clampZoom(zoom: number, base: number, box: Box, photo: Box): number {
  const whole = base ? Math.min(1, baseWidth("page", box, photo) / base) : 1;
  return Math.min(ZOOM_MAX, Math.max(whole, zoom));
}

export const larger = (zoom: number) => zoom * STEP;
export const smaller = (zoom: number) => zoom / STEP;

/** Where to scroll so that what was under `at` (px in the box) stays there. */
export function scrollFor(scroll: number, at: number, factor: number): number {
  return Math.max(0, (scroll + at) * factor - at);
}
