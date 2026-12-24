import type { Scheme } from './versification.js'

/**
 * What a note is about: one book, optionally one chapter. Never a verse (that
 * is a reference). `null` on a note = not chosen, as every note written before
 * About existed: it then stands under every book it cites (note-place).
 *
 * `scheme` says whose chapter numbering `chapter` uses, so Danish Joel 3 or
 * Malachi 3 don't shift; required with `chapter`, absent without it.
 */
export type NoteAbout =
  | { book: string; chapter?: undefined; scheme?: undefined }
  | { book: string; chapter: number; scheme: Scheme }

/** True if the two name the same place (null = not chosen). */
export function sameAbout(a: NoteAbout | null, b: NoteAbout | null): boolean {
  if (!a || !b) return a === b
  return a.book === b.book && a.chapter === b.chapter && a.scheme === b.scheme
}
