import type { Anchor, WordPos } from "@biblestdy/shared";
import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref, type RefObject } from "react";
import { clearView } from "./clear-view";
import { edgeScroll, startsScroll } from "./held-selection";
import type { Rect } from "./ink-geometry";
import {
  dragRange,
  edge,
  HANDLE_HIT,
  KNOB,
  KNOB_OVERLAP,
  nearestBoundary,
  nearestWord,
  shifted,
  STEM,
  type Drag,
  type Edge,
  type Ends,
  type Page,
  type WordBox,
  type WordRange,
} from "./selection-geometry";
import Loupe from "./selection-loupe";
import { SELECTION_UI_ATTR } from "./selection-ui";
import { TAP_SLOP_PX } from "./tap-rule";
import { sameData, useMeasure } from "./use-measure";
import { letterRects, wordRects } from "./word-rects";

// In the same chunk: both are there before the first tap
export { SelectionPill } from "./selection-pill";

export type SelectionHandlesApi = {
  /** A long press on a word: select it, and let the same finger go on. */
  press: (pos: WordPos, e: { pointerId: number; clientX: number; clientY: number }) => void;
};

/** Every word of the chapter, in the space of `origin`. */
function measurePage(root: HTMLElement, origin: { left: number; top: number }): Page {
  const words: WordBox[] = [];
  for (const el of root.querySelectorAll<HTMLElement>("[data-verse][data-word]")) {
    const rects = letterRects(el).map((r) => shifted(r, origin));
    if (!rects.length) continue;
    const pos = { verse: Number(el.dataset.verse), word: Number(el.dataset.word) };
    const last = words.at(-1);
    // A word cut by a poetry line renders as two spans: one word
    if (last && last.pos.verse === pos.verse && last.pos.word === pos.word) last.last = rects.at(-1)!;
    else words.push({ pos, first: rects[0], last: rects.at(-1)! });
  }
  return { words, line: parseFloat(getComputedStyle(root).lineHeight) || 30 };
}

/** The click a finger leaves behind when it lets go here: not a tap on what it
 * lies on (it would drop the selection, or open its drawer). */
function swallowClick() {
  const swallow = (e: Event) => {
    e.preventDefault();
    e.stopImmediatePropagation();
    end();
  };
  const end = () => {
    window.clearTimeout(timer);
    window.removeEventListener("click", swallow, true);
  };
  window.addEventListener("click", swallow, true);
  const timer = window.setTimeout(end, 60);
}

const endsOf = (first: Rect, last: Rect, line: number): Ends => ({
  start: edge(first, first.left, line),
  end: edge(last, last.right, line),
});

/**
 * The phone's selection handles, as on iOS: a stem the height of the line at
 * each end, the start's knob on top and the end's below. They live in the
 * text's own scrolled content, so they move with it, never after it. While
 * one is dragged a loupe over the line shows the text under the finger.
 *
 * A drag renders only this component; the chapter hears about it when the
 * selection reaches another word.
 */
