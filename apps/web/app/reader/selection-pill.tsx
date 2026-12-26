import type { Anchor } from "@biblestdy/shared";
import { Ellipsis, FileInput, Highlighter, PenLine } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { useSafeInsets } from "~/lib/safe-area";
import { cn, focusRing } from "~/lib/utils";
import { useTabMessage, useTabPhone } from "../tabs/bar-state";
import { clearView } from "./clear-view";
import { clearScroll, pillLeft, pillSide, pillTop, type PillSide } from "./held-selection";
import { HANDLE_HIT } from "./selection-geometry";

type Rect = { left: number; right: number; top: number; bottom: number };

const surface = "surface-float absolute z-30 rounded-field";
const button = cn(
  "inline-flex min-h-11 items-center gap-1.5 rounded-control px-2.5 font-medium whitespace-nowrap answers hover:bg-wash active:bg-wash-press [&_svg]:size-4 [&_svg]:shrink-0",
  focusRing,
);

/**
 * The phone's tap-selection pill (#206), with a note open "Add to note" first: Highlight · Write in margin · More,
 * each an icon + word; large text wraps to more rows. A tap beside it closes;
 * Close itself shows on focus (screen readers, keys). Above the selection, as iOS's own
 * menu, or below it: it lies in the scrolled text (`host`) and moves with
 * the words, changing sides when it would leave the screen. Never takes focus,
 * never covers the selected words; a tap on its surface outside the
 * buttons lets the selection go. Fades in with a 4px rise (none with
 * reduced motion); remounted each time it shows.
 */
export function SelectionPill({
  host,
  ends,
  anchor,
  label,
  range,
  color,
  onAdd,
  onHighlight,
  onWrite,
  onMore,
  onClose,
}: {
  /** The scrolled box the pill lies in. */
  host: HTMLElement;
  /** The selection's first and last piece, read when the pill is placed. */
  ends: () => { start: Rect; end: Rect } | null;
  /** The pill is placed anew when it changes. */
  anchor: Anchor;
  /** Accessible name — carries the reference. */
  label: string;
  /** The reference, shown when the selection spans verses. */
  range: string | null;
  /** The last-used highlight colour (its dot). */
  color: string;
  /** With a note open: the verse goes straight into it, first in the row. */
  onAdd?: () => void;
  onHighlight: () => void;
  onWrite: () => void;
  onMore: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<{ side: PillSide; left: number; top: number } | null>(null);
  const side = useRef<PillSide | null>(null);
  const safe = useSafeInsets();
  const phone = useTabPhone();
  const message = useTabMessage();
  /** Scrolling the words clear by itself: its place is already the last one. */
  const gliding = useRef(false);
  const place = (settled: boolean, clear = false) => {
    const el = ref.current;
    const sel = ends();
    const vp = host.closest('[data-slot="scroll-area-viewport"]');
    if (!el || !sel || !vp) return;
    const screen = vp.getBoundingClientRect();
    const view = clearView(vp, safe.bottom);
    // A word taken beside or under a floating row comes out from there
    const wanted = clear && phone ? clearScroll(sel.start, sel.end, view, screen, HANDLE_HIT) : 0;
    const by = Math.max(-vp.scrollTop, Math.min(wanted, vp.scrollHeight - vp.clientHeight - vp.scrollTop));
    const moved = (r: Rect): Rect => ({ ...r, top: r.top - by, bottom: r.bottom - by });
    const start = moved(sel.start);
    const end = moved(sel.end);
    const origin = host.getBoundingClientRect();
    if (Math.abs(by) >= 1) {
      gliding.current = true;
      vp.scrollBy({ top: by, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    }
    const next = pillSide(side.current, start, end, el.offsetHeight, view, settled, screen);
    if (!next || (next === side.current && next !== "edge")) return;
    if (side.current) el.animate({ opacity: [0, 1] }, 120);
    side.current = next;
    // In the text's own space: from here on it scrolls by itself
    setAt({
      side: next,
      left: pillLeft(start, end, el.offsetWidth, view) - origin.left,
      top: pillTop(next, start, end, el.offsetHeight, view) - (origin.top - by),
    });
  };
  const latest = useRef(place);
  useLayoutEffect(() => {
    latest.current = place;
  });
  useLayoutEffect(() => {
    side.current = null;
    latest.current(true, true);
  }, [anchor, safe]);
  // A message line came over the tabs, or went: the words stay
  const hadMessage = useRef(message);
  useLayoutEffect(() => {
    if (hadMessage.current === message) return;
    hadMessage.current = message;
    side.current = null;
    latest.current(true);
  }, [message]);
  useEffect(() => {
    let settle = 0;
    const onScroll = () => {
      if (!gliding.current) latest.current(false);
      window.clearTimeout(settle);
      settle = window.setTimeout(() => {
        gliding.current = false;
        latest.current(true);
      }, 150);
    };
    document.addEventListener("scroll", onScroll, { capture: true, passive: true });
    return () => {
      document.removeEventListener("scroll", onScroll, { capture: true });
      window.clearTimeout(settle);
    };
  }, []);
  return createPortal(
    // A tap on the surface between buttons lets the selection go (as on the text)
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions
    <div
      ref={ref}
      data-selection-ui=""
      role="group"
      aria-label={label}
      className={cn(surface, "p-0.5 transition-none duration-120 animate-in fade-in-0 slide-in-from-bottom-1 motion-reduce:animate-none")}
      style={at ? { left: at.left, top: at.top } : { left: 0, top: 0, visibility: "hidden" }}
      onClick={(e) => {
        if (!(e.target as Element).closest("button")) onClose();
      }}
    >
      {range && (
        <p aria-hidden className="px-3 pt-1 text-meta text-muted-foreground">
          {range}
        </p>
      )}
      <div className={cn("flex flex-wrap", onAdd && "[&>button:not(:last-child)]:gap-1 [&>button:not(:last-child)]:px-2")}>
        {onAdd && (
          <button type="button" className={cn(button, "font-semibold")} onClick={onAdd}>
            <FileInput aria-hidden className="text-paper-accent max-[359px]:hidden" />
            {t("menu.addToOpen")}
          </button>
        )}
        <button type="button" className={button} onClick={onHighlight}>
          {/* The pen with the colour it will use as a dot on its tip */}
          <span aria-hidden className={cn("relative inline-flex", onAdd && "max-[359px]:hidden")}>
            <Highlighter />
            <span
              className="absolute -right-0.5 -bottom-0.5 size-[8px] rounded-full ring-1 ring-foreground/30"
              style={{ background: color }}
            />
          </span>
          {t("menu.pillHighlight")}
        </button>
        <button type="button" className={button} onClick={onWrite}>
          <PenLine aria-hidden className={onAdd && "max-[439px]:hidden"} />
          {/* A narrow phone keeps its one row; four of them are short words too */}
          <span className={onAdd ? "hidden" : "max-[359px]:hidden"}>{t("menu.annotate")}</span>
          <span className={onAdd ? undefined : "min-[360px]:hidden"}>{t("menu.pillWrite")}</span>
        </button>
        <button type="button" aria-haspopup="menu" className={button} onClick={onMore}>
          <Ellipsis aria-hidden className={onAdd && "max-[439px]:hidden"} />
          {t("menu.pillMore")}
        </button>
        <button type="button" className={cn(button, "not-focus-visible:sr-only")} onClick={onClose}>
          {t("menu.pillClose")}
        </button>
      </div>
    </div>,
    host,
  );
}
