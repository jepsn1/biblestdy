import { randomUUID } from 'node:crypto';
import { NotFoundException } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  SCAN_REQUEST_MS,
  type NoteAbout,
  type PaperReading,
} from '@biblestdy/shared';
import { purgePaper } from '../trash/purge';
import { PaperFinisher } from './finisher';
import { RESERVE_MICROS, UNFINISHED_MS, type PaperLimits } from './limits';
import { CONSENT_VERSION, PaperService } from './paper.service';
import type { PaperStore } from './paper.store';
import type { ScanNotifier } from './scan-notifier';
import type { PageResult } from './prompt';
import type { PageToRead, PaperReader, ReadOutcome } from './reader';
import {
  hasTestDb,
  inMemory,
  jpegOf,
  postgres,
  segment,
  type StoreHarness,
} from './testing';
import { PaperWorker } from './worker';

const quiet = { log: () => {}, warn: () => {}, error: () => {} };
const LIMITS: PaperLimits = {
  pagesPerDay: 30,
  openReadings: 3,
  photosPerUser: 300,
  storageBytes: 1e9,
  dayMicros: 5e6,
  monthMicros: 50e6,
};
const USAGE = { tokensIn: 5000, tokensOut: 1000 };

const text = (
  markdown: string,
  more: Partial<PageResult> = {},
): ReadOutcome => ({
  ok: true,
  usage: USAGE,
  page: {
    shows: 'notes',
    legibility: 'good',
    language: 'da',
    heading: null,
    markdown,
    references: [],
    left_out: [],
    ...more,
  },
});
const failure = (
  code: 'service' | 'unreadable' | 'not_notes' | 'refused',
  more: object = {},
): ReadOutcome => ({
  ok: false,
  code,
  retryable: false,
  usage: USAGE,
  ...more,
});

type Answer = (
  page: PageToRead,
  signal: AbortSignal,
) => ReadOutcome | Promise<ReadOutcome>;

/** Reads until told to stop, as a hanging call would. */
const hang: Answer = (_, signal) =>
  new Promise((resolve) =>
    signal.addEventListener('abort', () =>
      resolve({ ok: false, code: 'service', retryable: false }),
    ),
  );

const suites: [string, () => () => Promise<StoreHarness> | StoreHarness][] = [
  ['in memory', () => inMemory],
  ...(hasTestDb
    ? ([['Postgres', postgres]] as [string, typeof postgres][])
    : []),
];

