import { chapterCount } from './books.js'
import type { Scheme } from './versification.js'

/**
 * The book a note was put under, besides those it cites (note-place). `null` =
 * none. A chapter is only ever stored from a photographed page's own heading,
 * or from before December 2026; nobody is asked for one.
 *
 * `scheme` says whose chapter numbering `chapter` uses, so Danish Joel 3 or
 * Malachi 3 don't shift; required with `chapter`, absent without it.
 */
export type NoteAbout =
  | { book: string; chapter?: undefined; scheme?: undefined }
  | { book: string; chapter: number; scheme: Scheme }

/** About a chapter; of a book with one chapter that is the book: nobody says
 * "Judasbrevet, kapitel 1". */
export function aboutChapterOf(book: string, chapter: number, scheme: Scheme): NoteAbout {
  return chapterCount(book, scheme) === 1 ? { book } : { book, chapter, scheme }
}

/** True if the two name the same place (null = not chosen). */
export function sameAbout(a: NoteAbout | null, b: NoteAbout | null): boolean {
  if (!a || !b) return a === b
  return a.book === b.book && a.chapter === b.chapter && a.scheme === b.scheme
}
