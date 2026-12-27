import type { NewScanRequest, PaperReading, ScanRequest } from "@biblestdy/shared";
import { askedById, askedFor, askedHere, dropAsked, keepAsked, patchAsked } from "./asked";
import type { MarkedPlace } from "./contracts";
import { problemOf } from "./paper-api";
import { isOver, latestReading, type PhoneAsk } from "./pill-state";

/**
 * The computer asks the phone for pages (docs/phone-scan-spec.md): one request
 * per note, asked about every two seconds while the page is visible, for as
 * long as someone may still scan for it. Outside React: it goes on while its
 * note is closed. What it touches is handed in, for the tests.
 */
export interface AskDeps {
  api: {
    ask(to: Pick<NewScanRequest, "id" | "noteId">): Promise<ScanRequest>;
    get(id: string): Promise<ScanRequest>;
    cancel(id: string): Promise<void>;
  };
  now(): number;
  uuid(): string;
  /** Someone may be looking at this tab. */
  visible(): boolean;
  later(fn: () => void, ms: number): void;
  readings: {
    all(): readonly PaperReading[];
    /** As just heard; the list's own asking starts with it. */
    put(reading: PaperReading): void;
    drop(id: string): void;
    refetch(): void;
  };
  /** Nobody waits for pages for this note any more. */
  ended(noteId: string): void;
  /** The yes to reading pages is missing after all: asked for, then `go`. */
  consent(noteId: string, go: () => void): void;
}

const BEAT_MS = 2000;
const CANCEL_TRIES = 5;

export type Wish = { noteId: string; place: MarkedPlace | null; replaces?: string };