describe.each(suites)('paper readings (%s)', (_, setUp) => {
  const harness = setUp();
  // A test that failed halfway leaves its worker reading: into the next one
  const workers: PaperWorker[] = [];
  afterEach(async () => {
    await Promise.all(workers.splice(0).map((w) => w.stop()));
  });

  async function make(
    o: {
      limits?: Partial<PaperLimits>;
      answers?: Answer[];
      off?: boolean;
    } = {},
  ) {
    const h = await harness();
    const user = randomUUID();
    const other = randomUUID();
    await h.addUser(user);
    await h.addUser(other);
    const clock = { now: Date.UTC(2026, 11, 25, 12) };
    const now = () => clock.now;
    const answers = [...(o.answers ?? [])];
    const read = vi.fn((page: PageToRead, signal: AbortSignal) =>
      Promise.resolve(
        (answers.shift() ?? (() => text('En note.')))(page, signal),
      ),
    );
    const reader: PaperReader = {
      kind: 'claude',
      reserveMicros: RESERVE_MICROS,
      read,
    };
    const limits = { ...LIMITS, ...o.limits };
    const notify = vi.fn<ScanNotifier['notify']>(() => Promise.resolve(1));
    /** Another API process on the same database. */
    const process = (withReader: PaperReader | null = reader) => {
      const finisher = new PaperFinisher(
        h.store,
        () => Promise.resolve({ abbreviation: 'WEB', language: 'en' }),
        now,
        quiet,
      );
      const worker = new PaperWorker({
        store: h.store,
        reader: withReader,
        finisher,
        limits,
        now,
        log: quiet,
        retryMs: 1,
      });
      workers.push(worker);
      const service = new PaperService({
        store: h.store,
        reader: withReader,
        worker,
        finisher,
        limits,
        notifier: { enabled: true, notify },
        now,
        log: quiet,
      });
      return { worker, service };
    };
    const { worker, service } = process(o.off ? null : reader);
    if (!o.off) await service.consent(user, CONSENT_VERSION);

    const open = (
      more: { target?: 'insert'; noteId?: string; place?: NoteAbout } = {},
      who = user,
    ) => {
      clock.now += 1;
      return service.create(who, {
        id: randomUUID(),
        target: more.target ?? 'new',
        translationId: 'WEB',
        locale: 'da',
        ...more,
      });
    };
    const add = async (
      readingId: string,
      position: number,
      id: string = randomUUID(),
    ) => {
      await service.putPage(user, readingId, { id, position, bytes: jpegOf() });
      return id;
    };
    /** A started reading with this many pages. */
    const started = async (
      pages = 1,
      more: Parameters<typeof open>[0] = {},
    ) => {
      const { id } = await open(more);
      const ids: string[] = [];
      for (let i = 0; i < pages; i++) ids.push(await add(id, i));
      await service.start(user, id);
      return { id, pages: ids };
    };
    const noteId = randomUUID();
    /** A computer's sign-in and a note open on it. */
    const desk = async (about?: NoteAbout) => {
      const session = randomUUID();
      await h.addSession(session, user);
      await h.addNote(noteId, user, false, about);
      return session;
    };
    const ask = (
      session: string,
      more: { id?: string; noteId?: string } = {},
    ) => {
      clock.now += 1;
      return service.ask(user, session, {
        id: randomUUID(),
        noteId,
        translationId: 'WEB',
        locale: 'da',
        ...more,
      });
    };
    /** The phone opens the reading: what it says beside the id is ignored. */
    const answer = (id: string, who = user) =>
      service.create(who, {
        id,
        target: 'insert',
        noteId: randomUUID(),
        translationId: 'KJV',
        locale: 'en',
        asked: true,
      });
    const states = (r: PaperReading) => r.pages.map((p) => p.state);
    return {
      ...h,
      h,
      user,
      other,
      clock,
      read,
      reader,
      worker,
      service,
      process,
      open,
      add,
      started,
      states,
      notify,
      noteId,
      desk,
      ask,
      answer,
    };
  }

  const refused = (reason: string): unknown =>
    expect.objectContaining({ reason });

  it('turns two pages into one saved note with its photos and links', async () => {
    const t = await make({
      answers: [
        () =>
          text('Side et, v. 5', {
            heading: '3 Mos 14',
            references: [
              { written: '3 Mos 14', reading: 'LEV 14' },
              { written: 'v. 5', reading: 'LEV 14:5' },
            ],
            left_out: ['drawing'],
          }),
        () => text('Side to'),
      ],
    });
    const { id } = await t.open();
    // Uploaded in the other order: the position counts
    const second = await t.add(id, 1);
    const first = await t.add(id, 0);
    expect((await t.service.start(t.user, id)).status).toBe('reading');
    await t.worker.idle();

    expect(await t.service.list(t.user)).toEqual([]);
    expect(await t.service.get(t.user, id)).toMatchObject({
      status: 'done',
      noteId: id,
      noteDeleted: false,
      result: null,
    });
    const note = await t.note(id);
    expect(note).toMatchObject({
      userId: t.user,
      title: '3 Mos 14',
      about: { book: 'LEV', chapter: 14, scheme: 'org' },
    });
    expect(note?.body).toBe(
      '[3 Mos 14](bible:LEV.14 "written")\n\nSide et, [v. 5](bible:LEV.14.5 "written")\n\nSide to',
    );
    const photos = [first, second].map((p) => ({
      id: p,
      width: 1200,
      height: 1600,
    }));
    expect(await t.service.details(t.user, id)).toEqual({
      photos,
      checks: [],
      leftOut: ['drawing'],
      linked: 2,
      renumbered: false,
    });
    expect((await t.store.forNotes([id, randomUUID()])).get(id)).toEqual({
      photos,
      openChecks: 0,
    });
    expect(await t.usage()).toEqual([
      expect.objectContaining({ outcome: 'read', costMicros: 20_000 }),
      expect.objectContaining({ outcome: 'read', costMicros: 20_000 }),
    ]);
  });

  it('asks which book a note without one is about, and remembers the answer', async () => {
    const t = await make({ answers: [() => text('En ⟦fugl|fugle⟧')] });
    const { id, pages } = await t.started();
    await t.worker.idle();
    const { checks } = await t.service.details(t.user, id);
    expect(checks.map((c) => c.kind)).toEqual(['book', 'word']);
    expect((await t.store.forNotes([id])).get(id)?.openChecks).toBe(2);

    const after = await t.service.setCheck(t.user, id, checks[0].id, true);
    expect(after.checks.map((c) => c.done)).toEqual([true, false]);
    await expect(t.service.setCheck(t.user, id, 'nope', true)).rejects.toThrow(
      NotFoundException,
    );

    // Removing the photo leaves the note and its questions
    await t.service.removePhoto(t.user, pages[0]);
    expect((await t.service.details(t.user, id)).photos).toEqual([]);
    expect((await t.store.forNotes([id])).get(id)).toEqual({
      photos: [],
      openChecks: 1,
    });
    await expect(t.service.photo(t.user, pages[0])).rejects.toThrow(
      NotFoundException,
    );
  });

  it('keeps text for an existing note until the client has saved it there', async () => {
    const t = await make({
      answers: [() => text('Mere ⟦om|og⟧', { heading: 'Side 2' })],
    });
    const noteId = randomUUID();
    await t.addNote(noteId, t.user);
    const { id } = await t.started(1, { target: 'insert', noteId });
    await expect(t.service.applied(t.user, id)).rejects.toEqual(
      refused('busy'),
    );
    await t.worker.idle();

    const ready = await t.service.get(t.user, id);
    expect(ready).toMatchObject({
      status: 'ready',
      noteId,
      result: { title: 'Side 2', markdown: '## Side 2\n\nMere om' },
    });
    expect(Object.keys(ready.result!)).toEqual(['title', 'markdown']);
    expect((await t.note(noteId))?.body).toBe('');
    expect((await t.service.details(t.user, noteId)).photos).toEqual([]);

    const [a, b] = await Promise.all([
      t.service.applied(t.user, id),
      t.service.applied(t.user, id),
    ]);
    expect([a.status, b.status]).toEqual(['done', 'done']);
    const details = await t.service.details(t.user, noteId);
    expect(details.photos).toHaveLength(1);
    expect(details.checks.map((c) => c.kind)).toEqual(['word']);
    // Discarding it now would take the note's photo
    await expect(t.service.discard(t.user, id)).rejects.toEqual(
      refused('busy'),
    );
  });

  it('says when the note to insert into was deleted', async () => {
    const t = await make();
    const noteId = randomUUID();
    await t.addNote(noteId, t.user, true);
    await expect(t.open({ target: 'insert', noteId })).rejects.toThrow(
      NotFoundException,
    );
  });

  it('stops at a failed page, and reads only that one again', async () => {
    const t = await make({
      answers: [
        () => text('Et'),
        () => failure('unreadable'),
        () => text('To'),
      ],
    });
    const { id, pages } = await t.started(2);
    await t.worker.idle();
    const stopped = await t.service.get(t.user, id);
    expect(stopped.status).toBe('attention');
    const failed = stopped.pages.find((p) => p.state === 'failed')!;
    const read = pages.find((p) => p !== failed.id)!;
    expect(failed.errorCode).toBe('unreadable');

    // Read already: not replaced, not paid for twice
    await expect(t.add(id, 0, read)).rejects.toEqual(refused('busy'));
    await expect(t.service.retry(t.user, id, read)).rejects.toEqual(
      refused('busy'),
    );

    // Retaken, then read
    await t.add(id, 1, failed.id);
    expect((await t.service.get(t.user, id)).status).toBe('attention');
    await t.service.retry(t.user, id, failed.id);
    await t.worker.idle();
    expect(t.read).toHaveBeenCalledTimes(3);
    expect((await t.note(id))?.body).toContain('Et');
    expect((await t.note(id))?.body).toContain('To');
  });

  it.each(['not_notes', 'refused'] as const)(
    'wipes a photo that was turned away: %s',
    async (code) => {
      const t = await make({
        answers: [() => text('Et'), () => failure(code), () => text('To')],
      });
      const { id } = await t.started(2);
      await t.worker.idle();
      const stopped = await t.service.get(t.user, id);
      const failed = stopped.pages.find((p) => p.state === 'failed')!;
      expect(failed.errorCode).toBe(code);
      for (const size of ['full', 'thumb'] as const) {
        await expect(
          t.service.photo(t.user, failed.id, size),
        ).rejects.toBeInstanceOf(NotFoundException);
      }
      // Nothing there to send again
      await expect(t.service.retry(t.user, id, failed.id)).rejects.toEqual(
        refused('busy'),
      );

      // Left out: the note has only the other photo
      await t.service.skip(t.user, id, failed.id);
      await expect(t.service.retry(t.user, id, failed.id)).rejects.toEqual(
        refused('busy'),
      );
      expect((await t.note(id))?.body).toBe('Et');
      const paper = (await t.h.store.forNotes([id])).get(id);
      expect(paper?.photos.map((p) => p.id)).toEqual(
        stopped.pages.filter((p) => p.state === 'read').map((p) => p.id),
      );
      expect((await t.service.details(t.user, id)).photos).toHaveLength(1);

      // Another photo in its place is read
      const next = await t.started(1);
      await t.worker.idle();
      expect((await t.service.get(t.user, next.id)).status).toBe('done');
      expect(await t.service.photo(t.user, next.pages[0])).not.toHaveLength(0);
    },
  );

  it('reads another photo put in place of one turned away', async () => {
    const t = await make({ answers: [() => failure('not_notes')] });
    const { id, pages } = await t.started(1);
    await t.worker.idle();
    await t.add(id, 0, pages[0]);
    await t.service.retry(t.user, id, pages[0]);
    await t.worker.idle();
    expect((await t.service.get(t.user, id)).status).toBe('done');
    expect((await t.h.store.forNotes([id])).get(id)?.photos).toHaveLength(1);
  });

  it('goes on without a failed page, but not without any', async () => {
    const t = await make({
      answers: [
        () => text('Et'),
        () => failure('unreadable'),
        () => failure('unreadable'),
      ],
    });
    const { id } = await t.started(2);
    await t.worker.idle();
    const failed = (await t.service.get(t.user, id)).pages.find(
      (p) => p.state === 'failed',
    )!;
    expect(await t.service.skip(t.user, id, failed.id)).toMatchObject({
      status: 'done',
    });
    expect((await t.note(id))?.body).toBe('Et');

    const alone = await t.started(1);
    await t.worker.idle();
    expect(
      await t.service.skip(t.user, alone.id, alone.pages[0]),
    ).toMatchObject({ status: 'attention' });
    expect(await t.note(alone.id)).toBeNull();
  });

  it('starts, creates and uploads once, however often it is asked', async () => {
    const t = await make();
    const { id } = await t.open();
    const again = await t.service.create(t.user, {
      id,
      target: 'new',
      translationId: 'WEB',
      locale: 'en',
    });
    expect(again.id).toBe(id);
    const page = await t.add(id, 0);
    await t.add(id, 0, page);
    expect((await t.service.get(t.user, id)).pages).toHaveLength(1);
    await Promise.all([
      t.service.start(t.user, id),
      t.service.start(t.user, id),
    ]);
    await t.worker.idle();
    await t.service.start(t.user, id);
    await t.worker.idle();
    expect(t.read).toHaveBeenCalledTimes(1);
  });

  it('retries a service error once, with a reservation for each attempt', async () => {
    const t = await make({
      answers: [
        () => failure('service', { retryable: true, usage: undefined }),
        () => text('Et'),
      ],
    });
    const { id } = await t.started();
    await t.worker.idle();
    expect((await t.service.get(t.user, id)).status).toBe('done');
    // Unknown use keeps the whole reservation
    expect(await t.usage()).toEqual([
      expect.objectContaining({
        outcome: 'service',
        reservedMicros: RESERVE_MICROS,
        costMicros: null,
      }),
      expect.objectContaining({ outcome: 'read', costMicros: 20_000 }),
    ]);
    // Our failure is not the user's page
    expect((await t.service.status(t.user)).pagesLeft).toBe(29);
  });

  it('gives up after one retry, and at once when told to wait long', async () => {
    const down = () => failure('service', { retryable: true });
    const t = await make({
      answers: [
        down,
        down,
        () => failure('service', { retryable: true, retryAfterMs: 60_000 }),
      ],
    });
    const { id, pages } = await t.started();
    await t.worker.idle();
    expect(t.read).toHaveBeenCalledTimes(2);
    expect((await t.service.get(t.user, id)).pages[0].errorCode).toBe(
      'service',
    );
    await t.service.retry(t.user, id, pages[0]);
    await t.worker.idle();
    expect(t.read).toHaveBeenCalledTimes(3);
  });

  it('stops the call when a reading is cancelled, and counts it', async () => {
    const t = await make({ answers: [hang] });
    const { id, pages } = await t.started();
    await vi.waitFor(() => expect(t.read).toHaveBeenCalled());
    await t.service.discard(t.user, id);
    await t.worker.idle();
    await expect(t.service.get(t.user, id)).rejects.toThrow(NotFoundException);
    await expect(t.service.photo(t.user, pages[0])).rejects.toThrow(
      NotFoundException,
    );
    expect(await t.note(id)).toBeNull();
    expect(await t.usage()).toEqual([
      expect.objectContaining({ outcome: 'aborted', costMicros: null }),
    ]);
    expect((await t.service.status(t.user)).pagesLeft).toBe(29);
  });

  it('sends nothing for a page cancelled just before its call', async () => {
    const t = await make();
    const reserve = t.store.reserve.bind(t.store) as PaperStore['reserve'];
    vi.spyOn(t.store, 'reserve').mockImplementation(async (...args) => {
      const usage = await reserve(...args);
      await t.service.withdrawConsent(t.user);
      return usage;
    });
    await t.started();
    await t.worker.idle();
    expect(t.read).not.toHaveBeenCalled();
    expect(await t.usage()).toEqual([
      expect.objectContaining({ outcome: 'unsent', costMicros: 0 }),
    ]);
    expect((await t.service.status(t.user)).pagesLeft).toBe(30);
  });

  it('stops a call that was cancelled through another process', async () => {
    const t = await make({ answers: [hang] });
    const { id } = await t.started();
    await vi.waitFor(() => expect(t.read).toHaveBeenCalled());
    await t.process().service.discard(t.user, id);
    await t.worker.beat();
    await t.worker.idle();
    expect(await t.usage()).toEqual([
      expect.objectContaining({ outcome: 'aborted' }),
    ]);
  });

  it('withdrawing consent stops reading and sends nothing more', async () => {
    const t = await make({ answers: [hang, hang] });
    const { id } = await t.started(3);
    await vi.waitFor(() => expect(t.read).toHaveBeenCalledTimes(2));
    const status = await t.service.withdrawConsent(t.user);
    expect(status.consented).toBe(false);
    await t.worker.idle();
    const r = await t.service.get(t.user, id);
    expect(r.status).toBe('collecting');
    expect(t.states(r)).toEqual(['uploaded', 'uploaded', 'uploaded']);
    t.worker.kick();
    await t.worker.idle();
    expect(t.read).toHaveBeenCalledTimes(2);
    await expect(t.service.start(t.user, id)).rejects.toEqual(
      refused('consent_required'),
    );
    await expect(t.add(id, 4)).rejects.toEqual(refused('consent_required'));
    await expect(t.service.mayUpload(t.user)).rejects.toEqual(
      refused('consent_required'),
    );

    await t.service.consent(t.user, CONSENT_VERSION);
    await t.service.start(t.user, id);
    await t.worker.idle();
    expect((await t.service.get(t.user, id)).status).toBe('done');
  });

  it('does not take an older wording for consent', async () => {
    const t = await make();
    await expect(t.service.consent(t.other, 0)).rejects.toEqual(
      refused('consent_required'),
    );
    expect((await t.service.status(t.other)).consented).toBe(false);
  });

  it('fails pages of a process that went silent, and only those', async () => {
    const t = await make({ answers: [hang, hang] });
    const { id } = await t.started(3);
    await vi.waitFor(() => expect(t.read).toHaveBeenCalledTimes(2));
    const second = t.process();

    // Starting beside a live one changes nothing
    await second.worker.sweep();
    expect(t.states(await t.service.get(t.user, id))).toEqual([
      'reading',
      'reading',
      'queued',
    ]);
    t.clock.now += 50_000;
    await t.worker.beat();
    t.clock.now += 50_000;
    await second.worker.sweep();
    expect(t.states(await t.service.get(t.user, id))).toEqual([
      'reading',
      'reading',
      'queued',
    ]);

    t.clock.now += 61_000;
    await second.worker.sweep();
    let r = await t.service.get(t.user, id);
    expect(t.states(r)).toEqual(['failed', 'failed', 'queued']);
    expect(r.pages[0].errorCode).toBe('interrupted');
    // The waiting page goes to whoever is alive; the lost ones aren't read
    // (and paid for) again unasked
    second.worker.kick();
    await second.worker.idle();
    r = await t.service.get(t.user, id);
    expect(t.states(r)).toEqual(['failed', 'failed', 'read']);
    expect(r.status).toBe('attention');
    expect(t.read).toHaveBeenCalledTimes(3);
    await t.worker.stop();
    expect(t.states(await t.service.get(t.user, id))).toEqual([
      'failed',
      'failed',
      'read',
    ]);
  });

  it('marks its pages interrupted when it is stopped', async () => {
    const t = await make({ answers: [hang] });
    const { id } = await t.started();
    await vi.waitFor(() => expect(t.read).toHaveBeenCalled());
    await t.worker.stop();
    expect(await t.service.get(t.user, id)).toMatchObject({
      status: 'attention',
      pages: [{ state: 'failed', errorCode: 'interrupted' }],
    });
    // A deploy isn't the user's page, though it may have cost something
    expect((await t.service.status(t.user)).pagesLeft).toBe(30);
    expect(await t.usage()).toEqual([
      expect.objectContaining({ outcome: 'interrupted', costMicros: null }),
    ]);
  });

  it('finishes a reading whose process died before it could', async () => {
    const t = await make();
    const { id } = await t.open();
    const page = await t.add(id, 0);
    await t.store.forUser(t.user, async (paper) => {
      await paper.setPages([page], 'queued');
      await paper.updateReading(id, { status: 'reading' });
    });
    await t.store.claim('gone', 'claude', new Date(t.clock.now));
    const outcome = text('Et');
    if (outcome.ok)
      await t.store.settle('gone', page, { state: 'read', page: outcome.page });
    await t.worker.sweep();
    expect((await t.note(id))?.body).toBe('Et');
  });

  it('fails a page it lost while saving, though it still reads others', async () => {
    const t = await make({ answers: [() => text('Et'), hang] });
    const settle = vi
      .spyOn(t.store, 'settle')
      .mockRejectedValueOnce(new Error('gone'))
      .mockRejectedValueOnce(new Error('gone'));
    const { id } = await t.started(2);
    await vi.waitFor(() => expect(settle).toHaveBeenCalled());
    await vi.waitFor(() => expect(t.read).toHaveBeenCalledTimes(2));
    for (let i = 0; i < 7; i++) {
      t.clock.now += 10_000;
      await t.worker.beat();
    }
    await t.worker.sweep();
    expect(t.states(await t.service.get(t.user, id)).sort()).toEqual([
      'failed',
      'reading',
    ]);
    await t.worker.stop();
  });

  it('fails a page whose text the database refuses, and still counts it', async () => {
    const t = await make();
    vi.spyOn(t.store, 'settle').mockRejectedValueOnce(new Error('json'));
    const { id } = await t.started();
    await t.worker.idle();
    expect(await t.service.get(t.user, id)).toMatchObject({
      status: 'attention',
      pages: [{ state: 'failed', errorCode: 'interrupted' }],
    });
    expect(await t.usage()).toEqual([
      expect.objectContaining({ outcome: 'read', costMicros: 20_000 }),
    ]);
    expect((await t.service.status(t.user)).pagesLeft).toBe(29);
  });

  it('keeps half an emoji out of a check', async () => {
    const t = await make({
      answers: [
        () => text(`🙂${'a'.repeat(23)}⟦en|et⟧${'b'.repeat(23)}🙂 slut`),
      ],
    });
    const { id } = await t.started();
    await t.worker.idle();
    expect((await t.service.get(t.user, id)).status).toBe('done');
    const { checks } = await t.service.details(t.user, id);
    expect(checks[1]).toMatchObject({
      before: 'a'.repeat(23),
      after: 'b'.repeat(23),
    });
  });

  it('gives a choice when the database takes no text, and finishes the others', async () => {
    const t = await make();
    await t.service.consent(t.other, CONSENT_VERSION);
    const left = async (who: typeof t.user) => {
      const { id } = await t.open({}, who);
      const page = randomUUID();
      await t.service.putPage(who, id, {
        id: page,
        position: 0,
        bytes: jpegOf(),
      });
      await t.store.forUser(who, async (paper) => {
        await paper.setPages([page], 'queued');
        await paper.updateReading(id, { status: 'reading' });
      });
      await t.store.claim('gone', 'claude', new Date(t.clock.now));
      const outcome = text('Et');
      if (outcome.ok) {
        const { page: result } = outcome;
        await t.store.settle('gone', page, { state: 'read', page: result });
      }
      return id;
    };
    const bad = await left(t.user);
    const good = await left(t.other);
    const forUser = t.store.forUser.bind(t.store) as PaperStore['forUser'];
    const refuse = (err: Error) => {
      let refused = false;
      vi.spyOn(t.store, 'forUser').mockImplementation((who, fn) => {
        if (who !== t.user || refused) return forUser(who, fn);
        refused = true;
        return Promise.reject(err);
      });
    };

    // Down for a moment: left for the next look
    refuse(new Error('connection lost'));
    await t.worker.sweep();
    expect((await t.service.get(t.user, bad)).status).toBe('reading');
    expect((await t.service.get(t.other, good)).status).toBe('done');

    refuse(
      new Error('Failed query', {
        cause: Object.assign(new Error('json'), { code: '22P02' }),
      }),
    );
    await t.worker.sweep();
    expect(await t.service.get(t.user, bad)).toMatchObject({
      status: 'attention',
      pages: [{ state: 'failed', errorCode: 'service' }],
    });
  });

  it('leaves pages to a process with the right reader', async () => {
    const t = await make();
    const fakeRead = vi.fn();
    const fake: PaperReader = {
      kind: 'fake',
      reserveMicros: 0,
      read: fakeRead,
    };
    const other = t.process(fake);
    const off = t.process(null);
    const { id } = await t.open();
    const page = await t.add(id, 0);
    await t.store.forUser(t.user, async (paper) => {
      await paper.setPages([page], 'queued');
      await paper.updateReading(id, { status: 'reading' });
    });
    for (const p of [other, off]) {
      p.worker.kick();
      await p.worker.idle();
    }
    expect(fakeRead).not.toHaveBeenCalled();
    t.worker.kick();
    await t.worker.idle();
    expect((await t.service.get(t.user, id)).status).toBe('done');
  });

  it("does not find other people's readings, pages, photos or notes", async () => {
    const t = await make();
    await t.service.consent(t.other, CONSENT_VERSION);
    const { id, pages } = await t.started();
    await t.worker.idle();
    const open = await t.open();
    const [page] = pages;
    const mine = await t.open({}, t.other);
    const s = t.service;
    const photo = { id: page, position: 0, bytes: jpegOf() };
    const tries = [
      () => s.get(t.other, id),
      () => s.start(t.other, open.id),
      () => s.discard(t.other, open.id),
      () => s.applied(t.other, id),
      () => s.retry(t.other, id, page),
      () => s.skip(t.other, id, page),
      () => s.putPage(t.other, open.id, { ...photo, id: randomUUID() }),
      // Someone else's page id under one's own reading
      () => s.putPage(t.other, mine.id, photo),
      () =>
        s.create(t.other, {
          id,
          target: 'new',
          translationId: 'WEB',
          locale: 'da',
        }),
      () =>
        s.create(t.other, {
          id: randomUUID(),
          target: 'insert',
          noteId: id,
          translationId: 'WEB',
          locale: 'da',
        }),
      () => s.photo(t.other, page),
      () => s.removePhoto(t.other, page),
      () => s.details(t.other, id),
      () => s.setCheck(t.other, id, `${page}-book`, true),
    ];
    for (const attempt of tries) {
      await expect(attempt()).rejects.toThrow(NotFoundException);
    }
    expect((await s.details(t.user, id)).photos).toHaveLength(1);
  });

  it('allows 6 pages, 3 open readings, and one being read', async () => {
    const t = await make({ answers: [hang] });
    const first = await t.open();
    for (let i = 0; i < 6; i++) await t.add(first.id, i);
    await expect(t.add(first.id, 6)).rejects.toEqual(refused('busy'));
    const second = await t.open();
    await t.add(second.id, 0);
    await t.open();
    await expect(t.open()).rejects.toEqual(refused('busy'));
    await expect(
      t.service.start(t.user, (await t.service.list(t.user))[2].id),
    ).rejects.toEqual(refused('busy'));

    await t.service.start(t.user, second.id);
    await expect(t.service.start(t.user, first.id)).rejects.toEqual(
      refused('busy'),
    );
    await expect(t.add(second.id, 1)).rejects.toEqual(refused('busy'));
    await t.service.discard(t.user, second.id);
    await t.worker.idle();
  });

  it('takes a page out before it is read', async () => {
    const t = await make();
    const { id } = await t.open();
    const page = await t.add(id, 0);
    await t.add(id, 1);
    expect((await t.service.removePage(t.user, id, page)).pages).toHaveLength(
      1,
    );
    expect((await t.service.removePage(t.user, id, page)).pages).toHaveLength(
      1,
    );
  });

  it("holds a user to the day's pages, until Copenhagen midnight", async () => {
    const t = await make({ limits: { pagesPerDay: 3 } });
    await t.started(2);
    expect((await t.service.status(t.user)).pagesLeft).toBe(1);
    await t.worker.idle();
    expect((await t.service.status(t.user)).pagesLeft).toBe(1);
    const { id } = await t.open();
    await t.add(id, 0);
    await t.add(id, 1);
    await expect(t.service.start(t.user, id)).rejects.toMatchObject({
      reason: 'user',
      // 13:00 in Copenhagen
      retryAfterSeconds: 11 * 3600,
    });
    t.clock.now += 11 * 3_600_000;
    await t.service.start(t.user, id);
    await t.worker.idle();
    expect((await t.service.get(t.user, id)).status).toBe('done');
  });

  it('counts a page once while its outcome is being saved', async () => {
    const t = await make({ limits: { pagesPerDay: 3 } });
    const left = async () => (await t.service.status(t.user)).pagesLeft;
    const settle = t.store.settle.bind(t.store) as PaperStore['settle'];
    const seen: number[] = [];
    vi.spyOn(t.store, 'settle').mockImplementation(async (...args) => {
      seen.push(await left());
      const settled = await settle(...args);
      seen.push(await left());
      return settled;
    });
    await t.started();
    await t.worker.idle();
    expect([...seen, await left()]).toEqual([2, 2, 2]);
  });

  it.each(['paper_page', 'paper_usage'] as const)(
    'counts a page once while the database waits to write its %s',
    async (table) => {
      let held: Awaited<ReturnType<NonNullable<typeof t.hold>>> | undefined;
      const t = await make({
        limits: { pagesPerDay: 3 },
        answers: [
          async () => {
            held = await t.hold?.(table);
            return text('Et');
          },
        ],
      });
      if (!t.hold) return; // in memory there is no halfway
      await t.started();
      await vi.waitFor(() => expect(held).toBeDefined());
      await held!.waitedFor();
      const halfway = (await t.service.status(t.user)).pagesLeft;
      await held!.release();
      await t.worker.idle();
      expect(halfway).toBe(2);
      expect((await t.service.status(t.user)).pagesLeft).toBe(2);
    },
  );

  it('never spends past the budget, whoever asks at once', async () => {
    const t = await make({
      limits: { dayMicros: RESERVE_MICROS * 2 },
      answers: [hang, hang],
    });
    const at = new Date(t.clock.now);
    const budget = {
      dayStart: new Date(t.clock.now - 1000),
      monthStart: new Date(t.clock.now - 1000),
      dayMicros: RESERVE_MICROS * 2,
      monthMicros: 1e9,
    };
    const got = await Promise.all(
      Array.from({ length: 6 }, () =>
        t.store.reserve(t.user, RESERVE_MICROS, budget, at),
      ),
    );
    expect(got.filter(Boolean)).toHaveLength(2);
    const { id } = await t.open();
    await t.add(id, 0);
    await expect(t.service.start(t.user, id)).rejects.toEqual(
      refused('budget'),
    );
    // Deleting the account gives nothing back
    await t.deleteUser(t.user);
    expect(await t.store.fits(RESERVE_MICROS, budget)).toBe(false);
  });

  it('fails a page whose turn comes after the budget ran out', async () => {
    const t = await make({ limits: { dayMicros: RESERVE_MICROS + 1 } });
    const { id } = await t.started(2);
    await t.worker.idle();
    const r = await t.service.get(t.user, id);
    // Two at a time: one held the whole budget while the other asked
    expect(r.status).toBe('attention');
    expect(r.pages.map((p) => p.errorCode).filter(Boolean)).toEqual(['budget']);
  });

  it('refuses photos past the storage caps, and ones that are no JPEG or too big', async () => {
    const size = jpegOf().length;
    const t = await make({ limits: { storageBytes: size * 2 } });
    const { id } = await t.open();
    const page = await t.add(id, 0);
    const results = await Promise.allSettled([
      t.add(id, 1),
      t.add(id, 2),
      t.add(id, 3),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const put = (bytes: Buffer) =>
      t.service.putPage(t.user, id, { id: page, position: 0, bytes });
    await expect(put(Buffer.from('GIF89a'))).rejects.toEqual(
      refused('not_jpeg'),
    );
    await expect(put(jpegOf(4000, 3000))).rejects.toEqual(refused('too_big'));
    await expect(put(Buffer.alloc(4 * 1024 * 1024 + 1))).rejects.toEqual(
      refused('too_big'),
    );

    const few = await make({ limits: { photosPerUser: 1 } });
    const r = await few.open();
    await few.add(r.id, 0);
    await expect(few.add(r.id, 1)).rejects.toEqual(refused('photos_full'));
  });

  it('is off without a reader, but gives back and deletes what is saved', async () => {
    const t = await make();
    const { id, pages } = await t.started();
    await t.worker.idle();
    const { service } = t.process(null);
    expect(await service.status(t.user)).toMatchObject({
      available: false,
      sample: false,
    });
    await expect(
      service.create(t.user, {
        id: randomUUID(),
        target: 'new',
        translationId: 'WEB',
        locale: 'da',
      }),
    ).rejects.toEqual(refused('unavailable'));
    expect((await service.details(t.user, id)).photos).toHaveLength(1);
    expect((await service.photo(t.user, pages[0])).equals(jpegOf())).toBe(true);
    await service.removePhoto(t.user, pages[0]);
    expect((await service.withdrawConsent(t.user)).consented).toBe(false);
  });

  it('stores the photo without its metadata', async () => {
    const t = await make();
    const { id } = await t.open();
    const page = randomUUID();
    await t.service.putPage(t.user, id, {
      id: page,
      position: 0,
      bytes: jpegOf(1200, 1600, [segment(0xe1, 'Exif\0\0GPS 55.67N 12.56E')]),
    });
    expect((await t.service.photo(t.user, page)).includes('GPS')).toBe(false);
  });

  it('deletes unfinished readings after a week without a change, not notes', async () => {
    const t = await make();
    const done = await t.started();
    await t.worker.idle();
    const left = await t.open();
    expect(Date.parse(left.expiresAt) - t.clock.now).toBe(UNFINISHED_MS);
    await purgePaper(t.store, t.clock.now + UNFINISHED_MS - 1000);
    expect(await t.service.list(t.user)).toHaveLength(1);
    await purgePaper(t.store, t.clock.now + UNFINISHED_MS + 1000);
    expect(await t.service.list(t.user)).toEqual([]);
    expect((await t.service.details(t.user, done.id)).photos).toHaveLength(1);
    expect(await t.usage()).toHaveLength(1);
    await purgePaper(t.store, t.clock.now + 91 * 86_400_000);
    expect(await t.usage()).toEqual([]);
  });

  describe('a request to the phone', () => {
    const gone = expect.objectContaining({ status: 404 }) as unknown;

    it('goes from the click to the text in the note', async () => {
      const t = await make({
        answers: [
          () =>
            text('v. 16', {
              references: [{ written: 'v. 16', reading: 'JHN 3:16' }],
            }),
        ],
      });
      const place: NoteAbout = { book: 'JHN', chapter: 3, scheme: 'eng' };
      const session = await t.desk(place);
      const q = await t.ask(session);
      expect(q).toEqual({
        id: q.id,
        noteId: t.noteId,
        translationId: 'WEB',
        locale: 'da',
        askedAt: new Date(t.clock.now).toISOString(),
        expiresAt: new Date(t.clock.now + SCAN_REQUEST_MS).toISOString(),
        phoneOpen: false,
        notified: 1,
        reading: null,
      });
      expect(t.notify).toHaveBeenCalledExactlyOnceWith({
        id: q.id,
        userId: t.user,
        sessionId: session,
        expiresAt: new Date(q.expiresAt),
      });
      expect(await t.service.waiting(t.user)).toEqual([q]);

      // The computer's note, translation and language, and the note's book
      expect(await t.answer(q.id)).toMatchObject({
        id: q.id,
        target: 'insert',
        noteId: t.noteId,
        place,
        asked: true,
        status: 'collecting',
      });
      await t.store.view(t.user, async (paper) => {
        expect(await paper.reading(q.id)).toMatchObject({
          translationId: 'WEB',
          locale: 'da',
        });
      });
      await t.add(q.id, 0);
      expect(await t.service.waiting(t.user)).toMatchObject([
        { id: q.id, reading: { pages: [{ state: 'uploaded' }] } },
      ]);
      await t.service.start(t.user, q.id);
      // Sent: nothing for a phone to answer, but the computer follows it
      expect(await t.service.waiting(t.user)).toEqual([]);
      await expect(t.ask(session, { id: q.id })).rejects.toEqual(
        refused('busy'),
      );
      await t.worker.idle();
      const { reading } = await t.service.request(t.user, q.id);
      expect(reading).toMatchObject({ status: 'ready', asked: true });

      await t.service.applied(t.user, q.id);
      // Its chapter comes from the note's: offered, not taken for granted
      expect((await t.service.details(t.user, t.noteId)).checks).toMatchObject([
        { kind: 'verse', suggestion: { href: 'bible:JHN.3.16' } },
      ]);
      await expect(t.service.request(t.user, q.id)).rejects.toEqual(gone);
      await expect(t.ask(session, { id: q.id })).rejects.toEqual(
        refused('busy'),
      );
    });

    it('asked twice is one request, asked again', async () => {
      const t = await make();
      const first = await t.ask(await t.desk());
      t.clock.now += 60_000;
      const elsewhere = randomUUID();
      await t.addSession(elsewhere, t.user);
      t.notify.mockResolvedValueOnce(0);
      const again = await t.ask(elsewhere, { id: first.id });
      expect(Date.parse(again.askedAt)).toBe(t.clock.now);
      expect(Date.parse(again.expiresAt)).toBe(t.clock.now + SCAN_REQUEST_MS);
      expect(again.notified).toBe(0);
      expect(t.notify).toHaveBeenLastCalledWith(
        expect.objectContaining({ id: first.id, sessionId: elsewhere }),
      );
      expect(await t.service.waiting(t.user)).toEqual([again]);
    });

    it('goes on without a notification', async () => {
      const t = await make();
      const session = await t.desk();
      t.notify.mockRejectedValueOnce(new Error('no answer'));
      expect((await t.ask(session)).notified).toBe(0);
      expect(await t.service.waiting(t.user)).toHaveLength(1);
    });

    it('gives way to a newer one, unless a phone is at work on it', async () => {
      const t = await make();
      const session = await t.desk();
      const ids = async () =>
        (await t.service.waiting(t.user)).map((q) => q.id);
      const unused = await t.ask(session);
      const open = await t.ask(session);
      expect(await ids()).toEqual([open.id]);
      await expect(t.service.request(t.user, unused.id)).rejects.toEqual(gone);

      await t.service.phone(t.user, open.id, 'open');
      const begun = await t.ask(session);
      expect(await ids()).toEqual([begun.id, open.id]);
      await t.answer(begun.id);
      await t.service.phone(t.user, open.id, 'closed');
      const last = await t.ask(session);
      expect(await ids()).toEqual([last.id, begun.id]);
    });

    it('knows whether the phone has it open', async () => {
      const t = await make();
      const { id } = await t.ask(await t.desk());
      const phone = (state: 'open' | 'camera' | 'closed') =>
        t.service.phone(t.user, id, state);
      const open = async () => (await t.service.request(t.user, id)).phoneOpen;
      expect((await phone('open')).phoneOpen).toBe(true);
      t.clock.now += 29_000;
      expect(await open()).toBe(true);
      t.clock.now += 1000;
      expect(await open()).toBe(false);
      await phone('camera');
      t.clock.now += 299_000;
      expect(await open()).toBe(true);
      expect((await phone('closed')).phoneOpen).toBe(false);
    });

    it('does not run out in the hands of someone scanning', async () => {
      const t = await make();
      const q = await t.ask(await t.desk());
      expect((await t.service.phone(t.user, q.id, 'camera')).expiresAt).toBe(
        q.expiresAt,
      );
      t.clock.now += SCAN_REQUEST_MS - 1000;
      await t.service.phone(t.user, q.id, 'camera');
      t.clock.now += 299_000;
      expect(await t.service.waiting(t.user)).toHaveLength(1);
      t.clock.now += 1000;
      expect(await t.service.waiting(t.user)).toEqual([]);
      await expect(t.service.phone(t.user, q.id, 'open')).rejects.toEqual(gone);
      // The computer can still look
      expect((await t.service.request(t.user, q.id)).id).toBe(q.id);
    });

    it('waits on from each page, also when the phone comes back late', async () => {
      const t = await make();
      const q = await t.ask(await t.desk());
      t.clock.now += SCAN_REQUEST_MS + 60_000;
      await t.answer(q.id);
      expect(await t.service.waiting(t.user)).toEqual([]);
      await t.add(q.id, 0);
      const [live] = await t.service.waiting(t.user);
      expect(Date.parse(live.expiresAt)).toBe(t.clock.now + SCAN_REQUEST_MS);
    });

    it('ends when cancelled: its pages go and their reading stops', async () => {
      const t = await make({ answers: [hang] });
      const session = await t.desk();
      const unused = await t.ask(session);
      await t.service.cancel(t.user, unused.id);
      await expect(t.answer(unused.id)).rejects.toEqual(gone);
      await expect(t.service.cancel(t.user, unused.id)).rejects.toEqual(gone);

      const { id } = await t.ask(session);
      await t.answer(id);
      const page = await t.add(id, 0);
      await t.service.start(t.user, id);
      await vi.waitFor(() => expect(t.read).toHaveBeenCalled());
      await t.service.cancel(t.user, id);
      await t.worker.idle();
      expect(await t.usage()).toMatchObject([{ outcome: 'aborted' }]);
      await expect(t.service.photo(t.user, page)).rejects.toEqual(gone);
      await expect(t.service.request(t.user, id)).rejects.toEqual(gone);
    });

    it('goes on when the phone throws its pages away', async () => {
      const t = await make();
      const { id } = await t.ask(await t.desk());
      await t.answer(id);
      await t.add(id, 0);
      await t.service.discard(t.user, id);
      expect(await t.service.waiting(t.user)).toMatchObject([
        { id, reading: null },
      ]);
      expect((await t.answer(id)).pages).toEqual([]);
    });

    it('comes back for a page that must be scanned again', async () => {
      const t = await make({ answers: [() => failure('unreadable')] });
      const session = await t.desk();
      const { id } = await t.ask(session);
      await t.answer(id);
      const page = await t.add(id, 0);
      await t.service.start(t.user, id);
      await t.worker.idle();
      expect(await t.service.waiting(t.user)).toMatchObject([
        { id, reading: { status: 'attention' } },
      ]);
      await t.ask(session, { id });
      await t.add(id, 0, page);
      await t.service.start(t.user, id);
      await t.worker.idle();
      expect((await t.service.request(t.user, id)).reading?.status).toBe(
        'ready',
      );
    });

    it('ends with the sign-in on the computer, and its text stays', async () => {
      const t = await make();
      const session = await t.desk();
      const { id } = await t.ask(session);
      await t.answer(id);
      await t.add(id, 0);
      await t.signOut(session);
      expect(await t.service.waiting(t.user)).toEqual([]);
      await expect(t.service.request(t.user, id)).rejects.toEqual(gone);
      expect(await t.service.list(t.user)).toHaveLength(1);
      // Discarding it still works the computer's way
      await t.service.cancel(t.user, id);
      expect(await t.service.list(t.user)).toEqual([]);
    });

    it('is refused where a scan would be', async () => {
      const t = await make({ limits: { pagesPerDay: 1, openReadings: 2 } });
      const session = await t.desk();
      const deleted = randomUUID();
      await t.addNote(deleted, t.user, true);
      await expect(t.ask(session, { noteId: deleted })).rejects.toEqual(gone);

      // Unused ones are no unfinished readings; nor is its own counted
      for (let i = 0; i < 4; i++) await t.ask(session);
      const q = await t.ask(session);
      await t.answer(q.id);
      const other = await t.open();
      await t.ask(session, { id: q.id });
      await expect(t.ask(session)).rejects.toEqual(refused('busy'));
      // An id that is another reading's
      await expect(t.ask(session, { id: other.id })).rejects.toEqual(gone);

      await t.add(q.id, 0);
      await t.service.start(t.user, q.id);
      await t.worker.idle();
      await t.service.applied(t.user, q.id);
      await expect(t.ask(session)).rejects.toMatchObject({
        reason: 'user',
        retryAfterSeconds: expect.any(Number) as number,
      });
      expect(t.notify).toHaveBeenCalledTimes(6);

      await expect(
        t.process(null).service.ask(t.user, session, {
          id: randomUUID(),
          noteId: t.noteId,
          translationId: 'WEB',
          locale: 'da',
        }),
      ).rejects.toEqual(refused('unavailable'));
    });

    it('ends when consent is withdrawn', async () => {
      const t = await make();
      const session = await t.desk();
      const { id } = await t.ask(session);
      await t.service.withdrawConsent(t.user);
      expect(await t.service.waiting(t.user)).toEqual([]);
      await expect(t.ask(session, { id })).rejects.toEqual(
        refused('consent_required'),
      );
    });

    it("is not found by anyone else, or for someone else's note", async () => {
      const t = await make();
      await t.service.consent(t.other, CONSENT_VERSION);
      const { id } = await t.ask(await t.desk());
      const session = randomUUID();
      const theirs = randomUUID();
      await t.addSession(session, t.other);
      await t.addNote(theirs, t.other);
      const s = t.service;
      const data = { translationId: 'WEB', locale: 'da' as const };
      const tries = [
        () => s.request(t.other, id),
        () => s.phone(t.other, id, 'open'),
        () => s.cancel(t.other, id),
        () => t.answer(id, t.other),
        () => s.ask(t.other, session, { ...data, id, noteId: theirs }),
        () =>
          s.ask(t.other, session, {
            ...data,
            id: randomUUID(),
            noteId: t.noteId,
          }),
      ];
      for (const attempt of tries)
        await expect(attempt()).rejects.toEqual(gone);
      expect(await s.waiting(t.other)).toEqual([]);
      expect(await s.waiting(t.user)).toHaveLength(1);
      await t.store.deleteAllFor(t.user);
      await expect(s.request(t.user, id)).rejects.toEqual(gone);
    });

    it('is deleted a day after it ran out', async () => {
      const t = await make();
      const { id, expiresAt } = await t.ask(await t.desk());
      const day = Date.parse(expiresAt) + 86_400_000;
      await purgePaper(t.store, day);
      expect((await t.service.request(t.user, id)).id).toBe(id);
      await purgePaper(t.store, day + 1);
      await expect(t.service.request(t.user, id)).rejects.toEqual(gone);
    });
  });

  it('fails the page that makes a note too long', async () => {
    const t = await make({
      answers: [() => text('a'.repeat(60_000)), () => text('b'.repeat(60_000))],
    });
    const { id, pages } = await t.started(2);
    await t.worker.idle();
    const r = await t.service.get(t.user, id);
    expect(r.status).toBe('attention');
    expect(r.pages.map((p) => [p.id, p.errorCode])).toEqual([
      [pages[0], null],
      [pages[1], 'too_long'],
    ]);
  });
});
