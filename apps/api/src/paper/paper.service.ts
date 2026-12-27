import { NotFoundException } from '@nestjs/common';
import {
  PAPER_MAX_BYTES,
  PAPER_MAX_PAGES,
  PAPER_THUMB_EDGE,
  PAPER_THUMB_MAX_BYTES,
  paperSizeFits,
  SCAN_REQUEST_MS,
  type NewPaperReading,
  type NewScanRequest,
  type PaperDetails,
  type PaperReading,
  type PaperStatus,
  type PhoneScanState,
  type ScanRequest,
} from '@biblestdy/shared';
import { describeError } from '../http/describe-error';
import { msUntilCopenhagenMidnight } from '../reading-quota/policy';
import type { PaperFinisher } from './finisher';
import { cleanJpeg } from './jpeg';
import { dayStart, UNFINISHED_MS, type PaperLimits } from './limits';
import type {
  PageRow,
  PaperStore,
  ReadingRow,
  RequestRow,
  UserPaper,
} from './paper.store';
import type { PaperReader } from './reader';
import { PaperRefused } from './refusal';
import { noNotifier, type ScanNotifier } from './scan-notifier';
import { budgetAt, type PaperWorker } from './worker';

/** The consent wording asked for now: raise it when that text changes in a
 * way people must agree to again. */
export const CONSENT_VERSION = 1;

/** How long the phone's view counts as open after it last said so: it repeats
 * `open` every 10 s, but its timers may stop behind the camera. */
const PHONE_MS = { open: 30_000, camera: 5 * 60_000 };

interface Logger {
  warn(message: string): void;
}

export interface PaperServiceDeps {
  store: PaperStore;
  /** null = paper is off: nothing new, but what is saved stays reachable. */
  reader: PaperReader | null;
  worker: Pick<PaperWorker, 'kick' | 'abort'>;
  finisher: PaperFinisher;
  limits: PaperLimits;
  /** Left out: no phone is notified. */
  notifier?: ScanNotifier;
  now?: () => number;
  log: Logger;
}

/**
 * Photos of handwritten pages, from upload to the note they became. A reading
 * collects 1–6 pages, is started once, and ends as a saved note or as text the
 * client inserts; the photos and open questions stay with the note.
 */
export class PaperService {
  constructor(private readonly deps: PaperServiceDeps) {}

  private get store() {
    return this.deps.store;
  }

  private get notifier() {
    return this.deps.notifier ?? noNotifier;
  }

  private now() {
    return this.deps.now?.() ?? Date.now();
  }

  // ---- status and consent ------------------------------------------------

  status(userId: string): Promise<PaperStatus> {
    const { reader } = this.deps;
    return this.store.view(userId, async (paper) => ({
      available: reader !== null,
      sample: reader?.kind === 'fake',
      consentVersion: CONSENT_VERSION,
      consented: (await paper.consent()) === CONSENT_VERSION,
      pagesLeft: await this.pagesLeft(paper),
      notifies: this.notifier.enabled,
    }));
  }

  /** `version` = the wording the person saw. An older one is no consent. */
  async consent(userId: string, version: number) {
    if (version !== CONSENT_VERSION) throw new PaperRefused('consent_required');
    await this.store.forUser(userId, (paper) =>
      paper.setConsent(version, new Date(this.now())),
    );
    return this.status(userId);
  }

  /** Nothing more is sent: running calls stop and waiting pages go back to
   * being just uploaded. Saved photos stay. A phone is no longer asked for
   * pages it couldn't send. */
  async withdrawConsent(userId: string): Promise<PaperStatus> {
    const stopped = await this.store.forUser(userId, async (paper) => {
      await paper.setConsent(null, new Date(this.now()));
      const ids: string[] = [];
      for (const r of await paper.openReadings()) {
        if (r.status !== 'reading') continue;
        ids.push(...(await paper.pages([r.id])).filter(inWork).map(idOf));
        await this.touch(paper, r.id, { status: 'collecting' });
      }
      await paper.setPages(ids, 'uploaded');
      for (const q of await paper.requests()) {
        if (!(await paper.reading(q.id))) await paper.deleteRequest(q.id);
      }
      return ids;
    });
    this.deps.worker.abort(stopped);
    return this.status(userId);
  }

