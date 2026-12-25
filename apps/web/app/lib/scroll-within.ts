type Block = "center" | "nearest";
interface Span {
  top: number;
  height: number;
}

/** How far a box must be scrolled to show `target` in it. Taller than the
 * box: its first line. */
export function scrollTopFor(box: Span & { scrollTop: number }, target: Span, block: Block): number {
  const top = box.scrollTop + target.top - box.top;
  const spare = box.height - target.height;
  if (spare <= 0) return top;
  if (block === "center") return top - spare / 2;
  return Math.min(top, Math.max(top - spare, box.scrollTop));
}

/** Shows `target` (`el` itself, or words in it) by scrolling the box `el`
 * scrolls in, and nothing else: scrollIntoView also moves the ancestors that
 * only clip, and the page's own header goes off the top for good. */
export function scrollWithin(el: Element | null, block: Block, target: Pick<Element, "getBoundingClientRect"> | null = el): void {
  let box = el?.parentElement ?? null;
  while (box && !/auto|scroll/.test(getComputedStyle(box).overflowY)) box = box.parentElement;
  if (!box || !target) return;
  // Its scroll padding is what floats over it
  const cs = getComputedStyle(box);
  const over = parseFloat(cs.scrollPaddingTop) || 0;
  const under = parseFloat(cs.scrollPaddingBottom) || 0;
  const top = scrollTopFor(
    { top: box.getBoundingClientRect().top + over, height: box.clientHeight - over - under, scrollTop: box.scrollTop },
    target.getBoundingClientRect(),
    block,
  );
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  box.scrollTo({ top, behavior: reduce ? "auto" : "smooth" });
}
