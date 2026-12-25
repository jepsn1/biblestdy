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

/** The edges of the pages under the slab: two hairlines of its own colour. */
const PAGES_UNDER =
  "shadow-[0_4px_0_-2px_var(--background),0_5px_0_-2px_var(--paper-accent),0_8px_0_-4px_var(--background),0_9px_0_-4px_var(--paper-accent)] mb-2";

const SIZE: Record<PaperSlabProps["variant"], string> = {
  slab: cn("min-h-[88px] rounded-xl", PAGES_UNDER),
  empty: cn("min-h-[max(200px,40dvh)] rounded-2xl", PAGES_UNDER),
  button: "min-h-[56px]",
};

/** "Photograph a page": opens the paper sheet. A skeleton of the same size
 * while it isn't known whether paper is offered; nothing where it isn't. */
export function PaperSlab({ place, variant, className }: PaperSlabProps) {
  const { t } = useTranslation();
  const offered = usePaperOffered();
  const start = useStartPaper();
  if (offered === undefined) return <Skeleton aria-hidden className={cn("w-full rounded-lg", SIZE[variant], variant !== "button" && "shadow-none", className)} />;
  if (!offered) return null;

  if (variant === "button")
    return (
      <Button variant="paper" size="xl" data-tour="notes-paper" className={cn("w-full", className)} onClick={() => start(place)}>
        <Camera aria-hidden />
        {t("notesHome.slab")}
      </Button>
    );

  const words = (
    <span className="flex max-w-full min-w-0 flex-col gap-0.5 break-words hyphens-auto">
      <span className="text-lead font-bold">{t("notesHome.slab")}</span>
      <span className="text-phone font-normal">{t("notesHome.slabSub")}</span>
    </span>
  );
  return (
    <Button
      variant="paper"
      size="door"
      data-tour="notes-paper"
      className={cn(
        // px: large text needs the width more than the edges do
        "@container relative overflow-visible px-[20px]",
        SIZE[variant],
        variant === "empty" && "flex-col items-stretch justify-between gap-6 p-6",
        className,
      )}
      onClick={() => start(place)}
    >
      {variant === "empty" && <PaperDrawing className="mx-auto size-auto h-[max(120px,22dvh)]" />}
      {/* Large text: the words need the whole width */}
      <span className="flex w-full min-w-0 items-center gap-4 @max-[14rem]:flex-col @max-[14rem]:items-start @max-[14rem]:gap-2">
        <span className="flex size-[52px] shrink-0 items-center justify-center rounded-full bg-paper-accent-foreground/15">
          <Camera aria-hidden className="size-[28px]" />
        </span>
        {words}
      </span>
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
      className={cn(
        "flex items-center gap-8 rounded-2xl border-2 border-dashed px-8 py-7 transition-colors motion-reduce:transition-none @min-[60rem]:px-12",
        large ? "min-h-[max(280px,40dvh)]" : "min-h-[200px]",
        over ? "border-solid border-paper-accent bg-paper-accent/10" : "border-paper-accent/45 bg-card",
      )}
    >
      <PaperDrawing className={cn("w-auto text-paper-accent @max-[36rem]:hidden", large ? "h-52" : "h-36")} />
      <div className="flex min-w-0 flex-1 flex-col gap-5">
        <div className="flex flex-col gap-1">
          <p className="font-serif text-title font-medium text-balance">{t(over ? "notesHome.dropNow" : "notesHome.dropTitle")}</p>
          <p className="text-phone text-muted-foreground">{t("notesHome.dropBody", { keys: `${modKey()}V` })}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button variant="paper" size="xl" onClick={() => void choose()}>
            <Camera aria-hidden />
            {t("notesHome.choosePhoto")}
          </Button>
          <Button variant="outline" size="xl" data-tour="notes-new" onClick={onWrite}>
            <PenLine aria-hidden />
            {t("notesHome.write")}
          </Button>
        </div>
      </div>
    </div>
  );
}