  /** Whether a photo may be uploaded at all, asked before its bytes are
   * read. */
  async mayUpload(userId: string): Promise<void> {
    await this.store.view(userId, (paper) => this.ready(paper));
  }

  // ---- readings ------------------------------------------------------------

  /** Repeating it returns the reading that is there. */
  create(userId: string, given: NewPaperReading): Promise<PaperReading> {
    return this.store.forUser(userId, async (paper) => {
      const existing = await paper.reading(given.id);
      if (existing) return this.wire(paper, existing);
      const reader = await this.ready(paper);
      const data = given.asked ? await this.asAsked(paper, given.id) : given;
      const noteId = data.target === 'insert' ? (data.noteId ?? null) : null;
      if (
        data.target === 'insert' &&
        (!noteId || (await paper.noteState(noteId)) !== 'live')
      ) {
        throw new NotFoundException();
      }
      const open = await paper.openReadings();
      if (open.length >= this.deps.limits.openReadings) {
        throw new PaperRefused('busy');
      }
      const made = await paper.insertReading(
        {
          id: data.id,
          noteId,
          target: data.target,
          readerKind: reader.kind,
          place: data.place ?? null,
          translationId: data.translationId,
          locale: data.locale,
          asked: data.asked ?? false,
        },
        new Date(this.now()),
      );
      if (!made) throw new NotFoundException();
      return this.reload(paper, data.id);
    });
  }

  /** The reading a request is for, as the computer asked for it. One that ran
   * out still counts: a phone that was offline can finish. */
  private async asAsked(
    paper: UserPaper,
    id: string,
  ): Promise<NewPaperReading> {
    const { noteId, translationId, locale } = await this.foundRequest(
      paper,
      id,
    );
    // Without it, "v. 16" on the page has no chapter
    const place = (await paper.noteAbout(noteId)) ?? undefined;
    return {
      id,
      target: 'insert',
      noteId,
      place,
      translationId,
      locale,
      asked: true,
    };
  }

  list(userId: string): Promise<PaperReading[]> {
    return this.store.view(userId, async (paper) => {
      const out: PaperReading[] = [];
      for (const r of await paper.openReadings()) {
        out.push(await this.wire(paper, r));
      }
      return out;
    });
  }

  get(userId: string, id: string): Promise<PaperReading> {
    return this.store.view(userId, (paper) => this.reload(paper, id));
  }

  /** Cancels or discards one, photos included. A saved note's stays, and so
   * does the request it answers: the computer goes on waiting. */
  async discard(userId: string, id: string): Promise<void> {
    const pages = await this.store.forUser(userId, async (paper) => {
      const r = await this.found(paper, id);
      if (r.status === 'done') throw new PaperRefused('busy');
      const ids = (await paper.pages([id])).map(idOf);
      await paper.deleteReading(id);
      return ids;
    });
    this.deps.worker.abort(pages);
  }

  /** The text is in the saved note: its photos and checks belong to that note
   * now, and our copy of the text goes. */
  applied(userId: string, id: string): Promise<PaperReading> {
    return this.store.forUser(userId, async (paper) => {
      const r = await this.found(paper, id);
      if (r.status === 'done') return this.wire(paper, r);
      if (r.status !== 'ready' || !r.result) throw new PaperRefused('busy');
      await this.touch(paper, id, {
        status: 'done',
        checks: r.result.checks,
        result: null,
      });
      await paper.forgetResults(id);
      await paper.deleteRequest(id);
      return this.reload(paper, id);
    });
  }

  // ---- pages from the phone, for the computer --------------------------------

