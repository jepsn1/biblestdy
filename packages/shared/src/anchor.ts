import type { NoteAbout } from './note-about.js'
import type { NotePaperSummary } from './paper.js'
import type { Reference } from './reference.js'
import type { MarkLink, ScriptureRef } from './scripture-href.js'

/**
 * How an annotation attaches to Scripture: a word-span within ONE translation.
 *
 * Offsets are verse-relative WORD indices (0-based, inclusive), not rendered-DOM
 * offsets — verse text is fixed per translation, so these survive re-rendering,
 * reflow, and pagination. Editorial section headings are not verse text and are
 * never anchorable.
 */
export interface Anchor {
  translationId: string
  book: string
  chapter: number
  startVerse: number
  startWord: number
  endVerse: number
  endWord: number
}

/** A single word position within a chapter. */
export interface WordPos {
  verse: number
  word: number
}

/** Split a verse into words the same way everywhere. */
export function words(text: string): string[] {
  const trimmed = text.trim()
  return trimmed === '' ? [] : trimmed.split(/\s+/)
}

/** Order two positions: earlier verse first, then earlier word. */
function beforeOrEqual(a: WordPos, b: WordPos): boolean {
  return a.verse < b.verse || (a.verse === b.verse && a.word <= b.word)
}

/**
 * Build a normalized anchor from two selected word positions (in any order).
 */
export function buildAnchor(
  meta: { translationId: string; book: string; chapter: number },
  a: WordPos,
  b: WordPos,
): Anchor {
  const [start, end] = beforeOrEqual(a, b) ? [a, b] : [b, a]
  return {
    ...meta,
    startVerse: start.verse,
    startWord: start.word,
    endVerse: end.verse,
    endWord: end.word,
  }
}

/**
 * For a given verse (with its word count), the inclusive [start, end] word
 * indices this anchor covers — or null if the verse is outside the anchor.
 * Callers use this to wrap the covered words when rendering.
 */
export function wordRangeInVerse(
  anchor: Anchor,
  verse: number,
  wordCount: number,
): { start: number; end: number } | null {
  if (verse < anchor.startVerse || verse > anchor.endVerse) return null
  const start = verse === anchor.startVerse ? anchor.startWord : 0
  const end = verse === anchor.endVerse ? anchor.endWord : wordCount - 1
  if (wordCount === 0 || start > end) return null
  return { start, end }
}

/** Allowed highlight colors (stored by name, not hex — portable + themeable). */
export const HIGHLIGHT_COLORS = ['gold', 'amber', 'green', 'blue', 'rose', 'purple'] as const
export type HighlightColor = (typeof HIGHLIGHT_COLORS)[number]
export const DEFAULT_HIGHLIGHT_COLOR: HighlightColor = 'gold'

export function isHighlightColor(value: unknown): value is HighlightColor {
  return typeof value === 'string' && (HIGHLIGHT_COLORS as readonly string[]).includes(value)
}

/** A persisted highlight: an anchor + color + id (wire type shared with the API). */
export interface Highlight extends Anchor {
  id: string
  color: HighlightColor
  /** The marked words as plain text (no verse numbers); null until backfilled. */
  quote?: string | null
}

/** Create payload: an anchor plus a chosen color (and the marked words). */
export interface NewHighlight extends Anchor {
  color: HighlightColor
  quote?: string | null
}

/** A short inline annotation: handwritten scribble anchored to a span. */
export interface Annotation extends Anchor {
  id: string
  /** Margin text; null = a plain pen mark (no text). */
  text: string | null
  /** The marked words as plain text (no verse numbers); null until backfilled. */
  quote?: string | null
  /** Where the user dragged the annotation box, as an offset from the anchored words'
   * center (px). Null/absent = automatic placement. Anchor-relative so the
   * box travels with its verse across reflow/pagination. */
  offsetX?: number | null
  offsetY?: number | null
  /** User-resized box width (px); null/absent = default. */
  width?: number | null
  /** Pen style; null/absent = auto (one line circled, several bracketed). */
  mark?: AnnotationMark | null
  /** ISO time of the last edit; absent from an older API. */
  updatedAt?: string
}

