import { barSpace } from "../tabs/bar-state";

/** The part of the text's box (`vp`) that nothing floats over: between a
 * phone's rows, over its message line and any open drawer (the note's
 * Back-to-note bar included). `bottom`: kept free at the screen's foot anyway. */
export function clearView(vp: Element, bottom = 0): { left: number; right: number; top: number; bottom: number } {
  const r = vp.getBoundingClientRect();
  const bars = barSpace();
  const tops = [...document.querySelectorAll('[data-slot="drawer-popup"], .tab-message [data-notice-kind]')]
    .map((el) => el.getBoundingClientRect())
    .filter((box) => box.top > 0 && box.height > 0)
    .map((box) => box.top);
  return { left: r.left, right: r.right, top: r.top + bars.top, bottom: Math.min(r.bottom, window.innerHeight - Math.max(bottom, bars.bottom), ...tops) };
}
