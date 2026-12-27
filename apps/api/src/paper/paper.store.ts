import type {
  BookLocale,
  NoteAbout,
  NotePaperSummary,
  PaperCheck,
  PaperErrorCode,
  PaperLeftOut,
  PaperPageState,
  PaperReadingStatus,
  PaperResult,
  PaperTarget,
} from '@biblestdy/shared';
import type { PageResult } from './prompt';
import type { PaperReader } from './reader';

export type ReaderKind = PaperReader['kind'];

export interface ReadingRow {
  id: string;
  userId: string;
  noteId: string | null;
  target: PaperTarget;
  status: PaperReadingStatus;
  readerKind: ReaderKind;
  place: NoteAbout | null;
  translationId: string;
  locale: BookLocale;
  result: (PaperResult & { checks: PaperCheck[] }) | null;
  checks: PaperCheck[];
  leftOut: PaperLeftOut[];
  linked: number;
  renumbered: boolean;
  /** Its pages come from a phone a computer asked. */
  asked: boolean;
  createdAt: Date;
  updatedAt: Date;
}

/** A computer's ask for pages; its reading, once there is one, has its id. */
export interface RequestRow {
  id: string;
  userId: string;
  /** The asking computer's sign-in: the request ends with it. */
  sessionId: string;
  noteId: string;
  translationId: string;
  locale: BookLocale;
  /** The phone's view is open until then, unless it says so again. */
  phoneUntil: Date | null;
  /** Devices the notification was accepted for. */
  notified: number;
  askedAt: Date;
  expiresAt: Date;
}

export type NewRequest = Omit<RequestRow, 'userId' | 'phoneUntil' | 'notified'>;

/** A page without its bytes. */
export interface PageRow {
  id: string;
  readingId: string;
  position: number;
  state: PaperPageState;
  errorCode: PaperErrorCode | null;
  width: number;
  height: number;
  /** Its photo was turned away and is gone from here. */
  wiped: boolean;
}

export type NewReading = Pick<
  ReadingRow,
  | 'id'
  | 'noteId'
  | 'target'
  | 'readerKind'
  | 'place'
  | 'translationId'
  | 'locale'
> & { asked?: boolean };

export interface NewPage {
  id: string;
  readingId: string;
  position: number;
  width: number;
  height: number;
  data: Buffer;
  /** The same, small. */
  thumb?: Buffer;
  /** Which sample the fake reader answers with. */
  fixture?: string;
}

/**
 * One user's paper, inside one unit of work. Everything here is that user's:
 * other people's ids are simply not found. The rules live in PaperService and
 * PaperFinisher; these are the primitives they need.
 */
export interface UserPaper {
  consent(): Promise<number | null>;
  /** null withdraws it. */
  setConsent(version: number | null, at: Date): Promise<void>;

  reading(id: string): Promise<ReadingRow | null>;
  /** Unfinished ones, oldest first. */
  openReadings(): Promise<ReadingRow[]>;
  /** The finished readings whose photos and checks a note has. */
  readingsOfNote(noteId: string): Promise<ReadingRow[]>;
  /** False when the id is taken, by anyone. */
  insertReading(row: NewReading, at: Date): Promise<boolean>;
  updateReading(
    id: string,
    patch: Partial<Omit<ReadingRow, 'id' | 'userId' | 'createdAt'>>,
  ): Promise<void>;
  /** Its pages go too. */
  deleteReading(id: string): Promise<void>;

  request(id: string): Promise<RequestRow | null>;
  /** Newest first, ended ones included. */
  requests(): Promise<RequestRow[]>;
  /** False when the id is taken, by anyone. */
  insertRequest(row: NewRequest): Promise<boolean>;
  updateRequest(
    id: string,
    patch: Partial<Omit<RequestRow, 'id' | 'userId' | 'noteId'>>,
  ): Promise<void>;
  /** Its reading stays. */
  deleteRequest(id: string): Promise<void>;

  page(id: string): Promise<PageRow | null>;
  /** Of these readings, in page order. */
  pages(readingIds: string[]): Promise<PageRow[]>;
  photo(id: string): Promise<Buffer | null>;
  /** Its small copy; the photo itself where there is none. */
  thumb(id: string): Promise<Buffer | null>;
  /** What was read, by page id. */
  results(readingId: string): Promise<Map<string, PageResult>>;
  /** Adds a page, or replaces the one with its id. False when that id is
   * someone else's or in another reading. */
  putPage(page: NewPage, at: Date): Promise<boolean>;
  /** Moves pages to another state, away from any worker. */
  setPages(
    ids: string[],
    state: PaperPageState,
    errorCode?: PaperErrorCode,
  ): Promise<void>;
  /** Forgets what was read, once it is in a note. */
  forgetResults(readingId: string): Promise<void>;
  deletePage(id: string): Promise<void>;

