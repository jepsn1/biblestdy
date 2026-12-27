import type {
  BookLocale,
  NoteAbout,
  PaperCheck,
  PaperErrorCode,
  PaperLeftOut,
  PaperPageState,
  PaperReadingStatus,
  PaperResult,
  PaperTarget,
  Scheme,
} from '@biblestdy/shared';
import {
  bigint,
  boolean,
  customType,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  real,
  smallint,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { session, user } from './auth-schema';

/**
 * A highlight: a word-span anchor (see @biblestdy/shared Anchor) owned by one
 * user. Offsets are verse-relative word indices, stable per translation.
 */
export const highlight = pgTable('highlight', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  translationId: text('translation_id').notNull(),
  book: text('book').notNull(),
  chapter: integer('chapter').notNull(),
  color: text('color').notNull().default('gold'),
  startVerse: integer('start_verse').notNull(),
  startWord: integer('start_word').notNull(),
  endVerse: integer('end_verse').notNull(),
  endWord: integer('end_word').notNull(),
  /** The marked words, plain text (palette search); null until backfilled. */
  quote: text('quote'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  /** Soft delete (#64): set on DELETE, cleared by restore (undo); purged after an hour. */
  deletedAt: timestamp('deleted_at'),
});

/** A short inline annotation (handwritten scribble) on a word-span, owned by one user. */
export const annotation = pgTable('annotation', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  translationId: text('translation_id').notNull(),
  book: text('book').notNull(),
  chapter: integer('chapter').notNull(),
  // Null = a plain pen mark (no margin text)
  text: text('text'),
  startVerse: integer('start_verse').notNull(),
  startWord: integer('start_word').notNull(),
  endVerse: integer('end_verse').notNull(),
  endWord: integer('end_word').notNull(),
  // Dragged box position, offset from the anchored words' center; null = auto
  offsetX: real('offset_x'),
  offsetY: real('offset_y'),
  // User-resized box width (px); null = default lane width
  width: real('width'),
  // Pen style: 'contour' | 'underline' | 'circle' | 'bracket'; null = auto by line count
  mark: text('mark'),
  /** The marked words, plain text (palette search); null until backfilled. */
  quote: text('quote'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
  /** Soft delete (#64), see highlight.deletedAt. */
  deletedAt: timestamp('deleted_at'),
});

/**
 * A note: standalone markdown document (issue #7). Anchored to passages via
 * noteAnchor (M:N, issue #8; zero or more since the notes plan) and cites
 * passages inline (noteRef, #158).
 */
export const note = pgTable('note', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  title: text('title').notNull().default(''),
  body: text('body').notNull().default(''),
  /** What the note is about; all null = not chosen. Chapter and scheme (its
   * numbering) come together. */
  aboutBook: text('about_book'),
  aboutChapter: integer('about_chapter'),
  aboutScheme: text('about_scheme').$type<Scheme>(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
  /** Soft delete (#64): anchors + tags stay attached so restore is exact. */
  deletedAt: timestamp('deleted_at'),
});

/** One passage a note is anchored to (word-span, see Anchor in shared). */
export const noteAnchor = pgTable(
  'note_anchor',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    noteId: uuid('note_id')
      .notNull()
      .references(() => note.id, { onDelete: 'cascade' }),
    translationId: text('translation_id').notNull(),
    book: text('book').notNull(),
    chapter: integer('chapter').notNull(),
    startVerse: integer('start_verse').notNull(),
    startWord: integer('start_word').notNull(),
    endVerse: integer('end_verse').notNull(),
    endWord: integer('end_word').notNull(),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  // Chapter queries look anchors up by (book, chapter) in any translation
  (t) => [index('note_anchor_book_chapter_idx').on(t.book, t.chapter)],
);

/**
 * A translation-agnostic reference of a note (#158): canonical (English)
 * versification, no translation id. `origin='inline'` rows are derived from
 * the body's `[…](bible:…)` links and rebuilt on every body save.
 * verse null = the whole chapter; end_* null = a single verse; end_chapter
 * set only when a range leaves its first chapter.
 */
export const noteRef = pgTable(
  'note_ref',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    noteId: uuid('note_id')
      .notNull()
      .references(() => note.id, { onDelete: 'cascade' }),
    book: text('book').notNull(),
    chapter: integer('chapter').notNull(),
    verse: integer('verse'),
    endChapter: integer('end_chapter'),
    endVerse: integer('end_verse'),
    origin: text('origin').notNull().default('inline'),
    position: integer('position'),
    /** The reader's mark the ref was tagged with (#216): 'highlight' |
     * 'annotation' + its id, from the link's title. No FK — an erased
     * mark leaves the ref (the reader falls back to the verse). */
    markKind: text('mark_kind'),
    markId: uuid('mark_id'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (t) => [
    index('note_ref_book_chapter_idx').on(t.book, t.chapter),
    index('note_ref_note_id_idx').on(t.noteId),
  ],
);

/** A user's tag/topic (issue #10) — name is normalized lowercase, unique per user. */
export const tag = pgTable(
  'tag',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (t) => [unique('tag_user_name').on(t.userId, t.name)],
);

/** A tag on a note. */
export const noteTag = pgTable(
  'note_tag',
  {
    noteId: uuid('note_id')
      .notNull()
      .references(() => note.id, { onDelete: 'cascade' }),
    tagId: uuid('tag_id')
      .notNull()
      .references(() => tag.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.noteId, t.tagId] })],
);

