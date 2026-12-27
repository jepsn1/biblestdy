import type { NoteAbout, NotePaperSummary } from '@biblestdy/shared';
import { COUNTED_OUTCOMES } from './limits';
import {
  summaryOf,
  type Budget,
  type ClaimedPage,
  type NewPage,
  type PageOutcome,
  type PageRow,
  type PaperStore,
  type ReaderKind,
  type ReadingRow,
  type RequestRow,
  type Spent,
  type UserPaper,
} from './paper.store';
import type { PageResult } from './prompt';
import { isTurnedAway } from './reader';

type Page = PageRow & {
  userId: string;
  data: Buffer;
  thumb?: Buffer;
  fixture?: string;
  result?: PageResult;
  workerId?: string;
  heartbeatAt?: Date;
};

interface Usage {
  id: string;
  userId: string | null;
  at: Date;
  outcome: string;
  reservedMicros: number;
  tokensIn?: number;
  tokensOut?: number;
  costMicros?: number;
}

interface PaperNote {
  id: string;
  userId: string;
  title: string;
  body: string;
  about: NoteAbout | null;
  deleted?: boolean;
}

/** In-memory PaperStore: the reading's rules get behavior-tested without a
 * DB. Holds the notes readings touch, too. Units of work run one at a time;
 * one that throws is not undone. */
export class InMemoryPaperStore implements PaperStore {
  readonly notes = new Map<string, PaperNote>();
  readonly usage: Usage[] = [];
  private readings: ReadingRow[] = [];
  private asks: RequestRow[] = [];
  private stored: Page[] = [];
  private consents = new Map<string, number>();
  private last: Promise<unknown> = Promise.resolve();

  /** Test seam: a note of a user's. */
  addNote(
    id: string,
    userId: string,
    deleted = false,
    about: NoteAbout | null = null,
  ) {
    this.notes.set(id, { id, userId, title: '', body: '', about, deleted });
  }

  /** Test seam: what the database does when a sign-in ends. */
  signOut(sessionId: string) {
    this.asks = this.asks.filter((r) => r.sessionId !== sessionId);
  }

  forUser<T>(userId: string, fn: (paper: UserPaper) => Promise<T>): Promise<T> {
    const run = this.last.then(() => fn(this.paperOf(userId)));
    this.last = run.catch(() => undefined);
    return run;
  }

  view<T>(userId: string, fn: (paper: UserPaper) => Promise<T>): Promise<T> {
    return fn(this.paperOf(userId));
  }

  private inOrder(readingIds: string[]): Page[] {
    return this.stored
      .filter((p) => readingIds.includes(p.readingId))
      .sort((a, b) => a.position - b.position);
  }

  private dropReadings(gone: (r: ReadingRow) => boolean) {
    const ids = this.readings.filter(gone).map((r) => r.id);
    this.readings = this.readings.filter((r) => !ids.includes(r.id));
    this.stored = this.stored.filter((p) => !ids.includes(p.readingId));
  }