  /** Photos of this user, and bytes of everyone's: nobody else can add any
   * before this unit of work ends. */
  storage(): Promise<{ photos: number; bytes: number }>;
  /** What counts toward the day's pages: this user's pages waiting or being
   * read, and the attempts since then that count. Seen at one moment, so a
   * page that settles meanwhile is in exactly one of them. */
  pagesTaken(since: Date): Promise<number>;

  /** null = not this user's, or gone. */
  noteState(noteId: string): Promise<'live' | 'deleted' | null>;
  /** The book, or chapter, it was put under. */
  noteAbout(noteId: string): Promise<NoteAbout | null>;
  /** Saves the note with its links; one that has the id is left alone. */
  insertNote(note: {
    id: string;
    title: string;
    body: string;
    about: NoteAbout | null;
  }): Promise<void>;
}

/** A page a worker took. */
export interface ClaimedPage {
  id: string;
  readingId: string;
  userId: string;
  jpeg: Buffer;
  fixture?: string;
  /** 0 = the reading's first page. */
  index: number;
}

export type PageOutcome =
  | { state: 'read'; page: PageResult }
  | { state: 'failed'; errorCode: PaperErrorCode };

/** What an attempt ended as, and used. Without a cost, the reservation
 * stands. */
export interface Spent {
  usageId: string;
  outcome: string;
  tokensIn?: number;
  tokensOut?: number;
  costMicros?: number;
}

export interface Budget {
  /** Beginning of the day and month being counted. */
  dayStart: Date;
  monthStart: Date;
  dayMicros: number;
  monthMicros: number;
}

export interface PaperStore {
  /** One unit of work on a user's paper: all of it or none, and one at a time
   * per user, whichever process asks. */
  forUser<T>(userId: string, fn: (paper: UserPaper) => Promise<T>): Promise<T>;
  /** Reads only, without waiting for work in progress. */
  view<T>(userId: string, fn: (paper: UserPaper) => Promise<T>): Promise<T>;

  // The queue. A page is taken by one worker, which says every few seconds
  // that it is still there.
  claim(
    workerId: string,
    kind: ReaderKind,
    at: Date,
  ): Promise<ClaimedPage | null>;
  /** Marks these pages as still being read; returns those that are the
   * worker's. One it let go of by accident goes silent, and is failed. */
  heartbeat(workerId: string, pageIds: string[], at: Date): Promise<string[]>;
  /** Stores a page's outcome; a photo the reader turned away is wiped with
   * it (`isTurnedAway`). False when it is no longer the worker's. What its
   * last attempt `spent` is stored in the same moment, whoever's it is. */
  settle(
    workerId: string,
    pageId: string,
    outcome: PageOutcome,
    spent?: Spent,
  ): Promise<boolean>;
  /** Fails pages whose worker went silent, and names the readings in which
   * nothing is left to read and nobody has drawn the conclusion. */
  sweep(silentSince: Date): Promise<{ userId: string; readingId: string }[]>;

  // Spending
  /** Whether another `micros` fits in the budget now. */
  fits(micros: number, budget: Budget): Promise<boolean>;
  /** Holds back `micros`, unless it does not fit: null. */
  reserve(
    userId: string,
    micros: number,
    budget: Budget,
    at: Date,
  ): Promise<string | null>;
  /** For an attempt that doesn't settle its page. */
  settleUsage(spent: Spent): Promise<void>;

  /** By note id: notes with photos or checks. */
  forNotes(noteIds: string[]): Promise<Map<string, NotePaperSummary>>;
  /** Deletes unfinished readings untouched since, older usage rows, and
   * requests that ran out before. */
  purge(before: { readings: Date; usage: Date; requests: Date }): Promise<void>;
  /** Everything a user has here. Spending stays, without a name. */
  deleteAllFor(userId: string): Promise<void>;
}

/** A note's `paper` from its readings' pages and checks. */
export function summaryOf(
  photos: { id: string; width: number; height: number }[],
  checks: PaperCheck[],
): NotePaperSummary {
  return {
    photos: photos.map(({ id, width, height }) => ({ id, width, height })),
    openChecks: checks.filter((c) => !c.done).length,
  };
}
