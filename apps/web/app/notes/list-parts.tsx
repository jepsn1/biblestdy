import type { NoteAbout } from "@biblestdy/shared";
import { PenLine, Plus, ScanText } from "lucide-react";
import { useState, type ReactNode, type Ref } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "~/components/ui/button";
import { isNativeShell } from "~/lib/api-base";
import { cn } from "~/lib/utils";
import { canScan, usePaperOffered, usePaperStatus } from "../paper/open-paper";
import "../locales/notes-home";
import { useTabMessage } from "../tabs/bar-state";
import type { ListLayout } from "./list-context";
import { NewNoteChoice } from "./new-note-choice";
import { PaperBand, PaperSlab } from "./paper-slab";
import { useStartPaper } from "./use-start-paper";

/** A finger, not a mouse: nothing is dragged here. */
const coarsePointer = () => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;

/**
 * The two ways to a new note, about `place`: writing first and filled,
 * scanning second and quieter (owner, 2026-12-27). With no notes yet the scan
 * is a card (on a desktop the band pages are dropped on); on a book's page
 * both are buttons; beside an open note both are small.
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
      variant="paper"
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
        {reads && isNativeShell() && !canScan() && <p className="text-phone text-pretty text-muted-foreground">{t("notesHome.elsewhere")}</p>}
      </div>
    );
  else if (layout === "pane")
    doors = (
      <div className="flex flex-wrap gap-2">
        {write}
        {offered && (
          <Button variant="raised" size="touch" data-tour="notes-paper" className="flex-1" onClick={() => start(place)}>
            <ScanText aria-hidden />
            {t("notesHome.scanShort")}
          </Button>
        )}
      </div>
    );
  else if (page === "book" || (!empty && !(wide && !coarse && offered)))
    doors = (
      <div className={cn("flex gap-3", wide ? "flex-wrap" : "flex-col")}>
        {write}
        <PaperSlab variant="button" place={place} className={wide ? "w-auto" : undefined} />
      </div>
    );
  else if (wide && !coarse && offered) doors = <PaperBand place={place} over={over} large={empty} onWrite={onWrite} />;
  else
    doors = (
      <div className="flex flex-col gap-3">
        {write}
        <PaperSlab variant="empty" place={place} />
      </div>
    );
  return <div ref={ref}>{doors}</div>;
}

/** "New note", floating over a phone's tabs once the big doors have scrolled
 * away; it asks which of the two. Away while a message has its place. */
export function NewNoteButton({ shown, place, onWrite }: { shown: boolean; place?: NoteAbout; onWrite: () => void }) {
  const { t } = useTranslation();
  const offered = usePaperOffered() === true;
  const message = useTabMessage();
  const [choosing, setChoosing] = useState(false);
  return (
    <>
      <Button
        variant="paper"
        size="touch"
        data-kb-hide=""
        data-new-note=""
        data-shown={(shown && !message) || undefined}
        inert={!shown || message}
        className="new-note"
        onClick={() => (offered ? setChoosing(true) : onWrite())}
      >
        <Plus aria-hidden />
        {t("notesHome.newNote")}
      </Button>
      <NewNoteChoice open={choosing} onOpenChange={setChoosing} about={place ?? null} onWrite={onWrite} />
    </>
  );
}

/** The two doors at the bottom of a screen from 640 up that is still narrow,
 * once the big ones have scrolled away. */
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
        "absolute inset-x-0 bottom-0 z-30 bg-page px-[min(1.25rem,24px)] pt-1 pb-(--corner-bottom) shadow-dock forced-colors:border-t transition-[translate,visibility] duration-200 ease-out motion-reduce:transition-none",
        !shown && "invisible translate-y-full",
      )}
    >
      {/* The largest text on the smallest phones: the words, not the icons */}
      <div className="@container">
        <div className="flex min-h-[56px] items-center gap-3 @max-[10rem]:gap-[8px] @max-[10rem]:[&_button]:px-[6px] @max-[10rem]:[&_svg]:hidden">
          <Button variant="paper" size="touch" className="flex-1" onClick={onWrite}>
            <PenLine aria-hidden />
            {t("notesHome.writeShort")}
          </Button>
          {offered && (
            <Button variant="raised" size="touch" className="flex-1" onClick={() => start(place)}>
              <ScanText aria-hidden />
              {t("notesHome.scanShort")}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