  /** A computer asks the user's phone for pages for this note. The same id
   * asks again; otherwise the newest wins, except over a phone at work. */
  async ask(
    userId: string,
    sessionId: string,
    data: NewScanRequest,
  ): Promise<ScanRequest> {
    const { id } = data;
    const asked = await this.store.forUser(userId, async (paper) => {
      await this.ready(paper);
      const old = await paper.request(id);
      const noteId = old?.noteId ?? data.noteId;
      if ((await paper.noteState(noteId)) !== 'live') {
        throw new NotFoundException();
      }
      const reading = await paper.reading(id);
      if (reading && (!reading.asked || reading.noteId !== noteId)) {
        throw new NotFoundException();
      }
      if (reading && !isOpen(reading)) throw new PaperRefused('busy');
      const others = (await paper.openReadings()).filter((r) => r.id !== id);
      if (others.length >= this.deps.limits.openReadings) {
        throw new PaperRefused('busy');
      }
      if ((await this.pagesLeft(paper)) === 0) throw this.dayUsed();

      const now = this.now();
      const row = {
        sessionId,
        translationId: data.translationId,
        locale: data.locale,
        askedAt: new Date(now),
        expiresAt: new Date(now + SCAN_REQUEST_MS),
      };
      if (old) await paper.updateRequest(id, { ...row, notified: 0 });
      else if (!(await paper.insertRequest({ id, noteId, ...row }))) {
        throw new NotFoundException();
      }
      for (const q of await paper.requests()) {
        if (q.id === id || this.phoneOpen(q)) continue;
        if (!(await paper.reading(q.id))) await paper.deleteRequest(q.id);
      }
      return { id, userId, sessionId, expiresAt: row.expiresAt };
    });
    // Saved first: the phone may look at once. And outside the lock, which
    // Apple's answer would hold
    const notified = await this.notifier.notify(asked).catch((err) => {
      this.deps.log.warn(`no phone was notified: ${describeError(err)}`);
      return 0;
    });
    return this.store.forUser(userId, async (paper) => {
      if (notified > 0) await paper.updateRequest(id, { notified });
      return this.wireRequest(paper, await this.foundRequest(paper, id));
    });
  }

  /** The requests a phone can answer now, newest first. */
  waiting(userId: string): Promise<ScanRequest[]> {
    return this.store.view(userId, async (paper) => {
      const out: ScanRequest[] = [];
      for (const q of await paper.requests()) {
        if (await this.isLive(paper, q)) {
          out.push(await this.wireRequest(paper, q));
        }
      }
      return out;
    });
  }

  /** One request, also after it ended: the computer follows its reading. */
  request(userId: string, id: string): Promise<ScanRequest> {
    return this.store.view(userId, async (paper) =>
      this.wireRequest(paper, await this.foundRequest(paper, id)),
    );
  }

  /** The phone says what its view is doing. Not found = it is over. */
  phone(
    userId: string,
    id: string,
    state: PhoneScanState,
  ): Promise<ScanRequest> {
    return this.store.forUser(userId, async (paper) => {
      const q = await this.foundRequest(paper, id);
      if (!(await this.isLive(paper, q))) throw new NotFoundException();
      const phoneUntil =
        state === 'closed' ? null : new Date(this.now() + PHONE_MS[state]);
      await paper.updateRequest(id, {
        phoneUntil,
        // It doesn't run out in the hands of someone scanning
        ...(phoneUntil &&
          phoneUntil > q.expiresAt && { expiresAt: phoneUntil }),
      });
      return this.wireRequest(paper, await this.foundRequest(paper, id));
    });
  }

  /** The computer no longer waits: the pages go, too. Also for a reading whose
   * request is gone already. */
  async cancel(userId: string, id: string): Promise<void> {
    const pages = await this.store.forUser(userId, async (paper) => {
      const reading = await paper.reading(id);
      const unfinished = reading?.asked && reading.status !== 'done';
      if (!unfinished) await this.foundRequest(paper, id);
      const ids = unfinished ? (await paper.pages([id])).map(idOf) : [];
      if (unfinished) await paper.deleteReading(id);
      await paper.deleteRequest(id);
      return ids;
    });
    this.deps.worker.abort(pages);
  }

  private async foundRequest(
    paper: UserPaper,
    id: string,
  ): Promise<RequestRow> {
    const q = await paper.request(id);
    if (!q) throw new NotFoundException();
    return q;
  }

  private phoneOpen(q: RequestRow): boolean {
    return q.phoneUntil !== null && this.now() < q.phoneUntil.getTime();
  }

  /** Whether the phone can still send pages for it. */
  private async isLive(paper: UserPaper, q: RequestRow): Promise<boolean> {
    if (this.now() >= q.expiresAt.getTime()) return false;
    if ((await paper.noteState(q.noteId)) !== 'live') return false;
    const reading = await paper.reading(q.id);
    return !reading || isOpen(reading);
  }

