import { BOOKS, suggestBooks, type Annotation, type BookLocale, type Highlight, type Reference } from "@biblestdy/shared";
import type { VerseSpan } from "@biblestdy/shared/note-place";
import { bookQuery, findPassages, reversedBook, typoBooks } from "../palette/passage-query";
import type { PassageView } from "./list-view";
import type { Shelves } from "./use-shelves";
import { inVerseOrder, type Written } from "./written";

/**
 * The passage page's pure parts: what is written and marked on a chapter or on
 * verses in it, and what a typed place or book name means.
 */

/** Marked without a word written: a highlight, or a pen mark alone. */
export type Mark = { id: string } & ({ kind: "highlight"; highlight: Highlight } | { kind: "pen"; pen: Annotation });

export function marksOf(highlights: readonly Highlight[], annotations: readonly Annotation[]): Mark[] {
  return [
    ...highlights.map((highlight): Mark => ({ kind: "highlight", id: highlight.id, highlight })),
    ...annotations.filter((a) => !a.text?.trim()).map((pen): Mark => ({ kind: "pen", id: pen.id, pen })),
  ];
}
export const markAnchor = (m: Mark) => (m.kind === "highlight" ? m.highlight : m.pen);

export interface PassageGroups<T extends Written = Written> {
  /** On the verses asked for; empty for a chapter. */
  on: T[];
  /** On the chapter as a whole. A chapter's page only. */
  whole: T[];
  /** Everything else in the chapter, the whole of it first. */
  rest: T[];
}

type Placing = { place: Pick<Shelves["place"], "spansIn">; localizer: Pick<Shelves["localizer"], "abbr">; abbrOf: Shelves["abbrOf"] };

const inside = (span: VerseSpan, { verse, endVerse }: PassageView) => verse !== undefined && span.start > 0 && span.start <= (endVerse ?? verse) && span.end >= verse;

/** Each once: on the verses if any part of it is, else in the rest. The same
 * verse: as given (last edited first). */
export function passageGroups<T extends Written>(items: readonly T[], view: PassageView, { place, localizer, abbrOf }: Placing): PassageGroups<T> {
  const at = { book: view.book, chapter: view.chapter, abbr: localizer.abbr };
  const groups: PassageGroups<T> = { on: [], whole: [], rest: [] };
  for (const item of inVerseOrder(items, at, place, abbrOf)) {
    const spans = place.spansIn(item, at, abbrOf);
    if (!spans.length) continue;
    if (spans.some((s) => inside(s, view))) groups.on.push(item);
    else if (view.verse === undefined && spans[0].start === 0) groups.whole.push(item);
    else groups.rest.push(item);
  }
  return groups;
}

/** The chapter's marks in verse order, those on the verses asked for first. */
export function passageMarks(marks: readonly Mark[], view: PassageView, { place, localizer, abbrOf }: Placing): Mark[] {
  const at = { book: view.book, chapter: view.chapter, abbr: localizer.abbr };
  return marks
    .flatMap((mark) => {
      const span = place.spansIn({ about: null, anchors: [markAnchor(mark)], refs: [] }, at, abbrOf)[0];
      return span ? [{ mark, span, on: inside(span, view) }] : [];
    })
    .sort((a, b) => Number(b.on) - Number(a.on) || a.span.start - b.span.start)
    .map(({ mark }) => mark);
}

/** A place or a book the typed words name. `sure`: Enter goes there, whatever
 * else was found. */
export type Found = { sure: boolean } & ({ kind: "passage"; ref: Reference } | { kind: "book"; book: string });

/** At most this many when what is typed isn't clear. */
const MOST_FOUND = 3;
/** A book's name begun, from this many letters: "he" is a word first. */
const BEGUN = 3;

const NAMED = /^\s*(\d?\.?\s*\p{L}[\p{L}\s.']*)$/u;

export function findPlaces(query: string, locale: BookLocale): Found[] {
  const name = NAMED.exec(query)?.[1].trim();
  if (!name) return findPassages(query, locale, MOST_FOUND).map(({ ref, kind }) => ({ kind: "passage", ref, sure: kind !== "fuzzy" }));
  const typed = bookQuery(name);
  // A whole name or its short form, not the beginning of one
  const books = suggestBooks(typed, locale, BOOKS.length).map((s) => s.id);
  const whole = books.length > 0 && findPassages(`${typed} 1`, locale, 1)[0]?.kind === "exact";
  const shown = whole ? books.slice(0, 1) : name.length >= BEGUN ? (books.length ? books : typoBooks(name, locale)).slice(0, MOST_FOUND) : [];
  const found = shown.map((book): Found => ({ kind: "book", book, sure: whole }));
  // "3 john" is a book, and maybe John 3
  const flipped = reversedBook(name, locale);
  return flipped ? [...found, { kind: "passage", ref: flipped.ref, sure: true }] : found;
}
