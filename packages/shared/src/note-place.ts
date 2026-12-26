import type { Note } from './anchor.js'
import { anchorReference } from './anchor.js'
import { bookIndex, chapterCount } from './books.js'
import { refEndChapter, refTouchesChapter, type ScriptureRef } from './scripture-href.js'
import { CANONICAL, localRef, numberingOf, refTouchesChapterIn, type Numbering, type NumberingLike, type Scheme } from './versification.js'

/**
 * Where a note stands: under every book it cites, and the one it was put
 * under. Pure. Runtime import from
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

/** First match wins, each note once: lands in this chapter (a book of one
 * chapter: all of it); elsewhere in this book; only put under it. */
export type NoteSection = 'chapter' | 'book' | 'rest'

/** Its chapter and the book are one place, whatever the note calls it. */
export const oneChapter = (book: string) => chapterCount(book) === 1

/** The books (USFM ids) a note stands under, in Bible order; empty = "No book". */
export function shelvesOf(note: PlacedNote): string[] {
  const books = new Set([...note.anchors, ...note.refs].map((r) => r.book))
  if (note.about) books.add(note.about.book)
  return [...books].sort((a, b) => bookIndex(a) - bookIndex(b))
}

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

/** The verses something has in a chapter; 0 to 0 = the chapter as a whole. */
export interface VerseSpan {
  start: number
  /** Infinity: to the chapter's end. */
  end: number
}

const WHOLE: VerseSpan = { start: 0, end: 0 }

/** Where a note stands in a chapter, in the reading translation's numbers,
 * first verse first; empty = nowhere in it. */
export function spansIn(note: PlacedNote, at: ReadingChapter, abbrOf: AbbrOf): VerseSpan[] {
  const spans: VerseSpan[] = aboutTouches(note, at) ? [WHOLE] : []
  for (const { ref, from } of citedIn(note, at.book, abbrOf)) {
    const here = localRef(ref, at.abbr, from)?.ref ?? ref
    if (!refTouchesChapter(here, at.book, at.chapter)) continue
    spans.push(
      here.verse === undefined
        ? WHOLE
        : {
            start: here.chapter < at.chapter ? 1 : here.verse,
            end: refEndChapter(here) > at.chapter ? Infinity : (here.endVerse ?? here.verse),
          },
    )
  }
  // A book of one chapter: put under the book is on its chapter
  if (!spans.length && oneChapter(at.book) && note.about?.book === at.book) return [WHOLE]
  return spans.sort((a, b) => a.start - b.start || a.end - b.end)
}

/** The section of a note beside this chapter; null = it doesn't touch the book. */
export function sectionFor(note: PlacedNote, at: ReadingChapter, abbrOf: AbbrOf): NoteSection | null {
  const cited = citedIn(note, at.book, abbrOf)
  const under = note.about?.book === at.book
  if (!under && cited.length === 0) return null
  const lands =
    aboutTouches(note, at) || cited.some(({ ref, from }) => refTouchesChapterIn(ref, at.abbr, at.book, at.chapter, from))
  if (lands || oneChapter(at.book)) return 'chapter'
  return cited.length > 0 || note.about?.chapter !== undefined ? 'rest' : 'book'
}

interface Place {
  chapter: number
  /** 0 = the chapter as a whole. */
  verse: number
}

/** The first place a note has in a book, in `abbr`'s numbering: the chapter
 * stored with it, else the earliest cited; null = none, only put under it. */
function firstPlace(note: PlacedNote, book: string, abbr: string, abbrOf: AbbrOf): Place | null {
  const { about } = note
  if (about?.book === book && about.chapter !== undefined) {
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

/** The chapter a note stands under on a book's page: the one stored with it,
 * else the earliest cited, in `abbr`'s numbering; null = the book itself. */
export function homeChapter(note: PlacedNote, book: string, abbr: string, abbrOf: AbbrOf): number | null {
  return oneChapter(book) ? null : (firstPlace(note, book, abbr, abbrOf)?.chapter ?? null)
}

/** How many notes stand under a book. */
export const countUnder = (notes: readonly PlacedNote[], book: string): number =>
  notes.filter((n) => shelvesOf(n).includes(book)).length

/** The reader panel's groups. `rest` is ordered by first chapter then verse;
 * the others keep the given order. */
export function groupForChapter<N extends PlacedNote>(
  notes: readonly N[],
  at: ReadingChapter,
  abbrOf: AbbrOf,
): Record<NoteSection, N[]> {
  const groups: Record<NoteSection, N[]> = { chapter: [], book: [], rest: [] }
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

/** A book page's groups: notes only put under the book, then one per chapter
 * in order. */
export function groupForBook<N extends PlacedNote>(
  notes: readonly N[],
  book: string,
  abbr: string,
  abbrOf: AbbrOf,
): { book: N[]; chapters: { chapter: number; notes: N[] }[] } {
  const whole: N[] = []
  const byChapter = new Map<number, N[]>()
  for (const note of notes) {
    if (!shelvesOf(note).includes(book)) continue
    const chapter = homeChapter(note, book, abbr, abbrOf)
    if (chapter === null) whole.push(note)
    else byChapter.set(chapter, [...(byChapter.get(chapter) ?? []), note])
  }
  const chapters = [...byChapter].sort(([a], [b]) => a - b).map(([chapter, inIt]) => ({ chapter, notes: inIt }))
  return { book: whole, chapters }
}
