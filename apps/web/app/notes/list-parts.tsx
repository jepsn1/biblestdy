import type { NoteAbout } from "@biblestdy/shared";
import { Camera, ChevronLeft, PenLine, Search, X } from "lucide-react";
import { useId, useRef, useState, type ReactNode, type Ref } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { isNativeShell } from "~/lib/api-base";
import { cn, focusRing } from "~/lib/utils";
import { canPhotograph, usePaperOffered, usePaperStatus } from "../paper/open-paper";
import "../locales/notes-home";
import type { ListLayout } from "./list-context";
import { PaperBand, PaperSlab } from "./paper-slab";
import { useStartPaper } from "./use-start-paper";

/** "‹ 3 Mos 14", "‹ Notes": the way back, named by where it goes. */
export function BackLink({ to, before, children }: { to: string; /** Read out before the name. */ before?: string; children: ReactNode }) {
  return (
    <Link
      to={to}
      className={cn(
        "-ml-2 inline-flex min-h-12 max-w-full items-center gap-1 self-start rounded-control pr-3 pl-0 text-phone font-medium text-muted-foreground answers hover:bg-wash hover:text-foreground active:bg-wash-press",
        focusRing,
      )}
    >
      <ChevronLeft aria-hidden className="size-5 shrink-0" />
      {before && <span className="sr-only">{before} </span>}
      <span className="truncate">{children}</span>
    </Link>
  );
}

/** The page's name, 32px (`grand`: 44). Takes focus when the list changes
 * page under a reader who followed a link. */
export function PageTitle({ children, grand = false, count }: { children: ReactNode; grand?: boolean; count?: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <h1
        tabIndex={-1}
        data-list-title=""
        className={cn("font-serif font-medium break-words hyphens-auto outline-none", grand ? "text-hero" : "text-display")}
      >
        {children}
      </h1>
      {count && <p className="text-phone text-muted-foreground tabular-nums">{count}</p>}
    </div>
  );
}

export function SearchField({ value, onChange, className }: { value: string; onChange: (value: string) => void; className?: string }) {
  const { t } = useTranslation();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  return (
    <div data-tour="notes-search" className={cn("relative rounded-field", className)}>
      <label htmlFor={id} className="sr-only">
        {t("notesHome.search")}
      </label>
      <Search aria-hidden className="pointer-events-none absolute top-1/2 left-[14px] size-5 -translate-y-1/2 text-muted-foreground" />
      <Input
        ref={input}
        id={id}
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape" && value) onChange("");
        }}
        placeholder={t("notesHome.search")}
        autoComplete="off"
        className={cn("answers h-[max(48px,3rem)] rounded-field border-transparent bg-wash pr-[10px] pl-[calc(1.25rem+24px)] text-phone text-ellipsis placeholder:text-ellipsis hover:bg-wash-current hover:placeholder:text-foreground focus-visible:bg-raised md:text-phone dark:bg-wash dark:hover:bg-wash-current dark:focus-visible:bg-raised [&::-webkit-search-cancel-button]:hidden", value && "pr-[48px]")}
      />
      {value && (
        <button
          type="button"
          aria-label={t("notesHome.clearSearch")}
          onClick={() => {
            onChange("");
            input.current?.focus();
          }}
          className={cn("absolute inset-y-0 right-0 flex w-[48px] items-center justify-center rounded-field text-muted-foreground answers hover:text-foreground", focusRing)}
        >
          <X aria-hidden className="size-5" />
        </button>
      )}
    </div>
  );
}

/** A finger, not a mouse: nothing is dragged here. */
const coarsePointer = () => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;

/**
 * The two ways to a new note, about `place`. On the index the photo one is
 * the slab (on a desktop the band pages are dropped on); on a book's page
 * both are buttons; beside an open note both are small. Where pages can't be
 * read there is one door, and it is the filled one.
 */
export function Doors({
  ref,
  page,
  layout,
  place,
  over = false,
  empty = false,
  onWrite,
}: {
  ref?: Ref<HTMLDivElement>;
  page: "home" | "book";
  layout: ListLayout;
  place?: NoteAbout;
  over?: boolean;
  /** No notes yet. */
  empty?: boolean;
  onWrite: () => void;
}) {
  const { t } = useTranslation();
  const offered = usePaperOffered();
  const reads = usePaperStatus()?.available === true;
  const start = useStartPaper();
  const [coarse] = useState(coarsePointer);
  const wide = layout === "wide";

  const write = (
    <Button
      variant={offered === false ? "paper" : "raised"}
      size={layout === "pane" ? "touch" : "xl"}
      data-tour="notes-new"
      className={cn(!wide && "w-full", layout === "pane" && "flex-1")}
      onClick={onWrite}
    >
      <PenLine aria-hidden />
      {t("notesHome.write")}
    </Button>
  );

  let doors: ReactNode;
  if (offered === false)
    doors = (
      <div className="flex flex-col items-start gap-3">
        {write}
        {/* An app from before the camera (it would be shut down for asking) */}
        {reads && isNativeShell() && !canPhotograph() && <p className="text-phone text-pretty text-muted-foreground">{t("notesHome.elsewhere")}</p>}
      </div>
    );
  else if (layout === "pane")
    doors = (
      <div className="flex flex-wrap gap-2">
        {offered && (
          <Button variant="paper" size="touch" data-tour="notes-paper" className="flex-1" onClick={() => start(place)}>
            <Camera aria-hidden />
            {t("notesHome.fromPaper")}
          </Button>
        )}
        {write}
      </div>
    );
  else if (page === "book")
    doors = (
      <div className={cn("flex gap-3", wide ? "flex-wrap" : "flex-col")}>
        <PaperSlab variant="button" place={place} className={wide ? "w-auto min-w-[16rem]" : undefined} />
        {write}
      </div>
    );
  else if (wide && !coarse && offered) doors = <PaperBand place={place} over={over} large={empty} onWrite={onWrite} />;
  else
    doors = (
      <div className="flex flex-col gap-3">
        <PaperSlab variant={empty ? "empty" : "slab"} place={place} className={wide && !empty ? "min-h-[180px]" : undefined} />
        {write}
      </div>
    );
  return <div ref={ref}>{doors}</div>;
}

/** The same two at the bottom of a phone, once the big ones have scrolled
 * away. */
export function DoorBar({ shown, place, onWrite }: { shown: boolean; place?: NoteAbout; onWrite: () => void }) {
  const { t } = useTranslation();
  const offered = usePaperOffered() === true;
  const start = useStartPaper();
  return (
    <div
      data-kb-hide=""
      data-door-bar=""
      inert={!shown}
      className={cn(
        "absolute inset-x-0 bottom-0 z-30 bg-page px-[min(1.25rem,24px)] pt-1 pb-(--corner-bottom) shadow-dock transition-[translate,visibility] duration-200 ease-out motion-reduce:transition-none",
        !shown && "invisible translate-y-full",
      )}
    >
      {/* The largest text on the smallest phones: the words, not the icons */}
      <div className="@container">
        <div className="flex min-h-[56px] items-center gap-3 @max-[10rem]:gap-[8px] @max-[10rem]:[&_button]:px-[6px] @max-[10rem]:[&_svg]:hidden">
          {offered && (
            <Button variant="paper" size="touch" className="flex-1" onClick={() => start(place)}>
              <Camera aria-hidden />
              {t("notesHome.fromPaper")}
            </Button>
          )}
          <Button variant={offered ? "raised" : "paper"} size="touch" className="flex-1" onClick={onWrite}>
            <PenLine aria-hidden />
            {t("notesHome.writeShort")}
          </Button>
        </div>
      </div>
    </div>
  );
}
