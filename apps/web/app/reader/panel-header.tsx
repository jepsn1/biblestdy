import type * as React from "react";
import { ChevronLeft, X } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { Hint } from "~/components/hint";
import { Button } from "~/components/ui/button";
import { useSwipeBack } from "~/lib/swipe-back";
import { cn } from "~/lib/utils";

/** Where a back button leads. */
export type Way = {
  text: string;
  /** What follows it and is never cut (a chapter's number). */
  number?: string;
  /** Instead of `text`, where that doesn't fit. */
  short?: string;
};

/**
 * One header for every side panel and drawer (#62): note, connections,
 * settings — desktop and phone alike. Title area left (an h2, or the note's
 * title input), a visible × right, a hairline below once the
 * list under it has scrolled. The × is always
 * there: a swipe handle alone is a hidden gesture. `closeAs` renders it as
 * the surface's own Close part (a focus-trapping popover needs one).
 */
export function PanelHeader({
  children,
  onClose,
  closeLabel,
  closeAs = (button) => button,
  closeText,
  closeFirst = false,
  back = false,
  actions,
  className,
}: {
  children: React.ReactNode;
  onClose: () => void;
  closeLabel: string;
  closeAs?: (button: React.ReactElement) => React.ReactElement;
  /** A visible word with the × (#261 panel: the note's Close reads "Luk" —
   * a lone grey × was mistaken for nothing). Beside it on desktop; on phones
   * small and muted under it, tab-bar style (#262, owner). The accessible
   * name stays `closeLabel` ("Luk note"), which holds the word too. */
  closeText?: string | Way;
  /** Close leads the row, before the title area (an open note: the way out
   * first, "Mere" last). */
  closeFirst?: boolean;
  /** Closing goes back a screen: "‹ Noter" on one line, not "×". */
  back?: boolean;
  /** Controls left of Close (the note's "Mere" menu). */
  actions?: React.ReactNode;
  className?: string;
}) {
  useSwipeBack(back);
  const close = (
    <Hint label={closeLabel} shortcut="Esc">
      {closeAs(
        closeText ? (
          <Button
            variant="ghost"
            aria-label={closeLabel}
            data-swipe-back={back ? "" : undefined}
            onClick={onClose}
            className={cn(
              "shrink-0 gap-1 px-2.5 font-medium text-foreground",
              back ? "h-auto min-h-[48px] min-w-0 shrink justify-start pr-3 pl-0 text-phone" : "tab-label h-11 md:h-10",
              // Its × on the line the title and the text start at
              closeFirst && !back && "md:pl-1",
            )}
          >
            {back ? <ChevronLeft aria-hidden className="size-5" /> : <X aria-hidden className="size-[1.125rem]" />}
            {typeof closeText === "string" ? <span>{closeText}</span> : <WayWord way={closeText} />}
          </Button>
        ) : (
          <Button variant="ghost" aria-label={closeLabel} onClick={onClose} className="size-[48px] text-muted-foreground pointer-fine:size-[36px]">
            <X className="size-5" />
          </Button>
        ),
      )}
    </Hint>
  );
  return (
    <header
      className={cn(
        "flex min-h-12 shrink-0 items-center gap-2 border-b border-transparent py-1.5 pr-2 pl-4 has-[+[data-overflow-y-start]]:border-hair",
        className,
      )}
    >
      {closeFirst && close}
      <div data-gives-way="" className="flex min-w-0 flex-1 items-center">{children}</div>
      {actions}
      {!closeFirst && close}
    </header>
  );
}

/** On one line: the short name where the whole one has no room, then a name cut
 * short; never its number. */
function WayWord({ way: { text, number, short } }: { way: Way }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [brief, setBrief] = useState(false);
  useLayoutEffect(() => {
    const word = ref.current;
    const row = word?.closest("header");
    const button = word?.closest("button");
    if (!word || !row || !button || !short) return;
    const fit = () => {
      const whole = word.querySelector<HTMLElement>("[data-whole]");
      if (!whole) return;
      const px = (el: Element, name: "paddingLeft" | "paddingRight" | "columnGap") => parseFloat(getComputedStyle(el)[name]) || 0;
      let room = row.clientWidth - px(row, "paddingLeft") - px(row, "paddingRight") - (button.offsetWidth - word.offsetWidth);
      for (const el of row.children) if (!el.contains(button)) room -= (el.hasAttribute("data-gives-way") ? 0 : (el as HTMLElement).offsetWidth) + px(row, "columnGap");
      setBrief(whole.offsetWidth > room);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(row);
    return () => ro.disconnect();
  }, [text, number, short]);
  const end = number && <span className="shrink-0">&nbsp;{number}</span>;
  return (
    <span ref={ref} className="relative flex min-w-0">
      <span className="truncate">{brief ? short : text}</span>
      {end}
      {short && (
        <span data-whole="" aria-hidden className="invisible absolute left-0 flex whitespace-nowrap">
          {text}
          {end}
        </span>
      )}
    </span>
  );
}

/** The panel title style shared by every PanelHeader. */
export const panelTitleClass = "min-w-0 font-serif text-title font-medium break-words hyphens-auto";
