import { refsInMarkdown, type Anchor, type Annotation, type BookLocale, type Note, type ScriptureRef } from "@biblestdy/shared";
import type { AbbrOf, PlacedNote, ReadingChapter } from "@biblestdy/shared/note-place";
import { plainText } from "~/lib/plain-text";
import { referenceLabel } from "~/lib/reference-label";
import type { Localizer } from "../reader/localizer";
import { noteRefLabels } from "./note-list";
import type { Shelves } from "./use-shelves";

/**
 * What the reader has written, notes and margin notes in one list. Each is
 * placed by the same rules (packages/shared/note-place): a margin note stands
 * at its words, in its translation's numbers. Pen marks without text aren't
 * something written.
 */
export type Written = PlacedNote & { id: string; updatedAt: string } & ({ kind: "note"; note: Note } | { kind: "margin"; margin: Annotation });

export const writtenNote = (note: Note): Written => ({
  kind: "note",
  note,
  id: note.id,
  updatedAt: note.updatedAt,
  about: note.about,
  anchors: note.anchors,
  refs: note.refs,
});

export const writtenMargin = (margin: Annotation): Written => ({
  kind: "margin",
  margin,
  id: margin.id,
  updatedAt: margin.updatedAt ?? "",
  about: null,
  anchors: [margin],
  refs: [],
});

/** Everything written, last edited first. */
export function written(notes: readonly Note[], annotations: readonly Annotation[]): Written[] {
  return byRecent([...notes.map(writtenNote), ...annotations.filter((a) => a.text?.trim()).map(writtenMargin)]);
}

export interface Counts {
  notes: number;
  margins: number;
}
export function countWritten(items: readonly Written[]): Counts {
  const notes = items.filter((w) => w.kind === "note").length;
  return { notes, margins: items.length - notes };
}

/** A margin note's place in the reading translation's numbers; its own where
 * there is no counterpart. */
export function marginPlace(a: Anchor, localizer: Localizer | null): ScriptureRef {
  const ref: ScriptureRef = { book: a.book, chapter: a.chapter, verse: a.startVerse, ...(a.endVerse > a.startVerse && { endVerse: a.endVerse }) };
  return localizer?.fromTranslation(ref, a.translationId)?.ref ?? ref;
}

/** In verse order within a chapter, what is on the whole of it first; the
 * same verse: as given. */
export function inVerseOrder<P extends PlacedNote>(items: readonly P[], at: ReadingChapter, place: Pick<Shelves["place"], "spansIn">, abbrOf: AbbrOf): P[] {
  return items
    .map((item) => ({ item, first: place.spansIn(item, at, abbrOf)[0]?.start ?? 0 }))
    .sort((a, b) => a.first - b.first)
    .map(({ item }) => item);
}

/** Last edit first. */
export function byRecent<N extends { updatedAt: string }>(items: readonly N[]): N[] {
  return [...items].sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0));
}

/**
 * Keeps the list still while a note is being edited: `notes` in the order of
 * `frozen` (ids as they stood when the view was entered), notes not in it
 * (new since) first in their given order. Saving a note bumps its last-edit
 * time — without this the row would jump to the top mid-sentence.
 */
export function keepOrder<T extends { id: string }>(notes: T[], frozen: string[]): T[] {
  const at = new Map(frozen.map((id, i) => [id, i]));
  const fresh = notes.filter((n) => !at.has(n.id));
  const known = notes.filter((n) => at.has(n.id)).sort((a, b) => at.get(a.id)! - at.get(b.id)!);
  return [...fresh, ...known];
}

/** Lowercase, accents and Danish letters folded, so "Nåde" finds "nade". */
function fold(s: string): string {
  return s
    .toLowerCase()
    .replace(/æ/g, "ae")
    .replace(/ø/g, "o")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}

type SearchIn = { bookName: (id: string) => string; locale: BookLocale; localizer: Localizer | null };

/** What a note is found by. Reading its references out of its text is the
 * slow part of a search, and only the typed words change between letters: a
 * note object is read once per language and numbering. */
const folded = new WeakMap<object, { locale: BookLocale; localizer: Localizer | null; text: string }>();
function searchText(item: Written, within: SearchIn): string {
  const { locale, localizer } = within;
  const key = item.kind === "note" ? item.note : item.margin;
  const known = folded.get(key);
  if (known?.locale === locale && known.localizer === localizer) return known.text;
  const text = fold((item.kind === "note" ? noteWords(item.note, within) : marginWords(item.margin, within)).join(" \n "));
  folded.set(key, { locale, localizer, text });
  return text;
}

function noteWords(n: Note, { bookName, locale, localizer }: SearchIn): string[] {
  return [
    n.title,
    plainText(n.body),
    ...noteRefLabels(n, bookName, locale),
    ...noteRefLabels(n, bookName, locale, localizer),
    ...n.anchors.map((a) => `${a.book} ${a.chapter}:${a.startVerse}`),
    ...refsInMarkdown(n.body).map((r) => `${r.book} ${r.chapter}:${r.verse ?? ""}`),
    ...(n.about ? [referenceLabel({ book: n.about.book, chapter: n.about.chapter }, bookName, locale), bookName(n.about.book)] : []),
    ...(n.tags ?? []).map((t) => t.name),
  ];
}

/** A margin note is found by its text, the words it stands at, its verse. */
function marginWords(a: Annotation, { bookName, locale, localizer }: SearchIn): string[] {
  const own = marginPlace(a, null);
  return [
    a.text ?? "",
    a.quote ?? "",
    referenceLabel(own, bookName, locale),
    referenceLabel(marginPlace(a, localizer), bookName, locale),
    `${a.book} ${a.chapter}:${a.startVerse}`,
  ];
}

/**
 * What is written, in its order, whose title, text, topics, book or references
 * contain every typed word. A reference is found by the stored numbers and by
 * the reading translation's ("Mal 4" and "Mal 3,19" are one place).
 */
export function searchWritten(items: readonly Written[], query: string, within: SearchIn): Written[] {
  const terms = fold(query).split(/\s+/).filter(Boolean);
  if (terms.length === 0) return [...items];
  return items.filter((item) => {
    const hay = searchText(item, within);
    // A number is that number: "1 mosebog" isn't "3 Mosebog 14"
    return terms.every((t) => (/^\d+$/.test(t) ? new RegExp(`(^|\\D)${t}(\\D|$)`).test(hay) : hay.includes(t)));
  });
}