export function SelectionHandles({
  ref,
  rootRef,
  anchor,
  shown,
  label,
  onSpan,
  onDragging,
}: {
  ref: Ref<SelectionHandlesApi>;
  /** The chapter's text (words as [data-verse][data-word]). */
  rootRef: RefObject<HTMLElement | null>;
  anchor: Anchor | null;
  shown: boolean;
  /** The reference, over the loupe while dragging. */
  label: string | null;
  onSpan: (a: WordPos, b: WordPos) => void;
  onDragging: (dragging: boolean) => void;
}) {
  const layer = useRef<HTMLDivElement>(null);
  const [resting, setResting] = useState<Ends | null>(null);
  const drag = useRef<Drag | null>(null);
  /** Bumped as the finger moves: draws the drag. */
  const [, setTick] = useState(0);
  const latest = useRef({ onSpan, onDragging });
  useLayoutEffect(() => {
    latest.current = { onSpan, onDragging };
  });

  useMeasure(
    () => [rootRef.current],
    () => {
      const root = rootRef.current;
      if (!root || !layer.current || !anchor) return setResting(null);
      const els = (v: number, w: number) => [...root.querySelectorAll<HTMLElement>(`[data-verse="${v}"][data-word="${w}"]`)];
      const first = els(anchor.startVerse, anchor.startWord).flatMap(letterRects)[0];
      const last = els(anchor.endVerse, anchor.endWord).flatMap(letterRects).at(-1);
      if (!first || !last) return setResting(null);
      const o = layer.current.getBoundingClientRect();
      const next = endsOf(shifted(first, o), shifted(last, o), parseFloat(getComputedStyle(root).lineHeight) || 30);
      setResting((prev) => (sameData(prev, next) ? prev : next));
    },
    [anchor],
  );

  /** The text point the finger holds, in the text's space. */
  const pointOf = (d: Drag) => {
    const o = layer.current!.getBoundingClientRect();
    return { x: d.x - d.dx - o.left, y: d.y - d.dy - o.top };
  };

  function follow(d: Drag) {
    const { words } = d.page;
    const p = pointOf(d);
    let range: WordRange;
    if ("word" in d.from) {
      const w = nearestWord(words, p.x, p.y);
      range = { from: Math.min(d.from.word, w), to: Math.max(d.from.word, w) };
    } else range = dragRange(d.from.base, nearestBoundary(words, p.x, p.y), d.from.which, words.length);
    if (range.from !== d.range.from || range.to !== d.range.to) {
      d.range = range;
      latest.current.onSpan(words[range.from].pos, words[range.to].pos);
    }
    setTick((n) => n + 1);
  }

  const stop = useRef<() => void>(() => {});
  useEffect(() => () => stop.current(), []);

  function begin(d: Drag) {
    stop.current();
    drag.current = d;
    const vp = rootRef.current?.closest<HTMLElement>('[data-slot="scroll-area-viewport"]');
    const move = (e: PointerEvent) => {
      if (e.pointerId !== d.pointerId) return;
      d.x = e.clientX;
      d.y = e.clientY;
      follow(d);
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId !== d.pointerId) return;
      if (e.type === "pointerup") swallowClick();
      stop.current();
    };
    // Moved near the edge of the text in sight (a floating row, a drawer, or
    // past it), it scrolls on under the finger
    const y0 = d.y;
    let free = false;
    let frame = requestAnimationFrame(function step() {
      const view = vp && clearView(vp);
      const by = view ? edgeScroll(d.y, view.top, view.bottom) : 0;
      free ||= startsScroll(d.y - y0, by, TAP_SLOP_PX);
      if (vp && by && free) {
        const was = vp.scrollTop;
        vp.scrollBy(0, by);
        if (vp.scrollTop !== was) follow(d);
      }
      frame = requestAnimationFrame(step);
    });
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    stop.current = () => {
      stop.current = () => {};
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      drag.current = null;
      latest.current.onDragging(false);
      setTick((n) => n + 1);
    };
    latest.current.onDragging(true);
    setTick((n) => n + 1);
  }

  const indexOf = (words: WordBox[], v: number, w: number) => words.findIndex((x) => x.pos.verse === v && x.pos.word === w);

  function grab(which: "start" | "end", e: React.PointerEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (drag.current || !anchor || !resting || !rootRef.current || !layer.current) return;
    const o = layer.current.getBoundingClientRect();
    const page = measurePage(rootRef.current, o);
    const from = indexOf(page.words, anchor.startVerse, anchor.startWord);
    const to = indexOf(page.words, anchor.endVerse, anchor.endWord);
    if (from < 0 || to < 0) return;
    const at = resting[which];
    begin({
      page,
      pointerId: e.pointerId,
      from: { which, base: which === "start" ? to + 1 : from },
      dx: e.clientX - o.left - at.x,
      dy: e.clientY - o.top - (at.top + at.bottom) / 2,
      x: e.clientX,
      y: e.clientY,
      range: { from, to },
    });
  }

  useImperativeHandle(ref, () => ({
    press(pos, e) {
      if (drag.current || !rootRef.current || !layer.current) return;
      const page = measurePage(rootRef.current, layer.current.getBoundingClientRect());
      const word = indexOf(page.words, pos.verse, pos.word);
      if (word < 0) return;
      begin({ page, pointerId: e.pointerId, from: { word }, dx: 0, dy: 0, x: e.clientX, y: e.clientY, range: { from: word, to: word } });
    },
  }));

  const d = drag.current;
  const ends = d ? endsOf(d.page.words[d.range.from].first, d.page.words[d.range.to].last, d.page.line) : resting;
  return (
    // Zero-size, at the text's own spot: scrolls with the words
    <div ref={layer} aria-hidden className="absolute z-20 size-0">
      {(shown || d) && ends && (["start", "end"] as const).map((which) => <Handle key={which} which={which} at={ends[which]} onGrab={(e) => grab(which, e)} />)}
      {d && layer.current && rootRef.current && (
        <Loupe root={rootRef.current} drag={d} point={pointOf(d)} origin={layer.current.getBoundingClientRect()} ends={ends!} label={label} />
      )}
    </div>
  );
}

function Handle({ which, at, onGrab }: { which: "start" | "end"; at: Edge; onGrab: (e: React.PointerEvent) => void }) {
  const knob = which === "start" ? at.top - KNOB + KNOB_OVERLAP : at.bottom - KNOB_OVERLAP;
  // The start is taken from above its line, the end from below: on a short
  // word the two never fight over a touch
  const middle = (at.top + at.bottom) / 2;
  const height = Math.max(HANDLE_HIT, (at.bottom - at.top) / 2 + KNOB + 12);
  return (
    <>
      <div className="pointer-events-none absolute bg-(--selection-handle)" style={{ left: at.x - STEM / 2, top: at.top, width: STEM, height: at.bottom - at.top }} />
      <div className="pointer-events-none absolute rounded-full bg-(--selection-handle)" style={{ left: at.x - KNOB / 2, top: knob, width: KNOB, height: KNOB }} />
      <div
        {...{ [SELECTION_UI_ATTR]: "" }}
        data-selection-handle={which}
        className="absolute touch-none"
        style={{ left: at.x - HANDLE_HIT / 2, top: which === "start" ? middle - height : middle, width: HANDLE_HIT, height }}
        onPointerDown={onGrab}
      />
    </>
  );
}
