import { useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { useSafeInsets } from "~/lib/safe-area";
import type { Rect } from "./ink-geometry";
import { LOUPE_SCALE, loupePlace, loupeSize } from "./loupe-geometry";
import { edge, shifted, STEM, type Drag, type Edge, type Ends } from "./selection-geometry";
import { SELECTION_UI_ATTR } from "./selection-ui";
import { wordRects } from "./word-rects";

/** A piece of text on one line, to draw again. */
type Glyphs = { text: string; box: Rect; el: HTMLElement };

/** The chapter's letters and washes, in the space of `origin`. */
function measureText(root: HTMLElement, origin: { left: number; top: number }) {
  const glyphs: Glyphs[] = [];
  const range = document.createRange();
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const text = n.nodeValue ?? "";
    const el = n.parentElement;
    if (!text.trim() || !el || el.closest(".sr-only")) continue;
    range.selectNodeContents(n);
    const rects = wordRects(range);
    if (rects.length === 1) glyphs.push({ text, box: shifted(rects[0], origin), el });
    else if (rects.length > 1)
      // Over two lines: letter by letter
      for (let i = 0; i < text.length; i++) {
        range.setStart(n, i);
        range.setEnd(n, i + 1);
        const [r] = wordRects(range);
        if (r) glyphs.push({ text: text[i], box: shifted(r, origin), el });
      }
  }
  const washes = [...(root.closest("[data-chapter-sheet]")?.querySelectorAll<SVGRectElement>("[data-wash]") ?? [])]
    .filter((r) => !r.dataset.wash!.startsWith("selection"))
    .map((r) => ({
      box: shifted(r.getBoundingClientRect(), origin),
      color: r.getAttribute("fill") ?? "none",
      opacity: r.getAttribute("fill-opacity") ?? "1",
    }));
  return { glyphs, washes };
}

/** The type a piece of text is set in. */
function typeOf(el: HTMLElement): CSSProperties {
  const s = getComputedStyle(el);
  return {
    fontFamily: s.fontFamily,
    fontSize: s.fontSize,
    fontWeight: s.fontWeight,
    fontStyle: s.fontStyle,
    fontVariantCaps: s.fontVariantCaps as CSSProperties["fontVariantCaps"],
    fontVariantNumeric: s.fontVariantNumeric,
    letterSpacing: s.letterSpacing,
    textTransform: s.textTransform as CSSProperties["textTransform"],
    color: s.color,
  };
}

const placed = (r: Rect): CSSProperties => ({ position: "absolute", left: r.left, top: r.top, width: r.right - r.left, height: r.bottom - r.top });

/** iOS's magnifier: the line under the finger, drawn again above it. */
export default function Loupe({ root, drag, point, origin, ends, label }: { root: HTMLElement; drag: Drag; point: { x: number; y: number }; origin: DOMRect; ends: Ends; label: string | null }) {
  const safe = useSafeInsets();
  const { page, range } = drag;
  // Drawn from one measuring: the text stands still under a drag
  const [text] = useState(() => measureText(root, origin));
  // The line the moving end is on: the edge nearest the finger
  const far = (e: Edge) => Math.hypot((e.top + e.bottom) / 2 - point.y, (e.x - point.x) / 100);
  const held = far(ends.start) < far(ends.end) ? ends.start : ends.end;
  const middle = (held.top + held.bottom) / 2;
  const size = loupeSize(page.line);
  const at = loupePlace(
    { x: point.x + origin.left, y: point.y + origin.top },
    { middle: middle + origin.top, height: page.line },
    { width: window.innerWidth, top: safe.top },
  );
  if (!at) return null;
  const halfW = size.width / 2 / LOUPE_SCALE;
  const halfH = size.height / 2 / LOUPE_SCALE;
  const inView = (r: Rect) => r.right > point.x - halfW && r.left < point.x + halfW && r.bottom > middle - halfH && r.top < middle + halfH;
  // The selection's wash: one run a line
  const runs: Rect[] = [];
  for (let i = range.from; i <= range.to; i++)
    for (const r of new Set([page.words[i].first, page.words[i].last])) {
      const e = edge(r, 0, page.line);
      const run = runs.at(-1);
      if (run && Math.abs(run.top - e.top) < 3) run.right = Math.max(run.right, r.right);
      else runs.push({ left: r.left, right: r.right, top: e.top, bottom: e.bottom });
    }
  return createPortal(
    <div aria-hidden {...{ [SELECTION_UI_ATTR]: "" }} data-loupe className="pointer-events-none fixed top-0 left-0 z-50" style={{ transform: `translate3d(${at.left}px, 0, 0)` }}>
      <div className="transition-transform duration-75 ease-out motion-reduce:transition-none" style={{ transform: `translate3d(0, ${at.top}px, 0)` }}>
        {label && at.top - 30 > safe.top && (
          <p className="surface-float absolute bottom-full left-1/2 mb-1.5 -translate-x-1/2 rounded-field px-2 py-0.5 text-meta whitespace-nowrap tabular-nums">{label}</p>
        )}
        <div
          className="relative origin-[50%_150%] overflow-hidden rounded-full bg-background shadow-lift ring-1 ring-foreground/15 duration-150 animate-in fade-in-0 zoom-in-50 motion-reduce:animate-none"
          style={size}
        >
          <div
            className="absolute top-0 left-0 origin-top-left"
            style={{ transform: `translate(${size.width / 2}px, ${size.height / 2}px) scale(${LOUPE_SCALE}) translate(${-point.x}px, ${-middle}px)` }}
          >
            {text.washes.filter((w) => inView(w.box)).map((w, i) => (
              <div key={`w${i}`} style={{ ...placed(w.box), background: w.color, opacity: w.opacity }} />
            ))}
            {runs.filter(inView).map((r, i) => (
              <div key={`s${i}`} style={{ ...placed(r), background: "var(--selection)" }} />
            ))}
            {text.glyphs.filter((g) => inView(g.box)).map((g) => (
              <span key={`${g.box.left},${g.box.top}`} style={{ ...typeOf(g.el), ...placed(g.box), lineHeight: `${g.box.bottom - g.box.top}px`, whiteSpace: "pre" }}>
                {g.text}
              </span>
            ))}
            <div style={{ ...placed({ left: held.x - STEM / 2, right: held.x + STEM / 2, top: held.top, bottom: held.bottom }), background: "var(--selection-handle)" }} />
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
