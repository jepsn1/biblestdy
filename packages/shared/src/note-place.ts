import type { Note } from './anchor.js'
import { anchorReference } from './anchor.js'
import { bookIndex, chapterCount } from './books.js'
import type { ScriptureRef } from './scripture-href.js'
import { CANONICAL, localRef, numberingOf, refTouchesChapterIn, type Numbering, type NumberingLike, type Scheme } from './versification.js'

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
 * book (a book of one chapter: the same place); elsewhere in this book; about another book but cites this one. */
export type NoteSection = 'chapter' | 'book' | 'rest' | 'mentioned'

/** Its chapter and the book are one place, whatever the note calls it. */
export const oneChapter = (book: string) => chapterCount(book) === 1

/** The books (USFM ids) a note stands under, in Bible order; empty = "No book". */
export function shelvesOf(note: PlacedNote): string[] {
  if (note.about) return [note.about.book]
  const books = new Set([...note.anchors, ...note.refs].map((r) => r.book))
  return [...books].sort((a, b) => bookIndex(a) - bookIndex(b))
}

const cites = (note: PlacedNote, book: string) =>
  note.anchors.some((a) => a.book === book) || note.refs.some((r) => r.book === book)

/** About another book, but cites this one. */
const mentions = (note: PlacedNote, book: string) =>
  note.about !== null && note.about.book !== book && cites(note, book)

/** What a note cites in a book, each with the numbering its numbers use. */
function citedIn(note: PlacedNote, book: string, abbrOf: AbbrOf): { ref: ScriptureRef; from: NumberingLike }[] {
  return [
    ...note.anchors
      .filter((a) => a.book === book)
      .map((a) => ({ ref: { ...anchorReference(a), chapter: a.chapter }, from: abbrOf(a.translationId) })),
    ...note.refs.filter((r) => r.book === book).map((ref) => ({ ref, from: CANONICAL })),
  ]
}

/** A scheme without any translation's quirks: About names a whole chapter,
 * so one verse a translation prints elsewhere mustn't pull it along. */
const plain = (scheme: Scheme): Numbering => ({ scheme, overrides: [] })

/** Whether About's chapter lands in this one. */
function aboutTouches({ about }: PlacedNote, at: ReadingChapter): boolean {
  if (about?.chapter === undefined) return false
  const ref = { book: about.book, chapter: about.chapter }
  return refTouchesChapterIn(ref, plain(numberingOf(at.abbr).scheme), at.book, at.chapter, plain(about.scheme))
}

/** The section of a note beside this chapter; null = it doesn't touch the book. */
export function sectionFor(note: PlacedNote, at: ReadingChapter, abbrOf: AbbrOf): NoteSection | null {
  const { about } = note
  const lands =
    aboutTouches(note, at) ||
    citedIn(note, at.book, abbrOf).some(({ ref, from }) => refTouchesChapterIn(ref, at.abbr, at.book, at.chapter, from))
  if (lands || (about?.book === at.book && oneChapter(at.book))) return 'chapter'
  if (about?.book === at.book) return about.chapter === undefined ? 'book' : 'rest'
  if (!cites(note, at.book)) return null
  return about ? 'mentioned' : 'rest'
}

interface Place {
  chapter: number
  /** 0 = the chapter as a whole. */
  verse: number
}

/** The first place a note has in a book, in `abbr`'s numbering: About's
 * chapter, else the earliest cited; null = the whole book, or none. */
function firstPlace(note: PlacedNote, book: string, abbr: string, abbrOf: AbbrOf): Place | null {
  const { about } = note
  if (about?.book === book) {
    if (about.chapter === undefined) return null
    // A chapter split over two in the other numbering keeps its own number
    // if that is one of them (English Lev 6 is Hebrew 5,20–6,23)
    if (aboutTouches(note, { book, chapter: about.chapter, abbr })) return { chapter: about.chapter, verse: 0 }
    const local = localRef({ book, chapter: about.chapter }, plain(numberingOf(abbr).scheme), plain(about.scheme))
    return { chapter: local?.ref.chapter ?? about.chapter, verse: 0 }
  }
  let first: Place | null = null
  for (const { ref, from } of citedIn(note, book, abbrOf)) {
    const at = localRef(ref, abbr, from)?.ref ?? ref
    const place = { chapter: at.chapter, verse: at.verse ?? 0 }
    if (!first || comparePlaces(place, first) < 0) first = place
  }
  return first
}

const comparePlaces = (a: Place, b: Place) => a.chapter - b.chapter || a.verse - b.verse

/** The chapter a note stands under on its book's page: About's, else the
 * earliest cited, in `abbr`'s numbering; null = the whole book. */
export function homeChapter(note: PlacedNote, book: string, abbr: string, abbrOf: AbbrOf): number | null {
  return oneChapter(book) ? null : (firstPlace(note, book, abbr, abbrOf)?.chapter ?? null)
}

/** `onShelf`: notes on this book's shelf. `mentioned`: notes about another
 * book that cite this one. */
export function bookCounts(notes: readonly PlacedNote[], book: string): { onShelf: number; mentioned: number } {
  return {
    onShelf: notes.filter((n) => shelvesOf(n).includes(book)).length,
    mentioned: notes.filter((n) => mentions(n, book)).length,
  }
}

/** The reader panel's groups. `rest` is ordered by first chapter then verse;
 * the others keep the given order. */
export function groupForChapter<N extends PlacedNote>(
  notes: readonly N[],
  at: ReadingChapter,
  abbrOf: AbbrOf,
): Record<NoteSection, N[]> {
  const groups: Record<NoteSection, N[]> = { chapter: [], book: [], rest: [], mentioned: [] }
  for (const note of notes) {
    const section = sectionFor(note, at, abbrOf)
    if (section) groups[section].push(note)
  }
  const start: Place = { chapter: 0, verse: 0 }
  groups.rest = groups.rest
    .map((note) => ({ note, place: firstPlace(note, at.book, at.abbr, abbrOf) ?? start }))
    .sort((a, b) => comparePlaces(a.place, b.place))
    .map(({ note }) => note)
  return groups
}

/** A book page's groups: the whole book, then one per chapter in order, then
 * notes about another book that cite this one. */
export function groupForBook<N extends PlacedNote>(
  notes: readonly N[],
  book: string,
  abbr: string,
  abbrOf: AbbrOf,
): { book: N[]; chapters: { chapter: number; notes: N[] }[]; mentioned: N[] } {
  const whole: N[] = []
  const mentioned: N[] = []
  const byChapter = new Map<number, N[]>()
  for (const note of notes) {
    if (mentions(note, book)) mentioned.push(note)
    if (!shelvesOf(note).includes(book)) continue
    const chapter = homeChapter(note, book, abbr, abbrOf)
    if (chapter === null) whole.push(note)
    else byChapter.set(chapter, [...(byChapter.get(chapter) ?? []), note])
  }
  const chapters = [...byChapter].sort(([a], [b]) => a - b).map(([chapter, inIt]) => ({ chapter, notes: inIt }))
  return { book: whole, chapters, mentioned }
}
