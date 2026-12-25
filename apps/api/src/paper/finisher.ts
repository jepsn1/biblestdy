import { describeError, errorCode } from '../http/describe-error';
import type { ReadingRow, PaperStore, UserPaper } from './paper.store';
import { composeNote, type ComposeInput } from './compose';

/** A translation id → how to read references for it; null = unknown. */
export type TranslationOf = (id: string) => Promise<ComposeInput['reading']>;

interface Logger {
  error(message: string): void;
}

/**
 * Draws the conclusion once every page of a reading has settled: a saved note
 * ('new'), text waiting to be inserted ('insert'), or a stop where the person
 * has to choose ('attention'). Safe to call at any time, from any process.
 */
export class PaperFinisher {
  constructor(
    private readonly store: PaperStore,
    private readonly translationOf: TranslationOf,
    private readonly now: () => number,
    private readonly log: Logger,
  ) {}

  async finish(userId: string, readingId: string): Promise<void> {
    const row = await this.store.view(userId, (p) => p.reading(readingId));
    if (!row) return;
    // Looked up before the lock: it may take a request
    const reading = await this.translationOf(row.translationId);
    try {
      await this.store.forUser(userId, (paper) =>
        this.conclude(paper, readingId, reading),
      );
    } catch (err) {
      // Text the database can't hold will not fit the next time either: the
      // person chooses, instead of waiting for ever
      if (!errorCode(err)?.startsWith('22')) throw err;
      this.log.error(`reading ${readingId}: ${describeError(err)}`);
      await this.store.forUser(userId, (paper) =>
        this.giveUp(paper, readingId),
      );
    }
  }

  /** Its pages can be read again, or skipped. */
  private async giveUp(paper: UserPaper, readingId: string): Promise<void> {
    const r = await paper.reading(readingId);
    if (r?.status !== 'reading' && r?.status !== 'attention') return;
    const pages = await paper.pages([r.id]);
    const read = pages.filter((p) => p.state === 'read').map((p) => p.id);
    await paper.setPages(read, 'failed', 'service');
    await paper.updateReading(r.id, {
      status: 'attention',
      updatedAt: new Date(this.now()),
    });
  }

  private async conclude(
    paper: UserPaper,
    readingId: string,
    reading: ComposeInput['reading'],
  ): Promise<void> {
    const r = await paper.reading(readingId);
    if (!r || (r.status !== 'reading' && r.status !== 'attention')) return;
    const pages = await paper.pages([r.id]);
    if (pages.some((p) => p.state === 'queued' || p.state === 'reading')) {
      return;
    }
    const updatedAt = new Date(this.now());
    const stop = () =>
      paper.updateReading(r.id, { status: 'attention', updatedAt });
    const read = pages.filter((p) => p.state === 'read');
    if (
      read.length === 0 ||
      pages.some((p) => p.state === 'failed' || p.state === 'uploaded')
    ) {
      return stop();
    }
    const results = await paper.results(r.id);
    const composed = this.compose(r, {
      pages: read.map((p) => ({ id: p.id, page: results.get(p.id)! })),
      target: r.target,
      place: r.place,
      locale: r.locale,
      reading,
    });
    if (!composed.ok) {
      const { failed, code } = composed;
      await paper.setPages(failed, 'failed', code);
      return stop();
    }
    const { title, markdown, about, checks, ...facts } = composed.note;
    if (r.target === 'insert') {
      return paper.updateReading(r.id, {
        status: 'ready',
        result: { title, markdown, checks },
        ...facts,
        updatedAt,
      });
    }
    await paper.insertNote({ id: r.id, title, body: markdown, about });
    await paper.updateReading(r.id, {
      status: 'done',
      noteId: r.id,
      checks,
      ...facts,
      updatedAt,
    });
    await paper.forgetResults(r.id);
  }

  private compose(r: ReadingRow, input: ComposeInput) {
    try {
      const result = composeNote(input);
      if (result.ok) return result;
      return {
        ok: false as const,
        failed: [result.tooLongAt],
        code: 'too_long' as const,
      };
    } catch (err) {
      // A page we can't make text of must not be tried again every sweep.
      // The message could quote the page, so only its kind is logged
      const kind = err instanceof Error ? err.name : 'unknown';
      this.log.error(`reading ${r.id} could not be put together: ${kind}`);
      return {
        ok: false as const,
        failed: input.pages.map((p) => p.id),
        code: 'service' as const,
      };
    }
  }
}