export function phoneAsks(d: AskDeps) {
  let asks: readonly PhoneAsk[] = askedHere().map((a) => ({ ...a, asking: false, request: null, problem: null, opened: false }));
  const listeners = new Set<() => void>();
  let beating = false;
  /** What was last wished for each note, for "Try again". */
  const wishes = new Map<string, Wish>();
  /** What was pressed and didn't work, for the same button. */
  const failedActs = new Map<string, () => Promise<void>>();

  const set = (next: readonly PhoneAsk[]) => {
    asks = next;
    listeners.forEach((l) => l());
    beat();
  };
  const of = (id: string) => asks.find((a) => a.id === id);
  const patch = (id: string, change: Partial<PhoneAsk>) => of(id) && set(asks.map((a) => (a.id === id ? { ...a, ...change } : a)));

  function end(id: string) {
    const ask = of(id);
    dropAsked(id);
    failedActs.delete(id);
    if (!ask) return;
    set(asks.filter((a) => a.id !== id));
    d.ended(ask.noteId);
  }

  function heard(id: string, request: ScanRequest) {
    const ask = of(id);
    if (!ask || ask.asking) return;
    const reading = request.reading;
    // (Whatever failed on the way is over once there is an answer)
    const passing = ask.problem === "offline" || ask.problem === "service" || ask.problem === "gone";
    if (passing) failedActs.delete(id);
    const next = { ...ask, request, problem: passing ? null : ask.problem, opened: ask.opened || request.phoneOpen || !!reading };
    if (reading && (reading.status !== "collecting" || d.readings.all().some((r) => r.id === id))) d.readings.put(reading);
    if (isOver(next, latestReading(next, d.readings.all()), d.now())) {
      end(id);
      // Pages that were sent and never read are the note's own row's now
      if (reading) d.readings.refetch();
    } else patch(id, next);
  }

  async function look(id: string) {
    try {
      heard(id, await d.api.get(id));
    } catch (e) {
      if (problemOf(e) !== "gone" || !of(id) || of(id)!.asking) return; // asked again with the next beat
      end(id); // put in, cancelled or let go of elsewhere
      d.readings.refetch();
    }
  }

  /** While its page is read, the list of readings asks. */
  const quiet = (a: PhoneAsk) => {
    const listed = d.readings.all().find((r) => r.id === a.id)?.status;
    return a.asking || (!a.request && !!a.problem) || listed === "reading" || listed === "ready";
  };
  function beat() {
    if (beating || !asks.length) return;
    beating = true;
    d.later(() => {
      beating = false;
      if (d.visible()) for (const a of asks) if (!quiet(a)) void look(a.id);
      beat();
    }, BEAT_MS);
  }
  beat();

  async function ask({ noteId, place, replaces }: Wish): Promise<void> {
    const had = asks.find((a) => a.noteId === noteId);
    if (had?.asking) return;
    const reading = had && latestReading(had, d.readings.all());
    // Being read already: this very page is on its way
    if (reading && (reading.status === "reading" || reading.status === "ready")) return;
    const id = had?.id ?? d.uuid();
    const kept = replaces ?? askedFor(noteId)?.replaces;
    const askedAt = d.now();
    wishes.set(noteId, { noteId, place, ...(kept && { replaces: kept }) });
    // Before anything else: a blank note that waits is not thrown away
    keepAsked({ id, noteId, askedAt, place, ...(kept && { replaces: kept }) });
    set([...asks.filter((a) => a.noteId !== noteId), { id, noteId, askedAt, asking: true, request: had?.request ?? null, problem: null, opened: false }]);
    try {
      const request = await d.api.ask({ id, noteId });
      if (!of(id)) return void cancelled(id); // given up while it was on its way
      patchAsked(id, { askedAt: d.now() });
      patch(id, { asking: false, askedAt: d.now() });
      heard(id, request);
      // The newest wins: those the server let go of
      for (const other of asks) if (other.id !== id && !quiet(other)) void look(other.id);
    } catch (e) {
      const problem = problemOf(e);
      if (!of(id)) return;
      if (problem === "consent_required") {
        const again = askedById(id)?.place ?? place;
        dropAsked(id);
        set(asks.filter((a) => a.id !== id));
        return d.consent(noteId, () => void ask({ noteId, place: again, ...(kept && { replaces: kept }) }));
      }
      if (problem === "busy" && had?.request) {
        // Its page came in this moment
        patch(id, { asking: false });
        return void look(id);
      }
      // Never asked: a reload has nothing to wait for
      if (!had?.request) dropAsked(id);
      patch(id, { asking: false, problem });
      if (!had?.request) d.ended(noteId);
    }
  }

  function cancelled(id: string, tries = CANCEL_TRIES) {
    void d.api.cancel(id).then(
      () => d.readings.refetch(),
      (e: unknown) => {
        if (problemOf(e) === "gone") return d.readings.refetch();
        if (tries > 1) d.later(() => cancelled(id, tries - 1), 3000);
        else console.error("[scan request cancel]", e);
      },
    );
  }

  async function act(id: string, what: () => Promise<void>): Promise<void> {
    failedActs.delete(id);
    try {
      await what();
      patch(id, { problem: null });
    } catch (e) {
      const problem = problemOf(e);
      if (problem !== "gone") {
        failedActs.set(id, what);
        return void patch(id, { problem });
      }
    }
    await look(id);
  }

  return {
    all: () => asks,
    subscribe(l: () => void) {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    ask,
    /** After a problem: the same again, where it was to go. */
    again(noteId: string): void {
      const id = asks.find((a) => a.noteId === noteId)?.id;
      const failed = id && failedActs.get(id);
      if (failed) return void act(id, failed);
      const last = askedFor(noteId) ?? wishes.get(noteId);
      void ask({ noteId, place: last?.place ?? null, replaces: last?.replaces });
    },
    /** Its note is closed: what never reached the server is not kept. */
    left(noteId: string): void {
      const a = asks.find((x) => x.noteId === noteId);
      if (a?.problem && !a.request) end(a.id);
    },
    /** The person doesn't want it any more: pages, photos and all. */
    cancel(id: string): void {
      const asked = of(id)?.request || of(id)?.asking;
      end(id);
      d.readings.drop(id);
      if (asked) cancelled(id);
    },
    /** Its page is in the text, or somebody else's to put in. */
    settled: end,
    /** Something done about one of its pages; the answer is asked for. */
    act,
    /** The tab is looked at again. */
    seen(): void {
      if (!asks.length) return;
      d.readings.refetch();
      for (const a of asks) if (!a.asking && a.request) void look(a.id);
    },
    /** Someone else is signed in. */
    reset(): void {
      set(askedHere().map((a) => ({ ...a, asking: false, request: null, problem: null, opened: false })));
    },
  };
}