/** A tag on a passage — chapter granularity, the connections panel's unit. */
export const passageTag = pgTable(
  'passage_tag',
  {
    tagId: uuid('tag_id')
      .notNull()
      .references(() => tag.id, { onDelete: 'cascade' }),
    translationId: text('translation_id').notNull(),
    book: text('book').notNull(),
    chapter: integer('chapter').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.tagId, t.translationId, t.book, t.chapter] }),
  ],
);

/**
 * Reading-quota state per subject (`user:<id>` / `ip:<address>`, #29). The
 * store locks the row (SELECT … FOR UPDATE) for each decision; null tokens =
 * fresh subject. Times are epoch ms.
 */
export const readingQuota = pgTable('reading_quota', {
  subject: text('subject').primaryKey(),
  tokens: integer('tokens'),
  refilledAt: bigint('refilled_at', { mode: 'number' }),
  /** Cooldowns (#32): strike count as of lastStrikeAt; decay is computed. */
  strikes: integer('strikes').notNull().default(0),
  lastStrikeAt: bigint('last_strike_at', { mode: 'number' }),
  /** Epoch ms the current cooldown ends; 0 = none. */
  cooldownUntil: bigint('cooldown_until', { mode: 'number' })
    .notNull()
    .default(0),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

/**
 * Daily cap (#30): distinct chapters a quota subject read per Copenhagen
 * calendar day. Written under the subject's reading_quota row lock; rows older
 * than 2 days are pruned.
 */
export const readingQuotaDay = pgTable(
  'reading_quota_day',
  {
    subject: text('subject').notNull(),
    day: date('day', { mode: 'string' }).notNull(),
    translationId: text('translation_id').notNull(),
    book: text('book').notNull(),
    chapter: integer('chapter').notNull(),
  },
  (t) => [
    primaryKey({
      columns: [t.subject, t.day, t.translationId, t.book, t.chapter],
    }),
    index('reading_quota_day_day_idx').on(t.day),
  ],
);

/** Per-account preferences (#45). null readerStyle = not chosen yet;
 * null textSize (#61) = never changed (100%). */
export const userPreference = pgTable('user_preference', {
  userId: text('user_id')
    .primaryKey()
    .references(() => user.id, { onDelete: 'cascade' }),
  readerStyle: text('reader_style'),
  textSize: smallint('text_size'),
  /** Renamed highlight colours only ({blue: "God speaking"}); {} = defaults. */
  highlightLabels: jsonb('highlight_labels')
    .$type<Record<string, string>>()
    .notNull()
    .default({}),
  /** Single-character shortcuts on (#145, WCAG 2.1.4); false = turned off. */
  singleKeyShortcuts: boolean('single_key_shortcuts').notNull().default(true),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

/**
 * Persistent Scripture cache (#248), shared by every API process on this
 * database: memory → here → provider. Key "<source>:chapter:<id>/<BOOK>.<n>"
 * or "<source>:translations"; payload without the FUMS token (own column).
 * Never served older than MAX_AGE_MS (caching.provider.ts, ToS §11).
 */
export const scriptureCache = pgTable(
  'scripture_cache',
  {
    key: text('key').primaryKey(),
    source: text('source').notNull(),
    kind: text('kind').$type<'chapter' | 'translations'>().notNull(),
    translationId: text('translation_id'),
    payload: jsonb('payload').$type<unknown>().notNull(),
    fumsToken: text('fums_token'),
    fetchedAt: timestamp('fetched_at', { withTimezone: true }).notNull(),
  },
  (t) => [
    index('scripture_cache_translation_idx').on(t.source, t.translationId),
  ],
);

/** Provider (API.Bible) calls per UTC day and source (#248 soft budget). */
export const scriptureUpstreamCall = pgTable(
  'scripture_upstream_call',
  {
    day: date('day', { mode: 'string' }).notNull(),
    source: text('source').notNull(),
    calls: integer('calls').notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.day, t.source] })],
);

const bytea = customType<{ data: Buffer }>({ dataType: () => 'bytea' });

/**
 * Paper notes: 1–6 scanned pages read into one note. target 'new' makes
 * a note with the reading's own id; 'insert' waits at 'ready' until the
 * client has saved the text. A note's photos are its 'done' readings' pages.
 */
export const paperReading = pgTable(
  'paper_reading',
  {
    /** Made by the client, so creating is idempotent. */
    id: uuid('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    noteId: uuid('note_id').references(() => note.id, { onDelete: 'cascade' }),
    target: text('target').$type<PaperTarget>().notNull(),
    status: text('status')
      .$type<PaperReadingStatus>()
      .notNull()
      .default('collecting'),
    /** Only a process with this reader may work on it. */
    readerKind: text('reader_kind').$type<'claude' | 'fake'>().notNull(),
    place: jsonb('place').$type<NoteAbout>(),
    translationId: text('translation_id').notNull(),
    locale: text('locale').$type<BookLocale>().notNull(),
    /** target 'insert' only: the text (and its checks) until it is applied. */
    result: jsonb('result').$type<PaperResult & { checks: PaperCheck[] }>(),
    checks: jsonb('checks').$type<PaperCheck[]>().notNull().default([]),
    leftOut: jsonb('left_out').$type<PaperLeftOut[]>().notNull().default([]),
    linked: integer('linked').notNull().default(0),
    renumbered: boolean('renumbered').notNull().default(false),
    /** Its pages come from a phone a computer asked (paper_request). */
    asked: boolean('asked').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index('paper_reading_user_status_idx').on(t.userId, t.status),
    index('paper_reading_note_id_idx').on(t.noteId),
  ],
);

/**
 * A computer asks the user's phone for pages for a note. The reading with the
 * same id is made with the first page, so an unused one is no reading.
 */
export const paperRequest = pgTable(
  'paper_request',
  {
    /** Made by the client. */
    id: uuid('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    /** The asking computer: signing out there ends it. */
    sessionId: text('session_id')
      .notNull()
      .references(() => session.id, { onDelete: 'cascade' }),
    noteId: uuid('note_id')
      .notNull()
      .references(() => note.id, { onDelete: 'cascade' }),
    translationId: text('translation_id').notNull(),
    locale: text('locale').$type<BookLocale>().notNull(),
    /** The phone has its scan view open until then, unless it says so again. */
    phoneUntil: timestamp('phone_until', { withTimezone: true }),
    /** Devices the notification was accepted for. */
    notified: integer('notified').notNull().default(0),
    askedAt: timestamp('asked_at', { withTimezone: true }).notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (t) => [index('paper_request_user_idx').on(t.userId, t.askedAt)],
);

/** One photo and its place in the job queue. Never select `data` in lists. */
export const paperPage = pgTable(
  'paper_page',
  {
    /** Made by the client. */
    id: uuid('id').primaryKey(),
    readingId: uuid('reading_id')
      .notNull()
      .references(() => paperReading.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
    state: text('state').$type<PaperPageState>().notNull().default('uploaded'),
    /** The API process reading it, and its last sign of life. */
    workerId: text('worker_id'),
    heartbeatAt: timestamp('heartbeat_at', { withTimezone: true }),
    errorCode: text('error_code').$type<PaperErrorCode>(),
    width: integer('width').notNull(),
    height: integer('height').notNull(),
    byteSize: integer('byte_size').notNull(),
    /** The JPEG, metadata stripped. */
    data: bytea('data').notNull(),
    /** The same, small; null = none was sent. */
    thumb: bytea('thumb'),
    /** What the reader returned; nulled once the reading is done. */
    raw: jsonb('raw').$type<unknown>(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index('paper_page_reading_idx').on(t.readingId, t.position),
    index('paper_page_user_id_idx').on(t.userId),
    index('paper_page_state_idx').on(t.state, t.createdAt),
  ],
);

/**
 * A phone that may be notified: one per sign-in, gone when that ends. The
 * token is Apple's number for the app on that phone.
 */
export const pushDevice = pgTable(
  'push_device',
  {
    sessionId: text('session_id')
      .primaryKey()
      .references(() => session.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    token: text('token').notNull().unique(),
    locale: text('locale').$type<BookLocale>().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index('push_device_user_idx').on(t.userId)],
);

/** Who agreed to have their pages read, and to which wording. */
export const paperConsent = pgTable('paper_consent', {
  userId: text('user_id')
    .primaryKey()
    .references(() => user.id, { onDelete: 'cascade' }),
  version: integer('version').notNull(),
  acceptedAt: timestamp('accepted_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/**
 * One row per reading attempt: the daily allowance and the spending limits.
 * userId goes null with the account, so its spending still counts. Micros =
 * millionths of a US dollar; costMicros null = the reservation counts.
 */
export const paperUsage = pgTable(
  'paper_usage',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: text('user_id').references(() => user.id, { onDelete: 'set null' }),
    at: timestamp('at', { withTimezone: true }).notNull().defaultNow(),
    outcome: text('outcome').notNull(),
    tokensIn: integer('tokens_in'),
    tokensOut: integer('tokens_out'),
    reservedMicros: integer('reserved_micros').notNull(),
    costMicros: integer('cost_micros'),
  },
  (t) => [
    index('paper_usage_at_idx').on(t.at),
    index('paper_usage_user_at_idx').on(t.userId, t.at),
  ],
);
