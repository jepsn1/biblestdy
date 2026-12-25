import { formatScriptureHref, refEndChapter, type BookLocale, type Note, type ScriptureRef } from "@biblestdy/shared";
import { chipLabel } from "~/lib/reference-label";
import type { Localizer } from "../reader/localizer";
import { localPlace, overviewRows } from "./note-list";
import type { NoteVerse } from "./note-row";
import { readHref } from "./verse-resolver";

/** A verse button: what it opens, and its words ("3 Mos 14,5"). */
export interface RowVerse {
  verse: NoteVerse;
  label: string;
}

/** The verses a note's row offers, in the reading translation's numbers, each
 * once; `within` keeps those in one book, or one chapter of it. */
export function rowVerses(
  note: Pick<Note, "body" | "anchors">,
  localizer: Localizer,
  locale: BookLocale,
  within?: { book: string; chapter?: number },
): RowVerse[] {
  const seen = new Set<string>();
  const out: RowVerse[] = [];
  for (const row of overviewRows(note.body, note.anchors)) {
    const at = localPlace(row, localizer);
    if (within && !touches(at, within)) continue;
    const label = chipLabel(at, locale);
    if (seen.has(label)) continue;
    seen.add(label);
    out.push({ label, verse: row.kind === "text" ? { ref: row.ref } : { anchor: row.anchor } });
  }
  return out;
}

function touches(at: ScriptureRef, { book, chapter }: { book: string; chapter?: number }): boolean {
  return at.book === book && (chapter === undefined || (at.chapter <= chapter && refEndChapter(at) >= chapter));
}

/** Where a verse button reads: the reader, the note beside the text and the
 * words spotlit. `?v` lands on the verse's page at once, also where the mark
 * can't be drawn (a selection made in another translation). */
export function verseHref(noteId: string, verse: NoteVerse, localizer: Localizer | null): string {
  if (verse.ref) return readHref(localizer?.local(verse.ref)?.ref ?? verse.ref, noteId, formatScriptureHref(verse.ref) ?? undefined);
  const a = verse.anchor;
  return `/read/${a.book}/${a.chapter}?v=${a.startVerse}&note=${noteId}&mark=${encodeURIComponent(`note:${noteId}:${a.id}`)}`;
}
