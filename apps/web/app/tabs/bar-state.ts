import { useCallback, useEffect, useLayoutEffect, useRef, useSyncExternalStore } from "react";
import { keyboardUp } from "~/lib/safe-area";
import { useNotice } from "~/lib/notices";
import type { Tab } from "./tabs";

/** The tabs are for phones: below this the row stands, from it up nothing here
 * shows (Tailwind's `sm:`). Not `useIsMobile`, which is 768. */
const PHONE = "(max-width: 639.98px)";
let query: MediaQueryList | undefined;
const phoneQuery = () => (query ??= window.matchMedia(PHONE));

/** Below 640 wide, now. */
export const isTabPhone = () => phoneQuery().matches;

/** Below 640 wide, live. */
export function useTabPhone(): boolean {
  return useSyncExternalStore(
    (cb) => {
      phoneQuery().addEventListener("change", cb);
      return () => phoneQuery().removeEventListener("change", cb);
    },
    () => phoneQuery().matches,
    () => false,
  );
}

/* What hides the row: views that ask for it, counted, so one inside another is
   fine. */
let hiders = 0;
const listeners = new Set<() => void>();
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => void listeners.delete(cb);
};
function hide(by: 1 | -1) {
  hiders += by;
  listeners.forEach((l) => l());
}

/** No row (and no message line) while `active`: an open note, a full-screen
 * photo. Gone before the view paints. */
export function useHideTabBar(active = true) {
  useLayoutEffect(() => {
    if (!active) return;
    hide(1);
    return () => hide(-1);
  }, [active]);
}

export function useTabBarHidden(): boolean {
  return useSyncExternalStore(subscribe, () => hiders > 0, () => false);
}

/** What the on-screen keyboard covers at the bottom, px; null = it is down.
 * Mostly it lies over the page (the visual viewport shrinks); some browsers
 * shrink the page itself instead: then a field has focus and the window is
 * well short of what it was. */
export function keyboardCover({ page, seen, above, tallest, typing }: { page: number; seen: number; above: number; tallest: number; typing: boolean }): number | null {
  if (keyboardUp(seen, page)) return Math.max(0, Math.round(page - above - seen));
  return typing && keyboardUp(page, tallest) ? 0 : null;
}

const tallest = { width: 0, height: 0 };
function readKeyboard(): number | null {
  const page = document.documentElement.clientHeight;
  const width = document.documentElement.clientWidth;
  if (width !== tallest.width) Object.assign(tallest, { width, height: page });
  tallest.height = Math.max(tallest.height, page);
  const vv = window.visualViewport;
  const el = document.activeElement;
  return keyboardCover({
    page,
    seen: vv ? vv.height * vv.scale : page, // zoomed in is not a keyboard
    above: vv?.offsetTop ?? 0,
    tallest: tallest.height,
    typing: el instanceof HTMLElement && (el.isContentEditable || el.matches("input, textarea")),
  });
}
function watchKeyboard(cb: () => void) {
  // One `visualViewport` for good: the native shell puts its own in place first
  const vv = window.visualViewport;
  vv?.addEventListener("resize", cb);
  vv?.addEventListener("scroll", cb);
  window.addEventListener("resize", cb);
  return () => {
    vv?.removeEventListener("resize", cb);
    vv?.removeEventListener("scroll", cb);
    window.removeEventListener("resize", cb);
  };
}
export function useKeyboardCover(): number | null {
  return useSyncExternalStore(watchKeyboard, readKeyboard, () => null);
}

/** A message stands over the row: what floats there steps aside. */
export function useTabMessage(): boolean {
  const waiting = useNotice("page") !== null;
  return useTabPhone() && waiting;
}

/* The tab you are on, pressed again */
const AGAIN = "biblestdy:tab-again";
export function tabAgain(tab: Tab) {
  window.dispatchEvent(new CustomEvent<Tab>(AGAIN, { detail: tab }));
}

/** `tab` was pressed while its first page was already open: go to the top (and
 * in Search to the field: this runs inside the tap, so the keyboard comes). A
 * deeper page is the row's own job: it goes to the first page instead. Never
 * called for Read. */
export function useTabAgain(tab: Exclude<Tab, "read">, onAgain: () => void) {
  const latest = useRef(onAgain);
  useEffect(() => {
    latest.current = onAgain;
  });
  useEffect(() => {
    const on = (e: Event) => (e as CustomEvent<Tab>).detail === tab && latest.current();
    window.addEventListener(AGAIN, on);
    return () => window.removeEventListener(AGAIN, on);
  }, [tab]);
}

/**
 * Publishes a floating row's real height, so `--bar-top` / `--bar-bottom` (app.css)
 * stay true when its text grows. They are right without it from the first paint:
 * CSS sees the row by its attribute and starts from its ordinary height.
 */
function useBarHeight(name: "top" | "bottom" | "note") {
  const ref = useCallback(
    (el: HTMLElement | null) => {
      if (!el) return;
      const root = document.documentElement.style;
      const write = () => el.offsetHeight && root.setProperty(`--bar-${name}-h`, `${el.offsetHeight}px`);
      write();
      const ro = new ResizeObserver(write);
      ro.observe(el);
      return () => {
        ro.disconnect();
        root.removeProperty(`--bar-${name}-h`);
      };
    },
    [name],
  );
  return { ref, [`data-bar-${name}`]: "" };
}

/** Spread on a page's own floating top row (8 under the status bar): turns
 * `--bar-top` on, and measures it. */
export const useBarTop = () => useBarHeight("top");
export const useBarBottom = () => useBarHeight("bottom");
/** The open note's bar over the tabs (reader/note-bar.tsx): `--bar-bottom` has its room too. */
export const useBarNote = () => useBarHeight("note").ref;

/** `--bar-top` and `--bar-bottom` as numbers, for what CSS can't reach. */
export function barSpace(): { top: number; bottom: number } {
  const cs = getComputedStyle(document.documentElement);
  const px = (name: string) => parseFloat(cs.getPropertyValue(name)) || 0;
  return { top: px("--bar-top"), bottom: px("--bar-bottom") };
}
