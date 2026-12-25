import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import { useNavigationType } from "react-router";
import { useTabSpot } from "../tabs/use-tab-spot";
import type { ListLayout } from "./list-context";

/** Longest a list is waited for before its place is given up. */
const SETTLE_MS = 3000;
const HANDS = ["pointerdown", "wheel", "keydown"] as const;

/** Whether a list `height` tall, `seen` of it on screen, reaches down to `top`. */
export const reaches = (top: number, height: number, seen: number) => height - seen >= top - 1;

/**
 * Scrolls to `top` and holds it there while the list grows (its notes, its doors
 * arrive), until it reaches that far, the reader takes over, or it takes too
 * long. `settled` says it is over; the return value stops it.
 */
function settleAt(el: HTMLElement, top: number, settled: () => void): () => void {
  el.scrollTop = top;
  if (reaches(top, el.scrollHeight, el.clientHeight)) {
    settled();
    return () => {};
  }
  const stop = () => {
    ro.disconnect();
    window.clearTimeout(timer);
    HANDS.forEach((h) => el.removeEventListener(h, end));
  };
  const end = () => {
    stop();
    settled();
  };
  const ro = new ResizeObserver(() => {
    el.scrollTop = top;
    if (reaches(top, el.scrollHeight, el.clientHeight)) end();
  });
  if (el.firstElementChild) ro.observe(el.firstElementChild);
  const timer = window.setTimeout(end, SETTLE_MS);
  HANDS.forEach((h) => el.addEventListener(h, end, { passive: true }));
  return stop;
}

/** Up to the top: the tab pressed again. */
export function toTop(el: HTMLElement | null) {
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  el?.scrollTo({ top: 0, behavior: still ? "instant" : "smooth" });
}

/** A page of its own under the Notes tab (Recently deleted): where it was left. */
export function useKeptPlace(viewport: RefObject<HTMLDivElement | null>) {
  const { back, save } = useTabSpot("notes");
  useLayoutEffect(() => {
    const el = viewport.current;
    if (!el) return;
    let still = false;
    const stop = settleAt(el, back?.top ?? 0, () => (still = true));
    const keep = () => still && save({ top: el.scrollTop });
    el.addEventListener("scroll", keep, { passive: true });
    return () => {
      stop();
      el.removeEventListener("scroll", keep);
    };
  }, [viewport, back, save]);
}

/**
 * Where the reader is in the list, page by page: the index comes back as it
 * was left, a page reached by a link starts at its top, Back returns to the
 * place. So does its tab, and opening the app again (`spot`: tabs/use-tab-spot,
 * the words searched for with it). Behind a phone's open note it waits for the
 * note to close. A link that is gone takes focus with it: it
 * goes to the row come from, else to the new page's title.
 */
export function useListPlace(
  viewport: RefObject<HTMLDivElement | null>,
  { layout, viewKey, noteOpen, words, spot: { back: kept, save } }: { layout: ListLayout; viewKey: string; noteOpen: boolean; words: string; spot: ReturnType<typeof useTabSpot<"notes">> },
) {
  const places = useRef(new Map<string, number>());
  const arrived = useNavigationType();
  const from = useRef(viewKey);
  const key = `${layout}${viewKey}`;
  const shown = useRef<string | null>(null);
  const away = layout === "phone" && noteOpen;
  const latest = useRef({ words, noteOpen, save, still: false });
  latest.current = { ...latest.current, words, noteOpen, save };
  const keep = (top: number) => {
    const l = latest.current;
    // An open note is an address of its own, and no list
    if (!l.noteOpen && l.still) l.save({ top, words: l.words });
  };
  useLayoutEffect(() => {
    const el = viewport.current;
    if (!el) return;
    latest.current.still = false;
    if (away) return;
    // The same list, out from behind its note: as it was, however that closed
    const back = shown.current === key || viewKey === "" || arrived === "POP";
    shown.current = key;
    const top = (back ? places.current.get(key) : undefined) ?? kept?.top ?? 0;
    const stop = settleAt(el, top, () => (latest.current.still = true));
    const onScroll = () => {
      // Hidden behind a phone's note it has no height, and no place
      if (!el.clientHeight) return;
      places.current.set(key, el.scrollTop);
      keep(el.scrollTop);
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      stop();
      el.removeEventListener("scroll", onScroll);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- how the page was reached, not a page of its own
  }, [key, away, viewport]);
  useEffect(() => {
    if (viewport.current?.clientHeight) keep(viewport.current.scrollTop);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the words changed; scrolling keeps itself
  }, [words]);
  useEffect(() => {
    const left = from.current;
    from.current = viewKey;
    if (left === viewKey || (document.activeElement && document.activeElement !== document.body)) return;
    const shelf = viewKey === "" ? new URLSearchParams(left).get("book") : null;
    const el = viewport.current;
    const row = shelf ? el?.querySelector<HTMLElement>(`[data-shelf="${shelf}"]`) : null;
    (row ?? el?.querySelector<HTMLElement>("[data-list-title]"))?.focus({ preventScroll: true });
  }, [viewKey, viewport]);
}
