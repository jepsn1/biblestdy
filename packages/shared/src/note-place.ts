import type { Note } from './anchor.js'

/**
 * Where a note stands: under the book it is about, or, when none is chosen,
 * under every book it cites. Pure. Runtime import from
 * '@biblestdy/shared/note-place' only: it needs the versification data.
 */
export type PlacedNote = Pick<Note, 'about' | 'anchors' | 'refs'>

/** Translation id → abbreviation, for its numbering. */
export type AbbrOf = (translationId: string) => string

/** The chapter being read, in the reading translation's numbering. */
export interface ReadingChapter {
  book: string
  chapter: number
  /** The reading translation's abbreviation. */
  abbr: string
}

/** First match wins, each note once: lands in this chapter; about the whole
 * book; elsewhere in this book; about another book but cites this one. */
export type NoteSection = 'chapter' | 'book' | 'rest' | 'mentioned'

/** The books (USFM ids) a note stands under, in Bible order; empty = "No book". */
export function shelvesOf(_note: PlacedNote): string[] {
  return []
}

/** The section of a note beside this chapter; null = it doesn't touch the book. */
export function sectionFor(_note: PlacedNote, _at: ReadingChapter, _abbrOf: AbbrOf): NoteSection | null {
  return null
}

/** The chapter a note stands under on its book's page: About's, else the
 * earliest cited, in `abbr`'s numbering; null = the whole book. */
export function homeChapter(_note: PlacedNote, _book: string, _abbr: string, _abbrOf: AbbrOf): number | null {
  return null
}

/** `onShelf`: notes on this book's shelf. `mentioned`: notes about another
 * book that cite this one. */
export function bookCounts(_notes: readonly PlacedNote[], _book: string): { onShelf: number; mentioned: number } {
  return { onShelf: 0, mentioned: 0 }
}

/** The reader panel's groups. `rest` is ordered by first chapter then verse;
 * the others keep the given order. */
export function groupForChapter<N extends PlacedNote>(
  _notes: readonly N[],
  _at: ReadingChapter,
  _abbrOf: AbbrOf,
): Record<NoteSection, N[]> {
  return { chapter: [], book: [], rest: [], mentioned: [] }
}

/** A book page's groups: the whole book, then one per chapter in order, then
 * notes about another book that cite this one. */
export function groupForBook<N extends PlacedNote>(
  _notes: readonly N[],
  _book: string,
  _abbr: string,
  _abbrOf: AbbrOf,
): { book: N[]; chapters: { chapter: number; notes: N[] }[]; mentioned: N[] } {
  return { book: [], chapters: [], mentioned: [] }
}