  private async wireRequest(
    paper: UserPaper,
    q: RequestRow,
  ): Promise<ScanRequest> {
    const reading = await paper.reading(q.id);
    return {
      id: q.id,
      noteId: q.noteId,
      translationId: q.translationId,
      locale: q.locale,
      askedAt: q.askedAt.toISOString(),
      expiresAt: q.expiresAt.toISOString(),
      phoneOpen: this.phoneOpen(q),
      notified: q.notified,
      reading: reading && (await this.wire(paper, reading)),
    };
  }

  // ---- pages -----------------------------------------------------------------

  /** Adds a photo, or replaces one that isn't being read or read already. */
  async putPage(
    userId: string,
    readingId: string,
    photo: {
      id: string;
      position: number;
      bytes: Buffer;
      /** A small copy; one that isn't is left out. */
      thumb?: Buffer;
      fixture?: string;
    },
  ): Promise<PaperReading> {
    if (photo.bytes.length > PAPER_MAX_BYTES) throw new PaperRefused('too_big');
    const jpeg = cleanJpeg(photo.bytes);
    if (!jpeg) throw new PaperRefused('not_jpeg');
    if (!paperSizeFits(jpeg.width, jpeg.height)) {
      throw new PaperRefused('too_big');
    }
    const thumb = photo.thumb && smallCopy(photo.thumb);
    const { limits, log } = this.deps;
    return this.store.forUser(userId, async (paper) => {
      const reader = await this.ready(paper);
      const r = await this.found(paper, readingId);
      if (!isOpen(r)) throw new PaperRefused('busy');
      const pages = await paper.pages([readingId]);
      const old = pages.find((p) => p.id === photo.id);
      if (old ? isTaken(old) : pages.length >= PAPER_MAX_PAGES) {
        throw new PaperRefused('busy');
      }
      const used = await paper.storage();
      if (used.bytes + jpeg.data.length > limits.storageBytes) {
        log.warn('storage is full: a photo was refused');
        throw new PaperRefused('storage');
      }
      if (!old && used.photos >= limits.photosPerUser) {
        log.warn('a user has the most photos allowed: a photo was refused');
        throw new PaperRefused('photos_full');
      }
      const put = await paper.putPage(
        {
          id: photo.id,
          readingId,
          position: photo.position,
          ...jpeg,
          ...(thumb && { thumb }),
          ...(reader.kind === 'fake' &&
            photo.fixture && { fixture: photo.fixture }),
        },
        new Date(this.now()),
      );
      if (!put) throw new NotFoundException();
      await this.touch(paper, readingId);
      if (r.asked) {
        await paper.updateRequest(readingId, {
          expiresAt: new Date(this.now() + SCAN_REQUEST_MS),
        });
      }
      return this.reload(paper, readingId);
    });
  }

  async removePage(
    userId: string,
    readingId: string,
    pageId: string,
  ): Promise<PaperReading> {
    return this.settlePage(
      userId,
      readingId,
      async (paper, r, page) => {
        // Gone already: a repeated request
        if (!page) return;
        if (!isOpen(r) || inWork(page)) throw new PaperRefused('busy');
        await paper.deletePage(page.id);
      },
      pageId,
    );
  }

  /** Goes on without a page that couldn't be read. */
  async skip(
    userId: string,
    readingId: string,
    pageId: string,
  ): Promise<PaperReading> {
    return this.settlePage(
      userId,
      readingId,
      async (paper, r, page) => {
        if (!page) throw new NotFoundException();
        if (page.state === 'skipped') return;
        if (
          (r.status !== 'attention' && r.status !== 'reading') ||
          isTaken(page)
        ) {
          throw new PaperRefused('busy');
        }
        await paper.setPages([page.id], 'skipped');
      },
      pageId,
    );
  }

  /** Changes one page, then sees whether the reading can be finished. */
  private async settlePage(
    userId: string,
    readingId: string,
    change: (
      paper: UserPaper,
      reading: ReadingRow,
      page: PageRow | undefined,
    ) => Promise<void>,
    pageId: string,
  ): Promise<PaperReading> {
    await this.store.forUser(userId, async (paper) => {
      const r = await this.found(paper, readingId);
      const pages = await paper.pages([readingId]);
      await change(
        paper,
        r,
        pages.find((p) => p.id === pageId),
      );
      await this.touch(paper, readingId);
    });
    await this.deps.finisher.finish(userId, readingId);
    return this.get(userId, readingId);
  }

