import type { Anchor, Annotation, AnnotationMark, Highlight, HighlightColor, ScriptureRef } from "@biblestdy/shared";
import { scriptureLinkMarkdown } from "@biblestdy/shared";
import { BookOpen, Eraser, FileText, Link2, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cn, focusRing } from "~/lib/utils";
import { plainMarkdown } from "../paper/insert-text";
import { NOTE_INK_TEXT } from "./highlight-colors";
import { versification } from "./localizer";
import { MARGIN_MAX } from "./margin-sheet-loader";
import { ActionMenuColors, ActionMenuItem, ActionMenuSeparator, MarkIcon, MenuCtx } from "./selection-menu";
import type { NoteAtWord } from "./word-click";

export { AnnotationEditor } from "./annotation-editor";

/** Plain buttons, on desktop too: the sheet is a panel, not a menu, and a
 * choice in it leaves it open. */
const PLAIN = { mobile: true, close: () => {} };

/** Everything but the text (margin-notes-spec 3.5): the notes linked at the
 * words, their highlight, the pen mark, and Delete. */
export function MarginRows({
  annotation,
  highlight,
  notes,
  preferred,
  read,
  onOpenNote,
  onRecolor,
  onRemoveHighlight,
  onAddToNote,
  onMark,
  onDelete,
}: {
  annotation: Annotation;
  highlight?: Highlight;
  notes: NoteAtWord[];
  preferred?: HighlightColor;
  /** Away from the text (Notes): the way to it. */
  read?: { label: string; onRead: () => void };
  onOpenNote: (noteId: string) => void;
  onRecolor?: (color: HighlightColor) => void;
  onRemoveHighlight?: () => void;
  /** Absent: there are no notes yet. */
  onAddToNote?: () => void;
  /** Absent: written in another translation, whose words its mark is on. */
  onMark?: (mark: AnnotationMark) => void;
  onDelete: () => void;
}) {
  const { t } = useTranslation();
  const mark = annotation.mark ?? (annotation.startVerse !== annotation.endVerse ? "bracket" : "circle");
  // A saved box stays, and stands as a choice until another is picked
  const marks: AnnotationMark[] = ["underline", "circle", "bracket"];
  if (mark === "contour") marks.push("contour");
  return (
    <MenuCtx.Provider value={PLAIN}>
      {read && (
        <ActionMenuItem icon={<BookOpen aria-hidden />} onSelect={read.onRead}>
          {read.label}
        </ActionMenuItem>
      )}
      {notes.map((n) => (
        <ActionMenuItem key={n.noteId} icon={<FileText aria-hidden style={{ color: NOTE_INK_TEXT }} />} onSelect={() => onOpenNote(n.noteId)}>
          <span className="min-w-0 flex-1 truncate">{t("margin.open", { title: n.title || t("note.untitled") })}</span>
        </ActionMenuItem>
      ))}
      {highlight && preferred && onRecolor && onRemoveHighlight && (
        <>
          <ActionMenuColors value={highlight.color} preferred={preferred} onPick={onRecolor} />
          <ActionMenuItem icon={<Eraser aria-hidden />} onSelect={onRemoveHighlight}>
            {t("menu.removeHighlight")}
          </ActionMenuItem>
          <ActionMenuSeparator />
        </>
      )}
      {onAddToNote && (
        <ActionMenuItem icon={<Link2 aria-hidden />} onSelect={onAddToNote}>
          {t("menu.noteLink")}
        </ActionMenuItem>
      )}
      {onMark && (
        <div role="group" aria-label={t("marks.style")} className="mark-cells">
          {marks.map((m) => (
            <button key={m} type="button" aria-pressed={m === mark} onClick={() => onMark(m)} className={cn("menu-row", focusRing)}>
              <MarkIcon mark={m} className="size-5" />
              {t(`marks.${m}`)}
            </button>
          ))}
        </div>
      )}
      <ActionMenuSeparator line />
      <ActionMenuItem destructive icon={<Trash2 aria-hidden />} onSelect={onDelete}>
        {t("note.delete")}
      </ActionMenuItem>
    </MenuCtx.Provider>
  );
}

/** The last 50 characters are counted down; at the end the way on is a note.
 * `rest`: what was pasted beyond, kept for that note. */
export function MarginLimit({ text, rest = "", onAsNote }: { text: string; rest?: string; onAsNote: (text: string) => void }) {
  const { t } = useTranslation();
  const left = MARGIN_MAX - text.length;
  if (left > 50) return null;
  if (left > 0 && !rest) return <p className="px-[2px] pt-[8px] text-list text-muted-foreground tabular-nums">{t("margin.left", { count: left })}</p>;
  return (
    <div role="status" className="flex flex-wrap items-center gap-x-[8px] px-[2px] pt-[8px] text-list text-muted-foreground">
      <span>{t("margin.full")}</span>
      {rest && <span>{t("margin.cut", { count: rest.length })}</span>}
      <button type="button" onClick={() => onAsNote(text + rest)} className={cn("min-h-[44px] rounded-chip font-medium text-foreground underline underline-offset-4", focusRing)}>
        {t("margin.asNote")}
      </button>
    </div>
  );
}

/** "Continue as a note": the verse as a chip, then the words as they stand. */
export function marginNoteBody({ book, chapter, startVerse, endVerse }: Anchor, label: string, translation: string, text: string): Promise<string> {
  return noteBodyAt({ book, chapter, verse: startVerse, ...(endVerse > startVerse && { endVerse }) }, label, translation, text);
}

/** A note that starts with a place in `translation`'s numbers, as a chip. */
export async function noteBodyAt(place: ScriptureRef, label: string, translation: string, text: string): Promise<string> {
  const { canonicalRef } = await versification.load();
  const ref = canonicalRef(place, translation);
  const chip = ref && scriptureLinkMarkdown(ref, label);
  // Shown as typed: "1. " or "- " at a line's start is no list either
  const words = text.trim().split(/\n+/).map((line) => plainMarkdown(line).replace(/^(\d*)([.)+-])/, "$1\\$2"));
  return [chip ?? plainMarkdown(label), ...words].join("\n\n");
}

/** Phones: a mark's bracket takes a tap in the strip between the screen's
 * edge and the text, 44px high or more; on overlapping ones the smallest is
 * on top. It presses the mark's own button in the text (chapter-text), which
 * is what a screen reader finds. */
export function BracketStrips({ pens, edge }: { pens: { key: string; markId: string; top: number; height: number }[]; edge: number }) {
  return [...pens]
    .sort((a, b) => b.height - a.height)
    .map((p) => {
      const height = Math.max(44, p.height);
      return (
        <div
          key={p.key}
          aria-hidden
          data-mark-strip={p.markId}
          className="pointer-events-auto absolute"
          style={{ right: `calc(100% - ${edge}px)`, width: 44, top: p.top - (height - p.height) / 2, height }}
          onClick={(e) => {
            e.stopPropagation();
            document.querySelector<HTMLElement>(`[data-open-mark="${CSS.escape(p.markId)}"]`)?.click();
          }}
        />
      );
    });
}
