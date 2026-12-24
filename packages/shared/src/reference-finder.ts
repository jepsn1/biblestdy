import type { BookLocale } from './book-names.js'
import type { Reference } from './reference.js'
import type { ScriptureRef } from './scripture-href.js'
import type { NumberingLike } from './versification.js'

/**
 * Finds the Bible references written in a text ("3 Mos 14,3.5", "jf. v. 5")
 * without linking them. Runtime import from
 * '@biblestdy/shared/reference-finder' only: it needs the versification data.
 */
export interface FoundReference {
  /** Character offsets in the markdown. */
  start: number
  end: number
  /** Exactly as written: markdown.slice(start, end). */
  written: string
  /** In the page's own numbering; convert with canonicalRef before linking. */
  ref: ScriptureRef
  /** Names its book itself, or takes book/chapter from what came before. */
  source: 'explicit' | 'context'
  /** The chapter and verses exist in that numbering. */
  inBounds: boolean
}

export interface FindOptions {
  locale: BookLocale
  numbering: NumberingLike
  /** Where the text starts: the page's heading, or the page before. */
  context: Reference | null
}

/** Every reference in text order, and the context to carry to the next page. */
export function findReferences(
  _markdown: string,
  options: FindOptions,
): { matches: FoundReference[]; context: Reference | null } {
  return { matches: [], context: options.context }
}

/** A reader's own answer ("LEV 14:5", "LEV 14:3-5"), in the page's numbering;
 * null if it is no reference. */
export function parseReading(
  _reading: string,
  _numbering: NumberingLike,
): Pick<FoundReference, 'ref' | 'inBounds'> | null {
  return null
}