/** Pen styles: box following the words, underline, circle, side bracket. */
export type AnnotationMark = 'contour' | 'underline' | 'circle' | 'bracket'

/** Create payload for an annotation. */
export interface NewAnnotation extends Anchor {
  /** The row's id (uuid), made by the app: sent again after a lost answer,
   * the same one never saves twice. Absent: the server makes it. */
  id?: string
  /** Absent/null = a plain pen mark. */
  text?: string | null
  mark?: AnnotationMark | null
  quote?: string | null
}

/** One of a note's anchors: an addressable span with its own id (issue #8). */
export interface NoteAnchor extends Anchor {
  id: string
}

/** Where a note reference came from: `inline` = a `bible:` link in the
 * body (the server rebuilds these on every body save). Word-precise reader
 * selections stay NoteAnchors. */
export type NoteRefOrigin = 'inline'

/** A translation-agnostic reference of a note (`note_ref` row, #158):
 * canonical versification, resolve per translation with resolveInChapter. */
export interface NoteRef extends ScriptureRef {
  id: string
  origin: NoteRefOrigin
  /** Order among the note's inline refs (first mention = 0); null = none. */
  position: number | null
  /** The mark it was tagged with (#216), as the server last saw it. */
  mark?: NoteRefMark
}

/** A ref's mark, server side: the translation the mark lives in, or null
 * when it is gone (erased, or not the note owner's). */
export interface NoteRefMark extends MarkLink {
  translationId: string | null
}

/** A note: standalone markdown document referencing zero or more spans —
 * a draft can exist before any passage is linked (notes plan, Phase 1). */
export interface Note {
  id: string
  title: string
  body: string
  anchors: NoteAnchor[]
  /** Translation-agnostic references (#158), derived by the server from the
   * body's `[…](bible:…)` links on every save, in text order. */
  refs: NoteRef[]
  /** The book the note was put under (note-about); null = none. */
  about: NoteAbout | null
  /** Last edit (ISO time): the Notes page sorts by it. */
  updatedAt: string
  /** The note's topics — only on the all-notes list (GET /api/notes). */
  tags?: { id: string; name: string }[]
  /** Its photos and open checks. Absent = this response doesn't say (keep
   * what is known); a note without any says `{ photos: [], openChecks: 0 }`. */
  paper?: NotePaperSummary
}

/** Create payload for a note: optional content, plus its first anchor when
 * made from a selection (all seven anchor fields, or none). */
export interface NewNote extends Partial<Anchor> {
  title?: string
  body?: string
  /** Absent or null = not chosen. */
  about?: NoteAbout | null
}

/** The 409 body of a note save written on top of an older version: the note
 * as it is now. Nothing was saved. */
export interface NoteConflict {
  reason: 'changed'
  note: Note
}

/** The verse range an anchor covers, as a displayable Reference. */
export function anchorReference(a: Anchor): Reference {
  const ref: Reference = { book: a.book, chapter: a.chapter, verse: a.startVerse }
  if (a.endVerse !== a.startVerse) ref.endVerse = a.endVerse
  return ref
}

/** True if the two anchors address the exact same span. */
export function sameAnchor(a: Anchor, b: Anchor): boolean {
  return (
    a.translationId === b.translationId &&
    a.book === b.book &&
    a.chapter === b.chapter &&
    a.startVerse === b.startVerse &&
    a.startWord === b.startWord &&
    a.endVerse === b.endVerse &&
    a.endWord === b.endWord
  )
}

/** The anchor in a create payload: all seven fields → the anchor, none →
 * null, some → 'partial' (a client bug, refused). */
export function payloadAnchor(p: Partial<Anchor>): Anchor | null | 'partial' {
  const { translationId, book, chapter, startVerse, startWord, endVerse, endWord } = p
  const fields = [translationId, book, chapter, startVerse, startWord, endVerse, endWord]
  const given = fields.filter((f) => f !== undefined && f !== null).length
  if (given === 0) return null
  if (given < fields.length) return 'partial'
  return { translationId, book, chapter, startVerse, startWord, endVerse, endWord } as Anchor
}
