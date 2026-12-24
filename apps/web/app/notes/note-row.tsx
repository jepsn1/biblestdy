import type { Note, NoteAnchor, ScriptureRef } from "@biblestdy/shared";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import type { Localizer } from "../reader/localizer";
import { noteTitle } from "./note-list";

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

/** One note in a list; the caller renders the `<li>`. */
export function NoteRow({ note, current, to, onOpen }: NoteRowProps) {
  const { t } = useTranslation();
  const title = noteTitle(note, t("note.untitled"));
  return to !== undefined ? (
    <Link to={to} aria-current={current ? "page" : undefined}>
      {title}
    </Link>
  ) : (
    <button type="button" onClick={onOpen} aria-current={current || undefined}>
      {title}
    </button>
  );
}
