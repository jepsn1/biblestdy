import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import { barSpace } from "../tabs/bar-state";
import type { Spots } from "../tabs/tab-memory";
import { placeSelector } from "./reading-place";
import { useMeasure } from "./use-measure";

/**
 * A phone's place in a chapter: the first word in sight and how far down it
 * stands. Kept in the tab's memory, put back before the chapter's first paint,
 * and held when the text moves under the reader (text size, the typeface or
 * the marks landing). No `top` = the very start of the chapter.
 */
export type Spot = Spots["read"];

/** The first of `count` things in reading order that starts at `edge` or below
 * it; -1 = none does. */
export function firstBelow(count: number, topOf: (i: number) => number, edge: number): number {
  let low = 0;
  let high = count;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (topOf(mid) < edge) low = mid + 1;
    else high = mid;
  }
  return low < count ? low : -1;
}

/** How far down the word may land: under the top row, in the upper half (kept
 * on a taller screen, or an upright one). */
export function landingTop(top: number, bars: { top: number }, height: number): number {
  return Math.max(bars.top, Math.min(top, bars.top + (height - bars.top) / 2));
}

/** Upright again after pages: the word it was left at, or, read on meanwhile,
 * the verse the page stood at. `first`: the chapter's first verse. */
export function turnedSpot(left: Spot | null, paged: number | null, first: number): Spot | null {
  if (paged === null || left?.verse === paged) return left;
  return paged === first ? { verse: paged } : { verse: paged, top: 0 };
}

/** A word's line starts this much above its letters, at most (px): one just
 * under the top row counts as in sight. */
const SLACK = 4;
/** While the text is scrolled its place is read this often. */
const READ_MS = 100;
/** This soon after the reader moved, the text is left alone. */
const MOVING_MS = 150;

const WORDS = "[data-verse][data-word]";

export function useReadingSpot({
  on,
  chapterKey,
  textRef,
  viewportOf,
  tab,
  textSize,
  placeRef,
}: {
  on: boolean;
  chapterKey: string;
  textRef: RefObject<HTMLElement | null>;
  viewportOf: () => HTMLElement | null;
  tab: { back: Spot | null; save: (spot: Spot) => void; kept: () => Spot | null };
  textSize: number;
  /** Out: the verse the reader is at. */
  placeRef?: { current: number | null };
}) {
  const spot = useRef<Spot | null>(null);
  /** Where we scrolled to ourselves. */
  const own = useRef(-1);
  const movedAt = useRef(-Infinity);
  const save = useRef(tab.save);
  useLayoutEffect(() => {
    save.current = tab.save;
  });

  function keep(next: Spot) {
    spot.current = next;
    if (placeRef) placeRef.current = next.verse;
  }
  function read() {
    const vp = viewportOf();
    const words = textRef.current?.querySelectorAll<HTMLElement>(WORDS);
    if (!vp || !words?.length) return;
    const box = vp.getBoundingClientRect();
    const topOf = (i: number) => words[i].getBoundingClientRect().top - box.top;
    const start = vp.scrollTop <= 0;
    const found = start ? 0 : firstBelow(words.length, topOf, barSpace().top - SLACK);
    const i = found < 0 ? words.length - 1 : found;
    keep({ verse: Number(words[i].dataset.verse), word: Number(words[i].dataset.word), ...(!start && { top: Math.round(topOf(i) * 10) / 10 }) });
    save.current(spot.current!);
  }
  function put(to: Spot) {
    const vp = viewportOf();
    const text = textRef.current;
    if (!vp || !text) return;
    const el =
      text.querySelector(placeSelector({ verse: to.verse, word: to.word ?? 0 })) ?? text.querySelector(`[data-verse="${to.verse}"][data-word]`);
    let by = -vp.scrollTop;
    if (el && to.top !== undefined)
      by = el.getBoundingClientRect().top - vp.getBoundingClientRect().top - landingTop(to.top, barSpace(), vp.clientHeight);
    if (Math.abs(by) > 1) vp.scrollTo({ top: vp.scrollTop + by });
    own.current = vp.scrollTop;
  }

  /** Read by pages meanwhile (on its side), here or before this mount. */
  const paged = useRef(placeRef?.current != null);
  // Once per arrival: a new translation of the same chapter lands by its verse
  const used = useRef<{ back: Spot | null; key: string }>({ back: null, key: "" });
  useLayoutEffect(() => {
    if (!on) {
      paged.current = true;
      return;
    }
    const held = used.current.key === chapterKey ? spot.current : null;
    const verse = placeRef?.current ?? null;
    const turned = paged.current && verse !== null;
    paged.current = false;
    spot.current = null;
    if (placeRef) placeRef.current = null;
    const { back } = tab;
    const mine = used.current.back !== back || used.current.key === chapterKey;
    used.current = { back, key: chapterKey };
    const first = Number(textRef.current?.querySelector<HTMLElement>(WORDS)?.dataset.verse);
    const to = turned ? turnedSpot(held ?? tab.kept(), verse, first) : (held ?? (mine ? back : null));
    if (!to) return;
    keep(to);
    put(to);
    if (turned) save.current(to);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `back` is read as the chapter arrives
  }, [on, chapterKey]);

  useEffect(() => {
    const vp = on ? viewportOf() : null;
    if (!vp) return;
    let timer = 0;
    const onScroll = () => {
      if (Math.abs(vp.scrollTop - own.current) < 1) return;
      own.current = -1;
      movedAt.current = performance.now();
      timer ||= window.setTimeout(() => {
        timer = 0;
        read();
      }, READ_MS);
    };
    vp.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      vp.removeEventListener("scroll", onScroll);
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, chapterKey]);
  // Left in mid-scroll: the last word on it. Before the text is gone
  const leave = useRef(() => {});
  useLayoutEffect(() => {
    leave.current = () => on && own.current < 0 && spot.current && read();
  });
  useLayoutEffect(() => () => leave.current(), []);

  useMeasure(
    () => [on ? textRef.current : null],
    () => {
      if (!on || !spot.current || performance.now() - movedAt.current < MOVING_MS) return;
      put(spot.current);
    },
    [on, textSize],
    { late: true },
  );

  /** A verse was just jumped to: that is the place now, and it stays put while
   * the marks land around it. */
  return function landed(el: Element, verse: number) {
    const vp = viewportOf();
    if (!on || !vp) return;
    own.current = vp.scrollTop;
    keep({ verse, word: 0, top: el.getBoundingClientRect().top - vp.getBoundingClientRect().top });
    save.current(spot.current!);
  };
}
