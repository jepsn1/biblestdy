import type { Note, NoteAnchor, ScriptureRef } from "@biblestdy/shared";
import { FileText } from "lucide-react";
import { Fragment, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { bookLocale } from "~/lib/book-name";
import { cn } from "~/lib/utils";
import "../locales/notes-home";
import type { Localizer } from "../reader/localizer";
import { notePreview, noteTitle } from "./note-list";
import { rowVerses, type RowVerse } from "./note-verses";

/** A verse button on a row: a reference in the text (canonical numbers), or
 * a passage the note is anchored to (its own translation's numbers). */
export type NoteVerse = { ref: ScriptureRef; anchor?: undefined } | { anchor: NoteAnchor; ref?: undefined };

export type NoteRowProps = {
  note: Note;
  /** list: preview, verse buttons and date. panel (beside the reader): title
   * and verses. */
  variant: "list" | "panel";
  /** The note is open. */
  current?: boolean;
  /** Verse numbers in the reading translation; null while it loads. */
  localizer: Localizer | null;
  /** Show only its verses in this book, or this chapter of it (the reading
   * translation's numbering). */
  within?: { book: string; chapter?: number };
  /** Ready-made words naming its book: "fra Hebræerbrevet", or the book in
   * search results. */
  bookLabel?: string;
  /** Abbreviations of other translations it was written in. */
  writtenIn?: string[];
  /** Opens a verse; without it verses are plain text. */
  onVerse?: (verse: NoteVerse) => void;
} & (
  | { to: string; onOpen?: undefined }
  /** The reader opens the note in place. */
  | { onOpen: () => void; to?: undefined }
);

/** Verse buttons on a row; the rest is counted. */
const MOST_VERSES = 3;

/** "12. nov." / "Nov 12": the day a note was last edited. */
function editedOn(iso: string, language: string): string {
  const d = new Date(iso);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString(language, { day: "numeric", month: "short", year: sameYear ? undefined : "numeric" });
}

/**
 * One note in a list; the caller renders the `<li>`. The title's link or
 * button covers the whole row; the verse buttons lie over it beside, never
 * inside it.
 */
export function NoteRow({ note, variant, current, localizer, within, bookLabel, writtenIn, onVerse, to, onOpen }: NoteRowProps) {
  const { t, i18n } = useTranslation();
  const list = variant === "list";
  const title = noteTitle(note, t("note.untitled"));
  const preview = list ? notePreview(note) : "";
  const verses = localizer ? rowVerses(note, localizer, bookLocale(i18n.language), within) : [];
  const more = verses.length - MOST_VERSES;
  const fromPaper = (note.paper?.photos.length ?? 0) > 0;
  const quiet = current ? "text-accent-foreground" : "text-muted-foreground";

  const details: ReactNode[] = [
    list && (
      <time dateTime={note.updatedAt} className="whitespace-nowrap tabular-nums">
        {editedOn(note.updatedAt, i18n.language)}
      </time>
    ),
    bookLabel && <span>{bookLabel}</span>,
    list && fromPaper && (
      <span className="inline-flex items-center gap-1.5">
        <FileText aria-hidden className="size-4 text-passage" />
        {t("notesHome.fromPaper")}
      </span>
    ),
    ...(writtenIn ?? []).map((abbr) => <span key={abbr}>{t("notesHome.writtenIn", { abbr })}</span>),
  ].filter(Boolean);

  const open = cn(
    "rounded-sm text-left font-serif text-reading font-medium outline-none hyphens-auto break-words",
    // The whole row, and the focus ring round it
    "after:absolute after:inset-0 after:rounded-xl after:content-[''] focus-visible:after:ring-2 focus-visible:after:ring-ring",
    "line-clamp-2",
  );

  return (
    <div
      data-note-row={note.id}
      className={cn(
        "relative flex flex-col gap-1 rounded-xl px-3 py-3 transition-colors hover:bg-accent/60 motion-reduce:transition-none",
        list ? "min-h-[88px] md:min-h-[76px]" : "min-h-[56px] justify-center",
        current && "bg-accent",
      )}
    >
      {to !== undefined ? (
        <Link to={to} aria-current={current ? "page" : undefined} className={open}>
          {title}
        </Link>
      ) : (
        <button type="button" onClick={onOpen} aria-current={current || undefined} className={open}>
          {title}
        </button>
      )}
      {preview && <p className={cn("line-clamp-2 font-serif text-phone break-words", quiet)}>{preview}</p>}
      {(list || bookLabel || !!writtenIn?.length) && (
        <p className={cn("flex flex-wrap items-center gap-x-2 text-control", quiet)}>
          {details.map((detail, i) => (
            <Fragment key={i}>
              {i > 0 && <span aria-hidden>·</span>}
              {detail}
            </Fragment>
          ))}
        </p>
      )}
      {verses.length > 0 && (
        <div data-tour={list ? "notes-verses" : undefined} className="mt-1.5 flex min-w-0 flex-wrap items-center gap-2 self-start">
          {verses.slice(0, MOST_VERSES).map((v) => (
            <Verse key={v.label} verse={v} onVerse={onVerse} className={list ? "text-control" : "text-phone"} />
          ))}
          {more > 0 && (
            <span className={cn("text-control tabular-nums", quiet)}>
              <span aria-hidden>+{more}</span>
              <span className="sr-only">{t("notesHome.moreVerses", { count: more })}</span>
            </span>
          )}
        </div>
      )}
    </div>
  );
}

function Verse({ verse, onVerse, className }: { verse: RowVerse; onVerse?: (verse: NoteVerse) => void; className: string }) {
  const { t } = useTranslation();
  if (!onVerse) return <span className={cn("text-passage tabular-nums", className)}>{verse.label}</span>;
  return (
    // 32px to the eye, 48px to the finger
    <button
      type="button"
      onClick={() => onVerse(verse.verse)}
      className={cn(
        "relative z-10 inline-flex min-h-8 max-w-full min-w-12 items-center justify-center rounded-md border border-border bg-background px-2.5 font-medium text-foreground tabular-nums outline-none after:absolute after:-inset-x-0.5 after:-inset-y-2 after:content-[''] hover:border-passage hover:text-passage focus-visible:ring-2 focus-visible:ring-ring",
        className,
      )}
    >
      <span className="sr-only">{t("notesHome.readVerse")} </span>
      {verse.label}
    </button>
  );
}
