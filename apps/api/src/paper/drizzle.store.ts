import {
  and,
  asc,
  desc,
  eq,
  exists,
  gte,
  inArray,
  lt,
  ne,
  notExists,
  sql,
} from 'drizzle-orm';
import type {
  NoteAbout,
  NotePaperSummary,
  PaperCheck,
} from '@biblestdy/shared';
import { db as appDb } from '../db';
import {
  note,
  paperConsent,
  paperPage,
  paperReading,
  paperRequest,
  paperUsage,
} from '../db/schema';
import { aboutOf } from '../notes/about';
import { insertNoteRows } from '../notes/notes.store';
import { COUNTED_OUTCOMES } from './limits';
import {
  summaryOf,
  type Budget,
  type ClaimedPage,
  type NewPage,
  type NewReading,
  type NewRequest,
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

type Tx = Parameters<Parameters<typeof appDb.transaction>[0]>[0];
type Db = typeof appDb;

/** A page's `raw` before it is read: which sample to answer with. */
interface SampleChoice {
  fixture: string;
}

/** Everything but the bytes, which only `photo` and `claim` read. */
const pageColumns = {
  id: paperPage.id,
  readingId: paperPage.readingId,
  position: paperPage.position,
  state: paperPage.state,
  errorCode: paperPage.errorCode,
  width: paperPage.width,
  height: paperPage.height,
  wiped: sql<boolean>`${paperPage.byteSize} = 0`,
};
const pageOrder = [
  asc(paperPage.position),
  asc(paperPage.createdAt),
  asc(paperPage.id),
];

/** Held until the transaction ends. */
const lock = (tx: Tx, name: string) =>
  tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${name}, 0))`);

export class DrizzlePaperStore implements PaperStore {
  constructor(private readonly db: Db = appDb) {}

  forUser<T>(userId: string, fn: (paper: UserPaper) => Promise<T>) {
    return this.db.transaction(async (tx) => {
      await lock(tx, `paper:user:${userId}`);
      return fn(new DrizzleUserPaper(tx, userId));
    });
  }

  view<T>(userId: string, fn: (paper: UserPaper) => Promise<T>) {
    return this.db.transaction((tx) => fn(new DrizzleUserPaper(tx, userId)), {
      accessMode: 'read only',
    });
  }

  claim(
    workerId: string,
    kind: ReaderKind,
    at: Date,
  ): Promise<ClaimedPage | null> {
    return this.db.transaction(async (tx) => {
      const [next] = await tx
        .select({
          id: paperPage.id,
          readingId: paperPage.readingId,
          userId: paperPage.userId,
          jpeg: paperPage.data,
          raw: paperPage.raw,
          index: sql<number>`(SELECT count(*)::int FROM paper_page p
            WHERE p.reading_id = ${paperPage.readingId}
              AND (p.position, p.created_at, p.id)
                < (${paperPage.position}, ${paperPage.createdAt}, ${paperPage.id}))`,
        })
        .from(paperPage)
        .innerJoin(paperReading, eq(paperReading.id, paperPage.readingId))
        .where(
          and(
            eq(paperPage.state, 'queued'),
            eq(paperReading.status, 'reading'),
            eq(paperReading.readerKind, kind),
            // Withdrawn while it waited: never sent
            exists(
              tx
                .select({ one: sql`1` })
                .from(paperConsent)
                .where(eq(paperConsent.userId, paperPage.userId)),
            ),
          ),
        )
        .orderBy(asc(paperReading.updatedAt), ...pageOrder)
        .limit(1)
        .for('update', { of: paperPage, skipLocked: true });
      if (!next) return null;
      await tx
        .update(paperPage)
        .set({ state: 'reading', workerId, heartbeatAt: at, errorCode: null })
        .where(eq(paperPage.id, next.id));
      const { raw, ...page } = next;
      const fixture = (raw as SampleChoice | null)?.fixture;
      return { ...page, ...(fixture && { fixture }) };
    });
  }

  async heartbeat(
    workerId: string,
    pageIds: string[],
    at: Date,
  ): Promise<string[]> {
    const rows = await this.db
      .update(paperPage)
      .set({ heartbeatAt: at })
      .where(
        and(
          inArray(paperPage.id, pageIds),
          eq(paperPage.workerId, workerId),
          eq(paperPage.state, 'reading'),
        ),
      )
      .returning({ id: paperPage.id });
    return rows.map((r) => r.id);
  }

  settle(
    workerId: string,
    pageId: string,
    outcome: PageOutcome,
    spent?: Spent,
  ): Promise<boolean> {
    return this.db.transaction(async (tx) => {
      // The page first, as where an account is deleted: no deadlock
      const settled = await settlePage(tx, workerId, pageId, outcome);
      if (spent) await spend(tx, spent);
      return settled;
    });
  }

  async sweep(silentSince: Date) {
    await this.db
      .update(paperPage)
      .set({
        state: 'failed',
        errorCode: 'interrupted',
        workerId: null,
        heartbeatAt: null,
      })
      .where(
        and(
          eq(paperPage.state, 'reading'),
          lt(paperPage.heartbeatAt, silentSince),
        ),
      );
    return this.db
      .select({ userId: paperReading.userId, readingId: paperReading.id })
      .from(paperReading)
      .where(
        and(
          eq(paperReading.status, 'reading'),
          notExists(
            this.db
              .select({ one: sql`1` })
              .from(paperPage)
              .where(
                and(
                  eq(paperPage.readingId, paperReading.id),
                  inArray(paperPage.state, ['queued', 'reading']),
                ),
              ),
          ),
        ),
      );
  }

  fits(micros: number, budget: Budget): Promise<boolean> {
    return fits(this.db, micros, budget);
  }

  reserve(
    userId: string,
    micros: number,
    budget: Budget,
    at: Date,
  ): Promise<string | null> {
    return this.db.transaction(async (tx) => {
      await lock(tx, 'paper:budget');
      if (!(await fits(tx, micros, budget))) return null;
      const [row] = await tx
        .insert(paperUsage)
        .values({ userId, at, outcome: 'pending', reservedMicros: micros })
        .returning({ id: paperUsage.id });
      return row.id;
    });
  }

  settleUsage(spent: Spent): Promise<void> {
    return spend(this.db, spent);
  }

  async forNotes(noteIds: string[]): Promise<Map<string, NotePaperSummary>> {
    const out = new Map<string, NotePaperSummary>();
    if (noteIds.length === 0) return out;
    const readings = await this.db
      .select({
        id: paperReading.id,
        noteId: paperReading.noteId,
        checks: paperReading.checks,
      })
      .from(paperReading)
      .where(
        and(
          inArray(paperReading.noteId, noteIds),
          eq(paperReading.status, 'done'),
        ),
      )
      .orderBy(asc(paperReading.createdAt), asc(paperReading.id));
    if (readings.length === 0) return out;
    const pages = await this.db
      .select(pageColumns)
      .from(paperPage)
      .where(
        inArray(
          paperPage.readingId,
          readings.map((r) => r.id),
        ),
      )
      .orderBy(...pageOrder);
    const checks = new Map<string, PaperCheck[]>();
    const photos = new Map<string, PageRow[]>();
    for (const r of readings) {
      const id = r.noteId!;
      checks.set(id, [...(checks.get(id) ?? []), ...r.checks]);
      photos.set(id, [
        ...(photos.get(id) ?? []),
        ...pages.filter((p) => p.readingId === r.id && !p.wiped),
      ]);
    }
    for (const [id, list] of checks) {
      out.set(id, summaryOf(photos.get(id) ?? [], list));
    }
    return out;
  }

  async purge(before: {
    readings: Date;
    usage: Date;
    requests: Date;
  }): Promise<void> {
    await this.db
      .delete(paperReading)
      .where(
        and(
          ne(paperReading.status, 'done'),
          lt(paperReading.updatedAt, before.readings),
        ),
      );
    await this.db.delete(paperUsage).where(lt(paperUsage.at, before.usage));
    await this.db
      .delete(paperRequest)
      .where(lt(paperRequest.expiresAt, before.requests));
  }

  async deleteAllFor(userId: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      await lock(tx, `paper:user:${userId}`);
      await tx.delete(paperRequest).where(eq(paperRequest.userId, userId));
      await tx.delete(paperReading).where(eq(paperReading.userId, userId));
      await tx.delete(paperConsent).where(eq(paperConsent.userId, userId));
      await tx
        .update(paperUsage)
        .set({ userId: null })
        .where(eq(paperUsage.userId, userId));
    });
  }
}

async function spend(q: Db | Tx, { usageId, ...result }: Spent): Promise<void> {
  await q.update(paperUsage).set(result).where(eq(paperUsage.id, usageId));
}

async function settlePage(
  tx: Tx,
  workerId: string,
  pageId: string,
  outcome: PageOutcome,
): Promise<boolean> {
  const rows = await tx
    .update(paperPage)
    .set({
      state: outcome.state,
      workerId: null,
      heartbeatAt: null,
      ...(outcome.state === 'read'
        ? { raw: outcome.page, errorCode: null }
        : {
            errorCode: outcome.errorCode,
            ...(isTurnedAway(outcome.errorCode) && {
              data: Buffer.alloc(0),
              thumb: null,
              byteSize: 0,
            }),
          }),
    })
    .where(
      and(
        eq(paperPage.id, pageId),
        eq(paperPage.workerId, workerId),
        eq(paperPage.state, 'reading'),
      ),
    )
    .returning({ id: paperPage.id });
  return rows.length > 0;
}

/** Spent and held back so far, with `micros` more, against both limits. */
async function fits(
  q: Db | Tx,
  micros: number,
  budget: Budget,
): Promise<boolean> {
  if (micros === 0) return true;
  const spent = sql`coalesce(${paperUsage.costMicros}, ${paperUsage.reservedMicros})`;
  // bigint: a month's sum can pass 2^31
  const [row] = await q
    .select({
      month: sql<string>`coalesce(sum(${spent}), 0)::bigint`,
      day: sql<string>`coalesce(sum(${spent}) FILTER (WHERE ${gte(paperUsage.at, budget.dayStart)}), 0)::bigint`,
    })
    .from(paperUsage)
    .where(gte(paperUsage.at, budget.monthStart));
  return (
    Number(row.day) + micros <= budget.dayMicros &&
    Number(row.month) + micros <= budget.monthMicros
  );
}

class DrizzleUserPaper implements UserPaper {
  constructor(
    private readonly tx: Tx,
    private readonly userId: string,
  ) {}

  private mine(id: string) {
    return and(eq(paperReading.id, id), eq(paperReading.userId, this.userId));
  }

  async consent(): Promise<number | null> {
    const [row] = await this.tx
      .select({ version: paperConsent.version })
      .from(paperConsent)
      .where(eq(paperConsent.userId, this.userId));
    return row?.version ?? null;
  }

  async setConsent(version: number | null, at: Date): Promise<void> {
    if (version === null) {
      await this.tx
        .delete(paperConsent)
        .where(eq(paperConsent.userId, this.userId));
      return;
    }
    const values = { version, acceptedAt: at };
    await this.tx
      .insert(paperConsent)
      .values({ userId: this.userId, ...values })
      .onConflictDoUpdate({ target: paperConsent.userId, set: values });
  }

  async reading(id: string): Promise<ReadingRow | null> {
    const [row] = await this.tx
      .select()
      .from(paperReading)
      .where(this.mine(id));
    return row ?? null;
  }

  openReadings(): Promise<ReadingRow[]> {
    return this.tx
      .select()
      .from(paperReading)
      .where(
        and(
          eq(paperReading.userId, this.userId),
          ne(paperReading.status, 'done'),
        ),
      )
      .orderBy(asc(paperReading.createdAt), asc(paperReading.id));
  }

  readingsOfNote(noteId: string): Promise<ReadingRow[]> {
    return this.tx
      .select()
      .from(paperReading)
      .where(
        and(
          eq(paperReading.userId, this.userId),
          eq(paperReading.noteId, noteId),
          eq(paperReading.status, 'done'),
        ),
      )
      .orderBy(asc(paperReading.createdAt), asc(paperReading.id));
  }

  async insertReading(row: NewReading, at: Date): Promise<boolean> {
    const rows = await this.tx
      .insert(paperReading)
      .values({ ...row, userId: this.userId, createdAt: at, updatedAt: at })
      .onConflictDoNothing({ target: paperReading.id })
      .returning({ id: paperReading.id });
    return rows.length > 0;
  }

  async updateReading(
    id: string,
    patch: Parameters<UserPaper['updateReading']>[1],
  ): Promise<void> {
    await this.tx.update(paperReading).set(patch).where(this.mine(id));
  }

  async deleteReading(id: string): Promise<void> {
    await this.tx.delete(paperReading).where(this.mine(id));
  }

  private myRequest(id: string) {
    return and(eq(paperRequest.id, id), eq(paperRequest.userId, this.userId));
  }

  async request(id: string): Promise<RequestRow | null> {
    const [row] = await this.tx
      .select()
      .from(paperRequest)
      .where(this.myRequest(id));
    return row ?? null;
  }

  requests(): Promise<RequestRow[]> {
    return this.tx
      .select()
      .from(paperRequest)
      .where(eq(paperRequest.userId, this.userId))
      .orderBy(desc(paperRequest.askedAt), desc(paperRequest.id));
  }

  async insertRequest(row: NewRequest): Promise<boolean> {
    const rows = await this.tx
      .insert(paperRequest)
      .values({ ...row, userId: this.userId })
      .onConflictDoNothing({ target: paperRequest.id })
      .returning({ id: paperRequest.id });
    return rows.length > 0;
  }

  async updateRequest(
    id: string,
    patch: Parameters<UserPaper['updateRequest']>[1],
  ): Promise<void> {
    await this.tx.update(paperRequest).set(patch).where(this.myRequest(id));
  }

  async deleteRequest(id: string): Promise<void> {
    await this.tx.delete(paperRequest).where(this.myRequest(id));
  }

  async page(id: string): Promise<PageRow | null> {
    const [row] = await this.tx
      .select(pageColumns)
      .from(paperPage)
      .where(and(eq(paperPage.id, id), eq(paperPage.userId, this.userId)));
    return row ?? null;
  }

  async pages(readingIds: string[]): Promise<PageRow[]> {
    if (readingIds.length === 0) return [];
    return this.tx
      .select(pageColumns)
      .from(paperPage)
      .where(
        and(
          inArray(paperPage.readingId, readingIds),
          eq(paperPage.userId, this.userId),
        ),
      )
      .orderBy(...pageOrder);
  }

  async photo(id: string): Promise<Buffer | null> {
    const [row] = await this.tx
      .select({ data: paperPage.data })
      .from(paperPage)
      .where(and(eq(paperPage.id, id), eq(paperPage.userId, this.userId)));
    return row?.data ?? null;
  }

  async thumb(id: string): Promise<Buffer | null> {
    const [row] = await this.tx
      .select({ thumb: paperPage.thumb })
      .from(paperPage)
      .where(and(eq(paperPage.id, id), eq(paperPage.userId, this.userId)));
    return row ? (row.thumb ?? this.photo(id)) : null;
  }

  async results(readingId: string): Promise<Map<string, PageResult>> {
    const rows = await this.tx
      .select({ id: paperPage.id, raw: paperPage.raw })
      .from(paperPage)
      .where(
        and(
          eq(paperPage.readingId, readingId),
          eq(paperPage.userId, this.userId),
          eq(paperPage.state, 'read'),
        ),
      );
    // A read page's raw is what settle stored
    return new Map(rows.map((r) => [r.id, r.raw as PageResult]));
  }

  async putPage(page: NewPage, at: Date): Promise<boolean> {
    const { id, readingId, fixture, ...photo } = page;
    const values = {
      ...photo,
      thumb: photo.thumb ?? null,
      byteSize: photo.data.length + (photo.thumb?.length ?? 0),
      state: 'uploaded' as const,
      errorCode: null,
      workerId: null,
      heartbeatAt: null,
      raw: fixture ? ({ fixture } satisfies SampleChoice) : null,
    };
    const rows = await this.tx
      .insert(paperPage)
      .values({ id, readingId, userId: this.userId, createdAt: at, ...values })
      .onConflictDoUpdate({
        target: paperPage.id,
        set: values,
        setWhere: and(
          eq(paperPage.userId, this.userId),
          eq(paperPage.readingId, readingId),
        ),
      })
      .returning({ id: paperPage.id });
    return rows.length > 0;
  }

  async setPages(
    ids: string[],
    state: PageRow['state'],
    errorCode?: PageRow['errorCode'],
  ): Promise<void> {
    if (ids.length === 0) return;
    await this.tx
      .update(paperPage)
      .set({
        state,
        errorCode: errorCode ?? null,
        workerId: null,
        heartbeatAt: null,
      })
      .where(
        and(inArray(paperPage.id, ids), eq(paperPage.userId, this.userId)),
      );
  }

  async forgetResults(readingId: string): Promise<void> {
    await this.tx
      .update(paperPage)
      .set({ raw: null })
      .where(
        and(
          eq(paperPage.readingId, readingId),
          eq(paperPage.userId, this.userId),
        ),
      );
  }

  async deletePage(id: string): Promise<void> {
    await this.tx
      .delete(paperPage)
      .where(and(eq(paperPage.id, id), eq(paperPage.userId, this.userId)));
  }

  async storage(): Promise<{ photos: number; bytes: number }> {
    // After the user's own lock everywhere, so two uploads can't wait for
    // each other
    await lock(this.tx, 'paper:storage');
    const [row] = await this.tx
      .select({
        bytes: sql<string>`coalesce(sum(${paperPage.byteSize}), 0)::bigint`,
        photos: sql<number>`count(*) FILTER (WHERE ${eq(paperPage.userId, this.userId)})::int`,
      })
      .from(paperPage);
    return { photos: row.photos, bytes: Number(row.bytes) };
  }

  async pagesTaken(since: Date): Promise<number> {
    const inWork = this.tx
      .select({ n: sql`count(*)` })
      .from(paperPage)
      .where(
        and(
          eq(paperPage.userId, this.userId),
          inArray(paperPage.state, ['queued', 'reading']),
        ),
      );
    // One statement: two would each see their own moment
    const [row] = await this.tx
      .select({ n: sql<number>`(count(*) + (${inWork}))::int` })
      .from(paperUsage)
      .where(
        and(
          eq(paperUsage.userId, this.userId),
          gte(paperUsage.at, since),
          inArray(paperUsage.outcome, [...COUNTED_OUTCOMES]),
        ),
      );
    return row.n;
  }

  async noteState(noteId: string): Promise<'live' | 'deleted' | null> {
    const [row] = await this.tx
      .select({ deletedAt: note.deletedAt })
      .from(note)
      .where(and(eq(note.id, noteId), eq(note.userId, this.userId)));
    if (!row) return null;
    return row.deletedAt ? 'deleted' : 'live';
  }

  async noteAbout(noteId: string): Promise<NoteAbout | null> {
    const [row] = await this.tx
      .select({
        aboutBook: note.aboutBook,
        aboutChapter: note.aboutChapter,
        aboutScheme: note.aboutScheme,
      })
      .from(note)
      .where(and(eq(note.id, noteId), eq(note.userId, this.userId)));
    return row ? aboutOf(row) : null;
  }

  async insertNote(row: Parameters<UserPaper['insertNote']>[0]): Promise<void> {
    await insertNoteRows(this.tx, { ...row, userId: this.userId });
  }
}
