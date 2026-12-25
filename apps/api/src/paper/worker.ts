import { randomUUID } from 'node:crypto';
import type { PaperFinisher } from './finisher';
import { costMicros, dayStart, monthStart, type PaperLimits } from './limits';
import type { Budget, ClaimedPage, PaperStore } from './paper.store';
import type { PaperReader, ReadOutcome } from './reader';

/** Pages read at the same time by one process. */
const LANES = 2;
const HEARTBEAT_MS = 10_000;
/** Silent this long = the process reading it is gone. */
const SILENT_MS = 60_000;
/** Pages can also be queued by another process on the same database. */
const LOOK_MS = 5_000;
/** The pause before the one automatic retry, and the longest we wait when the
 * service names its own. */
const RETRY_MS = 2_000;
const MAX_RETRY_MS = 20_000;

interface Logger {
  log(message: string): void;
  warn(message: string): void;
  error(message: string): void;
}

export interface WorkerDeps {
  store: PaperStore;
  /** null = this process reads nothing; it still clears up after others. */
  reader: PaperReader | null;
  finisher: PaperFinisher;
  limits: PaperLimits;
  now?: () => number;
  log: Logger;
  /** The pause before a retry; shorter in tests. */
  retryMs?: number;
}

/**
 * Reads queued pages, two at a time, inside the API process. The queue is in
 * the database, so several processes can share it and a restart loses nothing
 * but the pages being read, which are marked and never paid for again unasked.
 */
export class PaperWorker {
  private readonly id = randomUUID();
  private readonly running = new Map<
    string,
    { page: ClaimedPage; stop: AbortController }
  >();
  private readonly lanes = new Set<Promise<void>>();
  private readonly timers: NodeJS.Timeout[] = [];
  private asked = false;
  private stopped = false;

  constructor(private readonly deps: WorkerDeps) {}

  private now() {
    return this.deps.now?.() ?? Date.now();
  }

  start(): void {
    const every = (ms: number, job: () => Promise<void>) => {
      const run = () =>
        void job().catch((err) => this.deps.log.error(describe(err)));
      this.timers.push(setInterval(run, ms).unref());
    };
    every(LOOK_MS, async () => {
      this.kick();
      await this.sweep();
    });
    every(HEARTBEAT_MS, () => this.beat());
  }

  /** Stops reading; its pages are failed, to be asked for again. */
  async stop(): Promise<void> {
    this.stopped = true;
    this.timers.forEach((t) => clearInterval(t));
    this.running.forEach((r) => r.stop.abort());
    await this.idle();
  }

  /** There may be pages to read. */
  kick(): void {
    this.asked = true;
    while (this.deps.reader && !this.stopped && this.lanes.size < LANES) {
      const lane: Promise<void> = this.lane(this.deps.reader)
        .catch((err) => this.deps.log.error(describe(err)))
        .finally(() => this.lanes.delete(lane));
      this.lanes.add(lane);
    }
  }

  /** Resolves when nothing is being read here. */
  async idle(): Promise<void> {
    while (this.lanes.size > 0) await Promise.all(this.lanes);
  }

  /** Stops reading these pages: they were cancelled. */
  abort(pageIds: string[]): void {
    pageIds.forEach((id) => this.running.get(id)?.stop.abort());
  }

  /** Says this process is alive, and lets go of pages it no longer holds:
   * cancelled through another process, or deleted. */
  async beat(): Promise<void> {
    const held = [...this.running.keys()];
    if (held.length === 0) return;
    const ours = await this.deps.store.heartbeat(this.id, new Date(this.now()));
    this.abort(held.filter((id) => !ours.includes(id)));
  }

  /** Clears up after processes that went away. */
  async sweep(): Promise<void> {
    const left = await this.deps.store.sweep(new Date(this.now() - SILENT_MS));
    for (const { userId, readingId } of left) {
      await this.deps.finisher.finish(userId, readingId);
    }
  }

  private async lane(reader: PaperReader): Promise<void> {
    do {
      this.asked = false;
      for (;;) {
        if (this.stopped) return;
        const page = await this.deps.store.claim(
          this.id,
          reader.kind,
          new Date(this.now()),
        );
        if (!page) break;
        await this.read(reader, page);
      }
      // Asked again while the last look came back empty
    } while (this.asked);
  }

