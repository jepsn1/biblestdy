import type { Note } from "@biblestdy/shared";
import { Camera, Check, ChevronDown, ChevronUp, Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "~/components/ui/button";
import { cn } from "~/lib/utils";
import "../locales/note-editor";
import "../locales/notes-home";
import { overviewRows } from "../notes/note-list";
import { useNoteTags } from "./use-tags";

/**
 * What stands around an open note's text besides the text: a chunk of its
 * own, fetched with the note, so it costs the reader's first paint nothing.
 */
export { AboutPicker, AboutRow } from "../notes/about-row";

/** In the note's header, after the first save of a visit; it stays (a failed
 * save says so in the note's notice line). `look`: a note just made from
 * paper asks to be read; `brief` keeps that to one word on screen. */
export function SavedMark({ look, brief }: { look: boolean; brief: boolean }) {
  const { t } = useTranslation();
  return (
    <span className="flex min-w-0 items-center gap-1 text-control text-muted-foreground">
      <Check aria-hidden className="size-4 shrink-0" />
      {look ? (
        <>
          <span className={cn("max-md:max-w-[8.5rem]", brief && "sr-only")}>{t("noteEditor.savedLook")}</span>
          {brief && <span aria-hidden>{t("noteEditor.saved")}</span>}
        </>
      ) : (
        t("noteEditor.saved")
      )}
    </span>
  );
}

/**
 * The one row under the text: "5 verses · 2 topics", which opens them, and
 * the way to photograph a page; open, "+ Verse" has that place.
 */
export function NoteFoot({
  note,
  body,
  open,
  controls,
  onToggle,
  onAddVerse,
  onFromPaper,
}: {
  note: Pick<Note, "id" | "anchors">;
  /** The live body (ahead of the save). */
  body: string;
  open: boolean;
  /** The id of what it opens. */
  controls: string;
  onToggle: () => void;
  onAddVerse: () => void;
  onFromPaper?: () => void;
}) {
  const { t } = useTranslation();
  const { tags } = useNoteTags(note.id);
  const verses = overviewRows(body, note.anchors).length;
  const Chevron = open ? ChevronDown : ChevronUp;
  return (
    <div data-note-foot="" className="flex flex-wrap items-center justify-between gap-x-2 px-[calc(var(--note-edge)-13px)]">
      <Button
        variant="ghost"
        size="touch"
        aria-expanded={open}
        aria-controls={controls}
        // Keeps the editor's focus (and the phone keyboard) while it opens
        onMouseDown={(e) => e.preventDefault()}
        onClick={onToggle}
        className="px-[12px] text-left font-normal text-muted-foreground aria-expanded:bg-transparent"
      >
        <span className="tabular-nums">
          {verses ? t("noteEditor.verses", { count: verses }) : t("noteEditor.verses")}
          <span aria-hidden> · </span>
          <span className="sr-only">, </span>
          {tags.length ? t("noteEditor.topics", { count: tags.length }) : t("noteEditor.topics")}
        </span>
        <Chevron aria-hidden />
      </Button>
      {open ? (
        <Button variant="ghost" size="touch" aria-label={t("note.insertVerseTitle")} onClick={onAddVerse} className="px-[12px]">
          <Plus aria-hidden />
          {t("note.verseButton")}
        </Button>
      ) : (
        onFromPaper && (
          <Button variant="ghost" size="touch" aria-label={t("noteEditor.photograph")} onClick={onFromPaper} className="px-[12px]">
            <Camera aria-hidden />
            {t("notesHome.fromPaper")}
          </Button>
        )
      )}
    </div>
  );
}