  private paperOf(userId: string): UserPaper {
    const mine = (id: string) =>
      this.readings.find((r) => r.id === id && r.userId === userId);
    const ask = (id: string) =>
      this.asks.find((r) => r.id === id && r.userId === userId);
    const page = (id: string) =>
      this.stored.find((p) => p.id === id && p.userId === userId);
    const done = <T>(value: T) => Promise.resolve(value);
    return {
      consent: () => done(this.consents.get(userId) ?? null),
      setConsent: (version) => {
        if (version === null) this.consents.delete(userId);
        else this.consents.set(userId, version);
        return done(undefined);
      },
      reading: (id) => {
        const row = mine(id);
        return done(row ? { ...row } : null);
      },
      openReadings: () =>
        done(
          this.readings.filter(
            (r) => r.userId === userId && r.status !== 'done',
          ),
        ),
      readingsOfNote: (noteId) =>
        done(
          this.readings.filter(
            (r) =>
              r.userId === userId && r.noteId === noteId && r.status === 'done',
          ),
        ),
      insertReading: (row, at) => {
        if (this.readings.some((r) => r.id === row.id)) return done(false);
        this.readings.push({
          asked: false,
          ...row,
          userId,
          status: 'collecting',
          result: null,
          checks: [],
          leftOut: [],
          linked: 0,
          renumbered: false,
          createdAt: at,
          updatedAt: at,
        });
        return done(true);
      },
      updateReading: (id, patch) => {
        const row = mine(id);
        if (row) Object.assign(row, patch);
        return done(undefined);
      },
      deleteReading: (id) => {
        this.dropReadings((r) => r.id === id && r.userId === userId);
        return done(undefined);
      },
      request: (id) => {
        const row = ask(id);
        return done(row ? { ...row } : null);
      },
      requests: () =>
        done(
          this.asks
            .filter((r) => r.userId === userId)
            .map((r) => ({ ...r }))
            .sort((a, b) => b.askedAt.getTime() - a.askedAt.getTime()),
        ),
      insertRequest: (row) => {
        if (this.asks.some((r) => r.id === row.id)) return done(false);
        this.asks.push({ ...row, userId, phoneUntil: null, notified: 0 });
        return done(true);
      },
      updateRequest: (id, patch) => {
        Object.assign(ask(id) ?? {}, patch);
        return done(undefined);
      },
      deleteRequest: (id) => {
        const row = ask(id);
        this.asks = this.asks.filter((r) => r !== row);
        return done(undefined);
      },
      page: (id) => done(page(id) ?? null),
      pages: (ids) =>
        done(this.inOrder(ids).filter((p) => p.userId === userId)),
      photo: (id) => done(page(id)?.data ?? null),
      thumb: (id) => done(page(id)?.thumb ?? page(id)?.data ?? null),
      results: (readingId) =>
        done(
          new Map(
            this.inOrder([readingId])
              .filter((p) => p.state === 'read')
              .map((p) => [p.id, structuredClone(p.result!)]),
          ),
        ),
      putPage: (p: NewPage) => {
        const old = this.stored.find((x) => x.id === p.id);
        if (old && (old.userId !== userId || old.readingId !== p.readingId)) {
          return done(false);
        }
        this.stored = this.stored.filter((x) => x !== old);
        this.stored.push({
          ...p,
          userId,
          state: 'uploaded',
          errorCode: null,
          wiped: false,
        });
        return done(true);
      },
      setPages: (ids, state, errorCode) => {
        for (const id of ids) {
          const row = page(id);
          if (!row) continue;
          Object.assign(row, { state, errorCode: errorCode ?? null });
          delete row.workerId;
          delete row.heartbeatAt;
        }
        return done(undefined);
      },
      forgetResults: (readingId) => {
        this.inOrder([readingId]).forEach((p) => delete p.result);
        return done(undefined);
      },
      deletePage: (id) => {
        this.stored = this.stored.filter((p) => p !== page(id));
        return done(undefined);
      },
      storage: () =>
        done({
          photos: this.stored.filter((p) => p.userId === userId).length,
          bytes: this.stored.reduce((n, p) => n + p.data.length, 0),
        }),
      pagesTaken: (since) =>
        done(
          this.stored.filter(
            (p) =>
              p.userId === userId &&
              (p.state === 'queued' || p.state === 'reading'),
          ).length +
            this.usage.filter(
              (u) =>
                u.userId === userId &&
                u.at >= since &&
                (COUNTED_OUTCOMES as readonly string[]).includes(u.outcome),
            ).length,
        ),
      noteState: (noteId) => {
        const n = this.notes.get(noteId);
        if (n?.userId !== userId) return done(null);
        return done(n.deleted ? 'deleted' : 'live');
      },
      noteAbout: (noteId) => {
        const n = this.notes.get(noteId);
        return done(n?.userId === userId ? n.about : null);
      },
      insertNote: (n) => {
        if (!this.notes.has(n.id)) this.notes.set(n.id, { ...n, userId });
        return done(undefined);
      },
    };
  }

  claim(
    workerId: string,
    kind: ReaderKind,
    at: Date,
  ): Promise<ClaimedPage | null> {
    const waiting = this.readings
      .filter(
        (r) =>
          r.status === 'reading' &&
          r.readerKind === kind &&
          this.consents.has(r.userId),
      )
      .sort((a, b) => a.updatedAt.getTime() - b.updatedAt.getTime());
    for (const r of waiting) {
      const pages = this.inOrder([r.id]);
      const index = pages.findIndex((p) => p.state === 'queued');
      if (index === -1) continue;
      const page = pages[index];
      Object.assign(page, { state: 'reading', workerId, heartbeatAt: at });
      return Promise.resolve({
        id: page.id,
        readingId: r.id,
        userId: r.userId,
        jpeg: page.data,
        ...(page.fixture && { fixture: page.fixture }),
        index,
      });
    }
    return Promise.resolve(null);
  }