  private async read(reader: PaperReader, page: ClaimedPage): Promise<void> {
    const { store, finisher, log } = this.deps;
    const stop = new AbortController();
    this.running.set(page.id, { page, stop });
    try {
      const outcome = await this.attempts(reader, page, stop.signal);
      if (stop.signal.aborted && !this.stopped) return;
      const settled = await store.settle(
        this.id,
        page.id,
        this.stopped && stop.signal.aborted
          ? { state: 'failed', errorCode: 'interrupted' }
          : outcome.ok
            ? { state: 'read', page: outcome.page }
            : { state: 'failed', errorCode: outcome.code },
      );
      if (settled) await finisher.finish(page.userId, page.readingId);
    } catch (err) {
      // Left as it is: without a heartbeat it is failed within a minute
      log.error(describe(err));
    } finally {
      this.running.delete(page.id);
    }
  }

  /** One attempt, and at most one more, each with its own reservation. */
  private async attempts(
    reader: PaperReader,
    page: ClaimedPage,
    signal: AbortSignal,
  ): Promise<ReadOutcome> {
    const first = await this.attempt(reader, page, signal);
    if (first.ok || !first.retryable || signal.aborted) return first;
    const pause = first.retryAfterMs ?? this.deps.retryMs ?? RETRY_MS;
    if (pause > MAX_RETRY_MS) return first;
    await sleep(pause, signal);
    return signal.aborted ? first : this.attempt(reader, page, signal);
  }

  private async attempt(
    reader: PaperReader,
    page: ClaimedPage,
    signal: AbortSignal,
  ): Promise<ReadOutcome> {
    const { store, log, limits } = this.deps;
    const began = this.now();
    const usageId = await store.reserve(
      page.userId,
      reader.reserveMicros,
      budgetAt(began, limits),
      new Date(began),
    );
    if (!usageId) {
      log.warn('budget reached: a page was not read');
      return { ok: false, code: 'budget', retryable: false };
    }
    if (signal.aborted) {
      // Cancelled meanwhile: nothing is sent, so nothing is held back
      await store.settleUsage(usageId, { outcome: 'unsent', costMicros: 0 });
      return { ok: false, code: 'service', retryable: false };
    }
    const outcome = await reader
      .read(
        {
          jpeg: page.jpeg,
          index: page.index,
          ...(page.fixture && { fixture: page.fixture }),
        },
        signal,
      )
      .catch((err): ReadOutcome => {
        log.error(describe(err));
        return { ok: false, code: 'service', retryable: false };
      });
    const { usage } = outcome;
    const result = signal.aborted
      ? 'aborted'
      : outcome.ok
        ? 'read'
        : outcome.code;
    await store.settleUsage(usageId, {
      outcome: result,
      ...(usage && {
        tokensIn: usage.tokensIn,
        tokensOut: usage.tokensOut,
        // The fake reader's tokens cost nothing
        costMicros: reader.reserveMicros === 0 ? 0 : costMicros(usage),
      }),
    });
    log.log(
      `${reader.kind}: ${result}, ${usage?.tokensIn ?? '?'} in, ${usage?.tokensOut ?? '?'} out, ${this.now() - began} ms`,
    );
    return outcome;
  }
}

export const budgetAt = (now: number, limits: PaperLimits): Budget => ({
  dayStart: new Date(dayStart(now)),
  monthStart: new Date(monthStart(now)),
  dayMicros: limits.dayMicros,
  monthMicros: limits.monthMicros,
});

/** An error's kind and code only: its message can quote what was written. */
function describe(err: unknown): string {
  if (!(err instanceof Error)) return 'unknown error';
  const cause = err.cause as { code?: string } | undefined;
  const code = (err as { code?: string }).code ?? cause?.code;
  return code ? `${err.name} ${code}` : err.name;
}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted) return resolve();
    const end = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', end);
      resolve();
    };
    const timer = setTimeout(end, ms);
    signal.addEventListener('abort', end);
  });
}
