import type { Note, NoteAnchor, ScriptureRef } from "@biblestdy/shared";
import { FileText } from "lucide-react";
import { Fragment, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { Chip } from "~/components/chip";
import { bookLocale } from "~/lib/book-name";
import { cn } from "~/lib/utils";
import "../locales/notes-home";
import type { Localizer } from "../reader/localizer";
import { notePreview, noteTitle } from "./note-title";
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

/** "12. nov." / "Nov 12": the day it was last edited. */
export function RowDate({ iso }: { iso: string }) {
  const { i18n } = useTranslation();
  const d = new Date(iso);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return (
    <time dateTime={iso} className="whitespace-nowrap tabular-nums">
      {d.toLocaleDateString(i18n.language, { day: "numeric", month: "short", year: sameYear ? undefined : "numeric" })}
    </time>
  );
}

/** A row of the list, or of the panel beside the reader: with room for it the
 * date stands at the end of the first line. */
export const rowLook = (list: boolean, current?: boolean) =>
  cn(
    "group/row relative flex flex-col gap-1 rounded-control",
    list
      ? "min-h-[76px] p-[12px] @min-[40rem]/note:grid @min-[40rem]/note:grid-cols-[minmax(0,1fr)_auto] @min-[40rem]/note:content-start @min-[40rem]/note:gap-x-6"
      : "min-h-[56px] justify-center p-[12px]",
    current ? "answers bg-wash-current" : "row-answers",
  );

/** What opens the row, its first line: the whole row, and the focus ring round
 * it. */
export const rowOpens =
  "min-w-0 rounded-sm text-left font-serif text-reading outline-none break-words after:absolute after:inset-0 after:rounded-control after:content-[''] focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset";

/** Full ink where the wash under it is strong. */
const quietInk = (current?: boolean) => cn("answers", current ? "text-foreground" : "text-muted-foreground group-has-[>:is(a,button):active]/row:text-foreground");

/** "Nov 12 · Romans · From paper". */
export function RowDetails({ list, current, details }: { list: boolean; current?: boolean; details: ReactNode[] }) {
  return (
    <p
      className={cn(
        "flex flex-wrap items-center gap-x-2 text-control",
        list && "mt-1 @min-[40rem]/note:col-start-2 @min-[40rem]/note:row-start-1 @min-[40rem]/note:mt-1 @min-[40rem]/note:max-w-[24rem] @min-[40rem]/note:flex-row-reverse @min-[40rem]/note:self-start",
        quietInk(current),
      )}
    >
      {details.filter(Boolean).map((detail, i) => (
        <Fragment key={i}>
          {i > 0 && <span aria-hidden>·</span>}
          {detail}
        </Fragment>
      ))}
    </p>
  );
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
  const quiet = quietInk(current);

  const details: ReactNode[] = [
    list && <RowDate iso={note.updatedAt} />,
    bookLabel && <span>{bookLabel}</span>,
    list && fromPaper && (
      <span className="inline-flex items-center gap-1.5">
        <FileText aria-hidden className="size-4" />
        {t("notesHome.fromPaper")}
      </span>
    ),
    ...(writtenIn ?? []).map((abbr) => <span key={abbr}>{t("notesHome.writtenIn", { abbr })}</span>),
  ];

  const open = cn(rowOpens, "line-clamp-2 font-semibold");

  return (
    <div
      data-note-row={note.id}
      className={rowLook(list, current)}
    >
      {to !== undefined ? (
        <Link to={to} data-no-press="" aria-current={current ? "page" : undefined} className={open}>
          {title}
        </Link>
      ) : (
        <button type="button" onClick={onOpen} data-no-press="" aria-current={current || undefined} className={open}>
          {title}
        </button>
      )}
      {preview && <p className={cn("line-clamp-2 max-w-[40rem] font-serif text-phone break-words @min-[40rem]/note:col-span-2", quiet)}>{preview}</p>}
      {(list || bookLabel || !!writtenIn?.length) && (
        <RowDetails list={list} current={current} details={details} />
      )}
      {verses.length > 0 && (
        <div data-tour={list ? "notes-verses" : undefined} className="mt-1.5 flex max-w-full min-w-0 flex-wrap items-center gap-2 self-start @min-[40rem]/note:col-span-2 pointer-coarse:gap-y-4">
          {verses.slice(0, MOST_VERSES).map((v) => (
            <Verse key={v.label} verse={v} onVerse={onVerse} />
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

function Verse({ verse, onVerse }: { verse: RowVerse; onVerse?: (verse: NoteVerse) => void }) {
  const { t } = useTranslation();
  if (!onVerse) return <span className="rounded-chip bg-wash-fill px-2 py-0.5 text-control tabular-nums">{verse.label}</span>;
  return (
    <Chip kind="verse" onClick={() => onVerse(verse.verse)} className="z-10">
      <span className="sr-only">{t("notesHome.readVerse")} </span>
      {/* Wider than the row (large text): the verse goes under the book */}
      <span className="min-w-0">{verse.label.replace(/\u00a0(?=\d[^\u00a0]*$)/, " ")}</span>
    </Chip>
  );
}
