import { clearArea } from "./note-scroll";

/** The text's own block an element is in. */
const blockOf = (text: HTMLElement, at: Node | null): HTMLElement | null => {
  let node = at;
  while (node && node.parentNode !== text) node = node.parentNode;
  return node instanceof HTMLElement ? node : null;
};

/** Something is put in, or taken out of, the text under someone who is writing
 * or reading in it: their line stays where it is on screen, also while verses
 * just put in are still drawn. Call before; the answer, after. */
export function stillView(vp: HTMLElement, text: HTMLElement): () => void {
  const area = clearArea(vp);
  const seen = (el: Element) => {
    const box = el.getBoundingClientRect();
    return box.bottom > area.top && box.top < area.bottom;
  };
  const sel = window.getSelection();
  const caret = document.activeElement === text ? blockOf(text, sel?.anchorNode ?? null) : null;
  const lines = [...(caret && seen(caret) ? [caret] : []), ...[...text.children].filter(seen)];
  const where = (el: Element) => el.getBoundingClientRect().top - vp.getBoundingClientRect().top + vp.scrollTop;
  const from = new Map(lines.map((el) => [el, where(el)]));
  const anchoring = vp.style.overflowAnchor;
  vp.style.overflowAnchor = "none"; // or the browser corrects it too
  return () => {
    const line = lines.find((el) => text.contains(el));
    let last = line && from.get(line)!;
    const until = performance.now() + 1000;
    const hold = () => {
      if (!line?.isConnected || last === undefined || performance.now() > until) {
        vp.style.overflowAnchor = anchoring;
        return;
      }
      const now = where(line);
      if (Math.abs(now - last) >= 0.5) vp.scrollTop += now - last;
      last = now;
      requestAnimationFrame(hold);
    };
    hold();
  };
}
