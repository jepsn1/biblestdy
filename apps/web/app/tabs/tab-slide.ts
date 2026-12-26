const TIMING = { duration: 280, easing: "cubic-bezier(0.3, 0.75, 0.25, 1)" };

/** Where each tab's piece and icon stand at rest, from the capsule's left. */
export type Places = Map<string, { tab: number; icon: number }>;

const tabsIn = (capsule: HTMLElement) => [...capsule.querySelectorAll<HTMLElement>("[data-tab]")];
const iconOf = (tab: HTMLElement) => tab.querySelector<HTMLElement>(".tab-icon")!;

/** Offsets, not rects: a running slide doesn't count. */
export function placesIn(capsule: HTMLElement): Places {
  return new Map(
    tabsIn(capsule).map((tab) => {
      const icon = iconOf(tab);
      return [tab.dataset.tab!, { tab: tab.offsetLeft, icon: tab.offsetLeft + icon.offsetLeft + icon.offsetWidth / 2 }];
    }),
  );
}

/** How far a running slide still is from its end. */
function left(el: HTMLElement, pseudo?: string): number {
  const { transform } = getComputedStyle(el, pseudo);
  return transform === "none" ? 0 : new DOMMatrixReadOnly(transform).m41;
}

function slide(el: HTMLElement, by: number, pseudoElement?: string) {
  if (Math.abs(by) < 0.5) return;
  el.animate({ transform: [`translateX(${by}px)`, "none"] }, { ...TIMING, pseudoElement, id: "tab-slide" });
}

/**
 * The tinted piece glides from the tab left to the one pressed, and the icons
 * move over for it. Only transforms, so it runs smoothly while the page loads;
 * a press halfway goes on from where things are. To and from Search, a button
 * of its own, only the icons move.
 */
export function slideTabs(capsule: HTMLElement, before: Places, from: string, to: string) {
  const now = placesIn(capsule);
  const tabs = tabsIn(capsule);
  const old = tabs.find((tab) => tab.dataset.tab === from);
  const pieceAt = old && before.has(from) ? before.get(from)!.tab + left(old, "::before") : null;
  const moves = tabs.map((tab) => ({ tab, by: (before.get(tab.dataset.tab!)?.icon ?? 0) + left(iconOf(tab)) - now.get(tab.dataset.tab!)!.icon }));

  for (const a of capsule.getAnimations({ subtree: true })) if (a.id === "tab-slide") a.cancel();
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  for (const { tab, by } of moves) {
    slide(iconOf(tab), by);
    const word = tab.querySelector<HTMLElement>(".tab-word");
    if (word) slide(word, by);
    if (tab.dataset.tab === to && pieceAt !== null) slide(tab, pieceAt - now.get(to)!.tab, "::before");
  }
}