  heartbeat(workerId: string, pageIds: string[], at: Date): Promise<string[]> {
    const held = this.stored.filter(
      (p) =>
        pageIds.includes(p.id) &&
        p.workerId === workerId &&
        p.state === 'reading',
    );
    held.forEach((p) => (p.heartbeatAt = at));
    return Promise.resolve(held.map((p) => p.id));
  }

  settle(
    workerId: string,
    pageId: string,
    outcome: PageOutcome,
    spent?: Spent,
  ): Promise<boolean> {
    if (spent) this.spend(spent);
    const page = this.stored.find(
      (p) =>
        p.id === pageId && p.workerId === workerId && p.state === 'reading',
    );
    if (!page) return Promise.resolve(false);
    page.state = outcome.state;
    if (outcome.state === 'read') page.result = outcome.page;
    else {
      page.errorCode = outcome.errorCode;
      if (isTurnedAway(outcome.errorCode)) {
        Object.assign(page, { data: Buffer.alloc(0), wiped: true });
        delete page.thumb;
      }
    }
    delete page.workerId;
    return Promise.resolve(true);
  }

  sweep(silentSince: Date) {
    for (const p of this.stored) {
      if (p.state === 'reading' && p.heartbeatAt! < silentSince) {
        Object.assign(p, { state: 'failed', errorCode: 'interrupted' });
        delete p.workerId;
      }
    }
    return Promise.resolve(
      this.readings
        .filter(
          (r) =>
            r.status === 'reading' &&
            !this.inOrder([r.id]).some(
              (p) => p.state === 'queued' || p.state === 'reading',
            ),
        )
        .map((r) => ({ userId: r.userId, readingId: r.id })),
    );
  }

  private room(micros: number, budget: Budget): boolean {
    const since = (from: Date) =>
      this.usage
        .filter((u) => u.at >= from)
        .reduce((n, u) => n + (u.costMicros ?? u.reservedMicros), 0);
    return (
      micros === 0 ||
      (since(budget.dayStart) + micros <= budget.dayMicros &&
        since(budget.monthStart) + micros <= budget.monthMicros)
    );
  }

  fits(micros: number, budget: Budget) {
    return Promise.resolve(this.room(micros, budget));
  }

  reserve(userId: string, micros: number, budget: Budget, at: Date) {
    if (!this.room(micros, budget)) return Promise.resolve(null);
    const id = `usage-${this.usage.length + 1}`;
    this.usage.push({
      id,
      userId,
      at,
      outcome: 'pending',
      reservedMicros: micros,
    });
    return Promise.resolve(id);
  }

  settleUsage(spent: Spent) {
    this.spend(spent);
    return Promise.resolve();
  }

  private spend({ usageId, ...result }: Spent) {
    const row = this.usage.find((u) => u.id === usageId);
    if (row) Object.assign(row, result);
  }

  forNotes(noteIds: string[]) {
    const out = new Map<string, NotePaperSummary>();
    for (const id of noteIds) {
      const readings = this.readings.filter(
        (r) => r.noteId === id && r.status === 'done',
      );
      if (readings.length === 0) continue;
      out.set(
        id,
        summaryOf(
          readings.flatMap((r) => this.inOrder([r.id]).filter((p) => !p.wiped)),
          readings.flatMap((r) => r.checks),
        ),
      );
    }
    return Promise.resolve(out);
  }

  purge(before: { readings: Date; usage: Date; requests: Date }) {
    this.asks = this.asks.filter((r) => r.expiresAt >= before.requests);
    this.dropReadings(
      (r) => r.status !== 'done' && r.updatedAt < before.readings,
    );
    const kept = this.usage.filter((u) => u.at >= before.usage);
    this.usage.splice(0, this.usage.length, ...kept);
    return Promise.resolve();
  }

  deleteAllFor(userId: string) {
    this.asks = this.asks.filter((r) => r.userId !== userId);
    this.dropReadings((r) => r.userId === userId);
    this.consents.delete(userId);
    for (const u of this.usage) if (u.userId === userId) u.userId = null;
    return Promise.resolve();
  }
}