  // ---- reading them ------------------------------------------------------------

  /** Reads every uploaded page. Repeating it changes nothing. */
  async start(userId: string, id: string): Promise<PaperReading> {
    return this.queue(userId, id, (r, pages) => {
      if (!isOpen(r)) return [];
      const waiting = pages.filter((p) => p.state === 'uploaded');
      if (waiting.length === 0 && r.status === 'collecting') {
        // All read before consent was withdrawn: only the finish is missing
        if (!pages.some((p) => p.state === 'read')) {
          throw new PaperRefused('busy');
        }
      }
      return waiting;
    });
  }

  /** Reads one page again: it failed, was retaken, or was skipped. */
  async retry(
    userId: string,
    id: string,
    pageId: string,
  ): Promise<PaperReading> {
    return this.queue(userId, id, (r, pages) => {
      const page = pages.find((p) => p.id === pageId);
      if (!page) throw new NotFoundException();
      if (inWork(page)) return [];
      if (
        page.state === 'read' ||
        // Nothing to read until another photo takes its place
        page.wiped ||
        (r.status !== 'attention' && r.status !== 'reading')
      ) {
        throw new PaperRefused('busy');
      }
      return [page];
    });
  }

  private async queue(
    userId: string,
    id: string,
    pick: (r: ReadingRow, pages: PageRow[]) => PageRow[],
  ): Promise<PaperReading> {
    const room = await this.store.fits(
      this.deps.reader?.reserveMicros ?? 0,
      budgetAt(this.now(), this.deps.limits),
    );
    const queued = await this.store.forUser(userId, async (paper) => {
      const r = await this.found(paper, id);
      const pages = await paper.pages([id]);
      const chosen = pick(r, pages);
      const finishes = chosen.length === 0 && r.status === 'collecting';
      if (chosen.length === 0 && !finishes) return false;
      const reader = await this.ready(paper);
      const others = await paper.openReadings();
      if (others.some((o) => o.id !== id && o.status === 'reading')) {
        throw new PaperRefused('busy');
      }
      // Pages read by the other kind of reader can't be mixed in
      if (
        r.readerKind !== reader.kind &&
        pages.some((p) => p.state === 'read' || inWork(p))
      ) {
        throw new PaperRefused('unavailable');
      }
      if (chosen.length > (await this.pagesLeft(paper))) {
        throw this.dayUsed();
      }
      if (chosen.length > 0 && !room) {
        this.deps.log.warn('budget reached: a reading was not started');
        throw new PaperRefused('budget');
      }
      await paper.setPages(chosen.map(idOf), 'queued');
      await this.touch(paper, id, {
        status: 'reading',
        readerKind: reader.kind,
      });
      return !finishes;
    });
    if (queued) this.deps.worker.kick();
    else await this.deps.finisher.finish(userId, id);
    return this.get(userId, id);
  }

  // ---- a note's paper ------------------------------------------------------------

  async details(userId: string, noteId: string): Promise<PaperDetails> {
    return this.store.view(userId, (paper) => this.detailsOf(paper, noteId));
  }

  /** Answers a check. */
  setCheck(
    userId: string,
    noteId: string,
    checkId: string,
    done: boolean,
  ): Promise<PaperDetails> {
    return this.store.forUser(userId, async (paper) => {
      const r = (await paper.readingsOfNote(noteId)).find((x) =>
        x.checks.some((c) => c.id === checkId),
      );
      if (!r) throw new NotFoundException();
      await paper.updateReading(r.id, {
        checks: r.checks.map((c) => (c.id === checkId ? { ...c, done } : c)),
      });
      return this.detailsOf(paper, noteId);
    });
  }

  private async detailsOf(
    paper: UserPaper,
    noteId: string,
  ): Promise<PaperDetails> {
    if (!(await paper.noteState(noteId))) throw new NotFoundException();
    const readings = await paper.readingsOfNote(noteId);
    const pages = await paper.pages(readings.map(idOf));
    return {
      photos: readings.flatMap((r) =>
        pages
          .filter((p) => p.readingId === r.id && !p.wiped)
          .map(({ id, width, height }) => ({ id, width, height })),
      ),
      checks: readings.flatMap((r) => r.checks),
      leftOut: [...new Set(readings.flatMap((r) => r.leftOut))],
      linked: readings.reduce((n, r) => n + r.linked, 0),
      renumbered: readings.some((r) => r.renumbered),
    };
  }

