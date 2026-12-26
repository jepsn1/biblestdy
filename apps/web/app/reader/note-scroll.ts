/**
 * The open note is one page that scrolls (note-panel-body.tsx): title, text,
 * verses and topics. What floats over it (the tools stuck at its top, the fade
 * at its end) is its scroll padding, read here and by lib/scroll-within.
 */
export const noteScroller = (el: Element | null | undefined) => el?.closest<HTMLElement>('[data-slot="scroll-area-viewport"]') ?? null;

/** The part of the page nothing lies over. */
export function clearArea(vp: HTMLElement): { top: number; bottom: number } {
  const box = vp.getBoundingClientRect();
  const cs = getComputedStyle(vp);
  return { top: box.top + (parseFloat(cs.scrollPaddingTop) || 0), bottom: box.bottom - (parseFloat(cs.scrollPaddingBottom) || 0) };
}

/** The caret's line on screen, when it is in `text`. */
export function caretLine(text: HTMLElement): DOMRect | null {
  const sel = window.getSelection();
  if (!sel?.rangeCount || !text.contains(sel.anchorNode)) return null;
  const rects = sel.getRangeAt(0).getClientRects();
  if (rects.length) return rects[rects.length - 1]!;
  // A caret on an empty line has no rect of its own: its line's
  const node = sel.anchorNode;
  const line = node instanceof Element ? node : node?.parentElement;
  return line && line !== text ? line.getBoundingClientRect() : null;
}

/** The caret after the last word. Synchronous, for use inside the tap: iOS
 * keeps the keyboard only for a focus or selection made in the gesture, and
 * Lexical takes the DOM selection from selectionchange (Jonas F2). */
export function caretToEndOf(text: HTMLElement): void {
  const last = text.lastElementChild;
  if (!last) return;
  const walk = document.createTreeWalker(last, NodeFilter.SHOW_TEXT);
  let words: Node | null = null;
  for (let n = walk.nextNode(); n; n = walk.nextNode()) words = n;
  const range = document.createRange();
  if (words) range.setStart(words, words.textContent?.length ?? 0);
  else range.selectNodeContents(last);
  range.collapse(!!words);
  const sel = window.getSelection();
  sel?.removeAllRanges();
  sel?.addRange(range);
}

const HELD = "data-note-held";
/** Something is to be seen elsewhere on it: held no more. */
export const letGo = (vp: HTMLElement | null) => vp?.removeAttribute(HELD);
export const isHeld = (vp: HTMLElement) => vp.hasAttribute(HELD);

/** The page stays where it is though the caret goes to the end of the text (a
 * note opens at its title; the editor takes over from the plain text): nothing
 * scrolls it there until the reader does something. */
export function holdPlace(vp: HTMLElement, place: number): void {
  vp.setAttribute(HELD, "");
  const until = performance.now() + 400;
  const events = ["pointerdown", "wheel", "keydown", "touchstart"] as const;
  const release = () => {
    vp.removeAttribute(HELD);
    for (const e of events) window.removeEventListener(e, release, true);
  };
  for (const e of events) window.addEventListener(e, release, { capture: true, passive: true });
  const hold = () => {
    if (!isHeld(vp)) return;
    vp.scrollTop = place;
    if (performance.now() < until && vp.isConnected) requestAnimationFrame(hold);
    else release();
  };
  hold();
}
