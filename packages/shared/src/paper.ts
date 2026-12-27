import type { BookLocale } from './book-names.js'
import type { NoteAbout } from './note-about.js'

/**
 * Paper notes: wire types shared by the API and the web app. A *paper page*
 * is one photo; a *reading* is 1..PAPER_MAX_PAGES pages that become (part of)
 * one note; a *check* is a question about the result, kept beside the note,
 * never in its text.
 */

/** Pages in one reading. */
export const PAPER_MAX_PAGES = 6
/** What the client prepares and the server accepts: JPEG, at most this big. */
export const PAPER_MAX_BYTES = 4 * 1024 * 1024
/** Longest edge in px. */
export const PAPER_MAX_EDGE = 2576
/** The small copy sent with it, for a note's row: longest edge in px, and
 * bytes. */
export const PAPER_THUMB_EDGE = 192
export const PAPER_THUMB_MAX_BYTES = 40 * 1024
/** ceil(w/28) * ceil(h/28) at most. */
export const PAPER_MAX_TILES = 4784
export const PAPER_TILE = 28

/** Whether a photo of this size is within both size limits. */
export function paperSizeFits(width: number, height: number): boolean {
  return (
    width > 0 &&
    height > 0 &&
    Math.max(width, height) <= PAPER_MAX_EDGE &&
    Math.ceil(width / PAPER_TILE) * Math.ceil(height / PAPER_TILE) <= PAPER_MAX_TILES
  )
}

/** GET /api/paper/status. */
export interface PaperStatus {
  /** Pages can be read here: a reader is configured. */
  available: boolean
  /** The reader is the fake one: "Sample text". */
  sample: boolean
  /** The consent wording asked for now. */
  consentVersion: number
  /** The user accepted that wording. */
  consented: boolean
  /** Pages the user may still read today. */
  pagesLeft: number
  /** The server can send notifications to phones. Absent: an older API. */
  notifies?: boolean
}

/** Why a page could not be read (`PaperPage.errorCode`). */
export type PaperErrorCode =
  | 'unreadable'
  | 'blank'
  | 'too_long'
  /** The reader would not answer; the photo is not kept. */
  | 'refused'
  /** The photo doesn't show notes; it is not kept. */
  | 'not_notes'
  /** The service failed or timed out: try again. */
  | 'service'
  /** The reader is misconfigured or off. */
  | 'unavailable'
  /** The process reading it went away. */
  | 'interrupted'
  /** The day's or month's spending limit was reached before its turn. */
  | 'budget'

/** Why the API refused a paper request: `reason` in the error body. */
export type PaperRefusalReason =
  | 'consent_required' // 403
  | 'too_big' // 413
  | 'not_jpeg' // 415
  | 'busy' // 409
  | 'photos_full' // 409: the user has the most photos allowed, and can remove some
  | 'user' // 429: the user's pages for today are used
  | 'unavailable' // 503
  | 'budget' // 503
  | 'storage' // 503

/** The body of every refusal. */
export interface PaperRefusal {
  reason: PaperRefusalReason
  /** With 'user'; also sent as Retry-After. */
  retryAfterSeconds?: number
}

export type PaperTarget = 'new' | 'insert'

/**
 * collecting → reading → ready (insert) or done (new note saved).
 * `attention`: every page has settled and at least one failed. `ready` →
 * `done` when the client says the text is in the saved note.
 */
export type PaperReadingStatus = 'collecting' | 'reading' | 'attention' | 'ready' | 'done'

export type PaperPageState = 'uploaded' | 'queued' | 'reading' | 'read' | 'failed' | 'skipped'

export interface PaperPage {
  id: string
  position: number
  state: PaperPageState
  width: number
  height: number
  /** Set while `state` is 'failed'. */
  errorCode: PaperErrorCode | null
}

/** Text waiting to be inserted into an existing note. */
export interface PaperResult {
  title: string
  markdown: string
}

export interface PaperReading {
  id: string
  target: PaperTarget
  /** insert: the note it goes into. new: the note once it is saved (its id is
   * the reading's own); null before that. */
  noteId: string | null
  /** insert: that note is in Recently deleted and must be restored first. */
  noteDeleted: boolean
  status: PaperReadingStatus
  /** Read by the fake reader. */
  sample: boolean
  /** Where the user started from. */
  place: NoteAbout | null
  /** In position order. */
  pages: PaperPage[]
  /** Only on a 'ready' reading. */
  result: PaperResult | null
  createdAt: string
  updatedAt: string
  /** When an unfinished reading and its photos are deleted (ISO time). */
  expiresAt: string
  /** Its pages come from a phone a computer asked (ScanRequest). */
  asked?: boolean
}

/** POST /api/paper/readings. Ids are made by the client; repeating is safe. */
export interface NewPaperReading {
  id: string
  target: PaperTarget
  /** Required with target 'insert'. */
  noteId?: string
  place?: NoteAbout
  translationId: string
  locale: BookLocale
  /** For the scan request with this id: that request's note, translation and
   * locale win over these. */
  asked?: true
}

/** How long a computer's request for pages waits, from the last sign of life. */
export const SCAN_REQUEST_MS = 30 * 60_000

/** POST /api/paper/requests: a computer asks the user's phone for pages for
 * the note open there. The id is the client's, and becomes its reading's.
 * The same id again asks again. */
export interface NewScanRequest {
  id: string
  noteId: string
  translationId: string
  locale: BookLocale
}

export interface ScanRequest extends NewScanRequest {
  askedAt: string
  expiresAt: string
  /** The phone has its scan view open now. */
  phoneOpen: boolean
  /** Devices the notification was accepted for. */
  notified: number
  /** Made with the phone's first page. */
  reading: PaperReading | null
}

/** PUT /api/paper/requests/:id/phone */
export type PhoneScanState = 'open' | 'camera' | 'closed'

/** A note's photo; its bytes are at /api/paper/photos/:id, a small copy at
 * /api/paper/photos/:id/thumb. */
export interface PaperPhoto {
  id: string
  width: number
  height: number
}

/** What a note says about its paper (`Note.paper`). */
export interface NotePaperSummary {
  photos: PaperPhoto[]
  openChecks: number
}

/**
 * `book` asks which book the page is about: made for a new note only when
 * neither its heading, a verse on it nor where it was started from says so;
 * always first in the list, never answered by a guess.
 */
export type PaperCheckKind = 'book' | 'word' | 'unreadable' | 'verse'

export interface PaperCheck {
  id: string
  kind: PaperCheckKind
  /** The photo it is about (`book`: the first page). */
  pageId: string
  /** The words in the note, plain text, with up to 24 characters each side.
   * Empty for `book`. */
  quote: string
  before: string
  after: string
  /** word: other readings, at most 2. */
  alternatives: string[]
  /** verse: what it most likely points to. */
  suggestion?: { href: string; label: string }
  /** book: one-tap answers, at most 2 — the starting place's book, then the
   * first linked one. May be empty. */
  books?: string[]
  done: boolean
}

/** What was on the page and is not in the text. */
export type PaperLeftOut = 'printed_text' | 'crossed_out' | 'drawing'

/** GET /api/paper/notes/:noteId. */
export interface PaperDetails {
  photos: PaperPhoto[]
  checks: PaperCheck[]
  leftOut: PaperLeftOut[]
  /** Verse links made. */
  linked: number
  /** A link's number was converted between verse numberings. */
  renumbered: boolean
}