  async photo(
    userId: string,
    pageId: string,
    size: 'full' | 'thumb' = 'full',
  ): Promise<Buffer> {
    const data = await this.store.view(userId, (p) =>
      size === 'thumb' ? p.thumb(pageId) : p.photo(pageId),
    );
    if (!data?.length) throw new NotFoundException();
    return data;
  }

  /** Deletes a note's photo at once. The text and its checks stay. */
  async removePhoto(userId: string, pageId: string): Promise<void> {
    await this.store.forUser(userId, async (paper) => {
      const page = await paper.page(pageId);
      if (!page) throw new NotFoundException();
      const r = await paper.reading(page.readingId);
      if (r?.status !== 'done') throw new PaperRefused('busy');
      await paper.deletePage(pageId);
    });
  }

  // ---- shared by them ----------------------------------------------------------------

  /** Paper is on and the person agreed to it; the reader, or a refusal. */
  private async ready(paper: UserPaper): Promise<PaperReader> {
    const { reader } = this.deps;
    if (!reader) throw new PaperRefused('unavailable');
    if ((await paper.consent()) !== CONSENT_VERSION) {
      throw new PaperRefused('consent_required');
    }
    return reader;
  }

  private async pagesLeft(paper: UserPaper): Promise<number> {
    const taken = await paper.pagesTaken(new Date(dayStart(this.now())));
    return Math.max(0, this.deps.limits.pagesPerDay - taken);
  }

  /** The day's pages are used, until midnight. */
  private dayUsed(): PaperRefused {
    return new PaperRefused(
      'user',
      Math.ceil(msUntilCopenhagenMidnight(this.now()) / 1000),
    );
  }

  private async found(paper: UserPaper, id: string): Promise<ReadingRow> {
    const r = await paper.reading(id);
    if (!r) throw new NotFoundException();
    return r;
  }

  private touch(
    paper: UserPaper,
    id: string,
    patch: Parameters<UserPaper['updateReading']>[1] = {},
  ): Promise<void> {
    return paper.updateReading(id, {
      ...patch,
      updatedAt: new Date(this.now()),
    });
  }

  private async reload(paper: UserPaper, id: string): Promise<PaperReading> {
    return this.wire(paper, await this.found(paper, id));
  }

  private async wire(paper: UserPaper, r: ReadingRow): Promise<PaperReading> {
    const pages = await paper.pages([r.id]);
    const deleted =
      r.noteId !== null && (await paper.noteState(r.noteId)) === 'deleted';
    return {
      id: r.id,
      target: r.target,
      noteId: r.noteId,
      noteDeleted: deleted,
      status: r.status,
      sample: r.readerKind === 'fake',
      place: r.place,
      pages: pages.map(({ id, position, state, width, height, errorCode }) => ({
        id,
        position,
        state,
        width,
        height,
        errorCode,
      })),
      result:
        r.status === 'ready' && r.result
          ? { title: r.result.title, markdown: r.result.markdown }
          : null,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
      expiresAt: new Date(r.updatedAt.getTime() + UNFINISHED_MS).toISOString(),
      asked: r.asked,
    };
  }
}

/** A photo's small copy, cleaned as the photo is; null = not one. */
function smallCopy(bytes: Buffer): Buffer | null {
  if (bytes.length > PAPER_THUMB_MAX_BYTES) return null;
  const jpeg = cleanJpeg(bytes);
  return jpeg && Math.max(jpeg.width, jpeg.height) <= PAPER_THUMB_EDGE
    ? jpeg.data
    : null;
}

const idOf = (x: { id: string }) => x.id;

const inWork = (p: PageRow) => p.state === 'queued' || p.state === 'reading';

/** In work or read: not to be replaced or paid for twice. */
const isTaken = (p: PageRow) => inWork(p) || p.state === 'read';

/** Its pages can still be added, changed or taken away. */
const isOpen = (r: ReadingRow) =>
  r.status === 'collecting' || r.status === 'attention';
