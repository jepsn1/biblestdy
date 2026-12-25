import type { NoteAbout } from "@biblestdy/shared";
import { Camera, PenLine } from "lucide-react";
import { useTranslation } from "react-i18next";
import { modKey } from "~/components/hint";
import { Button } from "~/components/ui/button";
import { Skeleton } from "~/components/ui/skeleton";
import { cn } from "~/lib/utils";
import { choosePhotos } from "../paper/camera";
import { usePaperOffered, usePaperStatus } from "../paper/open-paper";
import "../locales/notes-home";
import { PaperDrawing } from "./paper-drawing";
import { useStartPaper } from "./use-start-paper";

export interface PaperSlabProps {
  /** What the new note will be about. */
  place?: NoteAbout;
  /** slab: the big one on Notes. empty: Notes with no notes yet, about 40% of
   * the viewport. button: 56px, on a book's page and in the reader's empty
   * panel. */
  variant: "slab" | "empty" | "button";
  className?: string;
}

const SIZE: Record<PaperSlabProps["variant"], string> = {
  slab: "min-h-[136px] rounded-card",
  empty: "min-h-[max(220px,40dvh)] rounded-card",
  button: "min-h-[56px]",
};

/** "Photograph a page": opens the paper sheet. A skeleton of the same size
 * while it isn't known whether paper is offered; nothing where it isn't. */
export function PaperSlab({ place, variant, className }: PaperSlabProps) {
  const { t } = useTranslation();
  const offered = usePaperOffered();
  const start = useStartPaper();
  if (offered === undefined) return <Skeleton aria-hidden className={cn("w-full rounded-control", SIZE[variant], className)} />;
  if (!offered) return null;

  if (variant === "button")
    return (
      <Button variant="paper" size="xl" data-tour="notes-paper" className={cn("w-full", className)} onClick={() => start(place)}>
        <Camera aria-hidden />
        {t("notesHome.slab")}
      </Button>
    );

  const empty = variant === "empty";
  return (
    <Button
      variant="paper"
      size="door"
      data-tour="notes-paper"
      className={cn(
        // px: large text needs the width more than the edges do
        "@container relative flex-col items-stretch gap-3 overflow-hidden p-[20px]",
        SIZE[variant],
        empty ? "justify-start" : "justify-between",
        className,
      )}
      onClick={() => start(place)}
    >
      <Camera aria-hidden className="size-7" />
      <span className="relative z-10 flex max-w-full min-w-0 flex-col break-words hyphens-auto">
        <span className="text-lead font-semibold">{t("notesHome.slab")}</span>
        <span className="text-phone font-normal">{t("notesHome.slabSub")}</span>
      </span>
      {/* The page, slid in from below, as wide as the words leave room for.
          Large text needs all of it */}
      <PaperDrawing
        onAccent
        className={cn(
          "absolute",
          empty ? "top-[8.5rem] left-1/2 -translate-x-1/2 [--w:min(15rem,64cqw)] @max-[14rem]:hidden" : "right-[4px] bottom-[calc(var(--w)*-0.34)] [--w:min(6.25rem,calc(100cqw+20px-13.5rem))] @max-[17rem]:hidden @min-[30rem]:right-6 @min-[30rem]:[--w:8rem]",
        )}
      />
    </Button>
  );
}

/**
 * The same way in on a desktop: a band that says pages can be dropped (they
 * can be, anywhere on the page: use-image-drop), with the photo and the
 * writing button in it. `large` = no notes yet.
 */
export function PaperBand({
  place,
  over,
  large = false,
  onWrite,
}: {
  place?: NoteAbout;
  /** Files are over the page now. */
  over: boolean;
  large?: boolean;
  onWrite: () => void;
}) {
  const { t } = useTranslation();
  const start = useStartPaper();
  const consented = usePaperStatus()?.consented === true;
  /** The first time the sheet explains itself before any photo is chosen. */
  async function choose() {
    if (!consented) return start(place);
    const files = await choosePhotos("library");
    if (files.length) start(place, files);
  }
  return (
    <div
      data-tour="notes-paper"
      data-paper-over={over || undefined}
      className={cn(
        "answers-depth relative flex items-center rounded-card px-[24px] py-8 @min-[36rem]:pr-[13.5rem] @min-[60rem]:pr-[20rem] @min-[60rem]:pl-[40px]",
        large ? "min-h-[clamp(300px,40dvh,380px)]" : "min-h-[216px]",
        over
          ? "bg-over shadow-lift ring-2 ring-paper-accent"
          : "bg-door shadow-rest",
        "forced-colors:border",
      )}
    >
      {/* Its foot is behind the card's edge; its head may rise past the top */}
      <span aria-hidden className="paper-pocket pointer-events-none absolute inset-0 [clip-path:inset(-4rem_0_0_0_round_0_0_1rem_1rem)] @max-[36rem]:hidden">
        <PaperDrawing onPick={() => void choose()} className={cn("absolute right-6 [--w:12rem] @min-[60rem]:right-14", large ? "bottom-[calc(var(--w)*-0.38)] @min-[60rem]:[--w:21.5rem]" : "bottom-[calc(var(--w)*-0.5)] @min-[60rem]:[--w:15rem]")} />
      </span>
      <div className="relative flex min-w-0 flex-1 flex-col gap-6">
        <div className="flex flex-col gap-1">
          <p className="font-serif text-title font-medium text-balance">{t(over ? "notesHome.dropNow" : "notesHome.dropTitle")}</p>
          <p className={cn("text-phone", over ? "text-foreground" : "text-muted-foreground")}>{t("notesHome.dropBody", { keys: `${modKey()}V` })}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button variant="paper" size="xl" data-stir="" data-choose="" onClick={() => void choose()}>
            <Camera aria-hidden />
            {t("notesHome.choosePhoto")}
          </Button>
          <Button variant="raised" size="xl" data-tour="notes-new" onClick={onWrite}>
            <PenLine aria-hidden />
            {t("notesHome.write")}
          </Button>
        </div>
      </div>
    </div>
  );
}
