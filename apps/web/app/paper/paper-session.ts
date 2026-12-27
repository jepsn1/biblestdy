import { PAPER_MAX_PAGES, type NewPaperReading, type PaperReading } from "@biblestdy/shared";
import type { HeldPages } from "./held-pages";
import { problemOf, type PaperApi } from "./paper-api";
import { UndecodableImage, type PreparedImage } from "./prepare-image";
import { emptySheet, sheetReducer, type SheetAction, type SheetPage, type SheetState } from "./sheet-state";

/**
 * One reading in the making: its photos are prepared, kept on the device and
 * sent at once, each on its own, in the order asked. Nothing here is lost
 * when a call fails: the page stays, `problem` says why, and `start` sends
 * what is missing before it asks for the reading.
 */
export interface PaperSession {
  getState(): SheetState;
  subscribe(listener: () => void): () => void;
  /** Photos in the order given, last or right behind the page `after`; those
   * beyond the limit are left out. The new pages' ids. */
  add(photos: (Blob | PreparedImage)[], after?: string | null): string[];
  retake(pageId: string, photo: Blob): void;
  /** A quarter turn clockwise. */
  turn(pageId: string): void;
  remove(pageId: string): void;
  show(pageId: string): void;
  /** Sends the photos that didn't get through. */
  resend(): void;
  /** Reads the pages; false = it couldn't start (see `problem`). */
  start(): Promise<boolean>;
  retryPage(pageId: string): Promise<void>;
  skipPage(pageId: string): Promise<void>;
  /** What the server says about it, from the polled list. */
  sync(reading: PaperReading): void;
  /** Deletes the reading and its photos everywhere; false = it couldn't. */
  discard(): Promise<boolean>;
  /** Stops a reading under way; its photos, to go on with in a new session
   * (a stopped reading can't be started again). null = it couldn't. */
  cancel(): Promise<PreparedImage[] | null>;
  clearProblem(): void;
  /** The sheet closed: what is kept on the device waits there, and holds no
   * app update back. */
  leave(): void;
}

export interface SessionDeps {
  api: PaperApi;
  held: HeldPages;
  userId: string;
  prepare(photo: Blob, quarterTurns?: number): Promise<PreparedImage>;
  uuid(): string;
  /** Holds app updates back; returns the release. */
  holdUpdates(): () => void;
  /** Each fresh answer about the reading. */
  onReading(reading: PaperReading): void;
}

export interface SessionStart {
  target: NewPaperReading["target"];
  noteId: string | null;
  /** Asked once, when the first page is about to be kept. */
  describe(): Promise<Omit<NewPaperReading, "id">>;
  /** An unfinished reading to go on with. */
  resume?: PaperReading;
  /** Photos only this device has, to go on with. */
  unsent?: NewPaperReading;
}

/** Pages stand this far apart, so another can come in between; the server
 * takes positions up to 999. */
const APART = 64;
const LAST = 999;

/** A place right behind a page, or behind them all. Without room it is the
 * page's own: of two at one place, the later one comes second. */
function positionAfter(pages: readonly SheetPage[], after?: string | null): number {
  const at = after ? pages.findIndex((p) => p.id === after) : -1;
  const before = pages[at] ?? pages.at(-1);
  if (!before) return 0;
  const next = at < 0 ? undefined : pages[at + 1];
  const room = next ? Math.floor((next.position - before.position) / 2) : LAST - before.position;
  return before.position + Math.max(0, Math.min(APART, room));
}

export function paperSession(deps: SessionDeps, from: SessionStart): PaperSession {
  const { api, held } = deps;
  const id = from.resume?.id ?? from.unsent?.id ?? deps.uuid();
  let state = emptySheet({ readingId: id, target: from.target, noteId: from.noteId });
  const listeners = new Set<() => void>();
  let release: (() => void) | null = null;
  let over = false; // discarded: late answers change nothing
  let left = false;
  /** On the device: a reload doesn't lose them. */
  const stored = new Set<string>();

  /** A new app bundle reloads the page: not while a photo is on its way. */
  function hold() {
    const safe = (p: SheetPage) => p.upload === "sent" || (left && p.upload === "unsent" && stored.has(p.id));
    if (!over && !state.pages.every(safe)) release ??= deps.holdUpdates();
    else {
      release?.();
      release = null;
    }
  }
  function dispatch(action: SheetAction) {
    state = sheetReducer(state, action);
    hold();
    listeners.forEach((l) => l());
  }
  const pageOf = (pageId: string): SheetPage | undefined => state.pages.find((p) => p.id === pageId);
  const fail = (e: unknown) => {
    const problem = problemOf(e);
    if (problem === "service") console.error("[paper]", e);
    dispatch({ type: "problem", problem });
  };

  let described: Promise<NewPaperReading> | null = null;
  const describe = () =>
    (described ??= from.describe().then(
      (r) => ({ ...r, id }),
      (e: unknown) => {
        described = null;
        throw e;
      },
    ));
  let created: Promise<void> | null = from.resume ? Promise.resolve() : null;
  const create = () =>
    (created ??= describe()
      .then((r) => api.create(r))
      .catch((e: unknown) => {
        created = null;
        throw e;
      }));

  /** One page's work runs in the order asked: a turn never overtakes the
   * upload before it. */
  const work = new Map<string, Promise<void>>();
  function queue(pageId: string, job: () => Promise<void>) {
    const next = (work.get(pageId) ?? Promise.resolve()).then(job).catch(fail);
    work.set(pageId, next);
  }
  const settled = () => Promise.all(work.values());

  async function send(pageId: string) {
    const page = pageOf(pageId);
    if (over || !page?.jpeg) return;
    dispatch({ type: "upload", id: pageId, upload: "sending" });
    try {
      await create();
      await api.putPage(id, pageId, { jpeg: page.jpeg, position: page.position });
    } catch (e) {
      dispatch({ type: "upload", id: pageId, upload: "unsent" });
      throw e;
    }
    dispatch({ type: "upload", id: pageId, upload: "sent" });
    await letGo(pageId);
  }

  /** The device's copy is a safety net: without it, carry on. */
  const netFailed = (e: unknown) => console.error("[paper] held pages", e);
  const letGo = (pageId: string) => {
    stored.delete(pageId);
    return held.release(pageId).catch(netFailed);
  };
  async function keep(pageId: string, image: PreparedImage) {
    try {
      const [reading, jpeg] = await Promise.all([describe(), image.jpeg.arrayBuffer()]);
      const { width, height } = image;
      await held.hold({ id: pageId, userId: deps.userId, reading, position: pageOf(pageId)?.position ?? 0, width, height, jpeg });
      stored.add(pageId);
    } catch (e) {
      netFailed(e);
    }
  }

  async function take(pageId: string, image: PreparedImage) {
    if (over || !pageOf(pageId)) return;
    dispatch({ type: "prepared", id: pageId, ...image });
    await keep(pageId, image);
    await send(pageId);
  }

  /** A new picture for a page that has one; the old one stays if it fails. */
  async function replace(pageId: string, photo: () => Promise<Blob>, turns = 0) {
    const before = pageOf(pageId);
    if (over || !before) return;
    dispatch({ type: "problem", problem: null });
    dispatch({ type: "upload", id: pageId, upload: "preparing" });
    let image: PreparedImage;
    try {
      image = await deps.prepare(await photo(), turns);
    } catch (e) {
      dispatch({ type: "upload", id: pageId, upload: before.upload });
      if (!(e instanceof UndecodableImage)) throw e;
      dispatch({ type: "problem", problem: "undecodable" });
      return;
    }
    await take(pageId, image);
  }

  async function refresh(): Promise<PaperReading> {
    const reading = await api.reading(id);
    if (!over) {
      dispatch({ type: "server", reading });
      deps.onReading(reading);
    }
    return reading;
  }

  async function ask(call: () => Promise<void>): Promise<boolean> {
    dispatch({ type: "problem", problem: null });
    dispatch({ type: "busy", busy: true });
    try {
      await call();
      return true;
    } catch (e) {
      fail(e);
      return false;
    } finally {
      dispatch({ type: "busy", busy: false });
    }
  }

  const resend = () => {
    for (const p of state.pages) if (p.upload === "unsent") queue(p.id, () => send(p.id));
  };
  const start = () =>
    ask(async () => {
      resend();
      await settled();
      if (state.problem || !state.pages.length || state.pages.some((p) => p.upload !== "sent")) return;
      await api.start(id);
      await refresh();
    }).then((ok) => ok && state.status !== "collecting" && !state.problem);

  const session: PaperSession = {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    add(photos, after) {
      const added: string[] = [];
      const room = PAPER_MAX_PAGES - state.pages.length;
      for (const photo of photos.slice(0, Math.max(0, room))) {
        const pageId = deps.uuid();
        dispatch({ type: "added", id: pageId, position: positionAfter(state.pages, after) });
        if (after) after = pageId;
        added.push(pageId);
        queue(pageId, async () => {
          let image: PreparedImage;
          try {
            image = "jpeg" in photo ? photo : await deps.prepare(photo);
          } catch (e) {
            dispatch({ type: "removed", id: pageId });
            if (!(e instanceof UndecodableImage)) throw e;
            dispatch({ type: "problem", problem: "undecodable" });
            return;
          }
          await take(pageId, image);
        });
      }
      if (photos.length > room) dispatch({ type: "problem", problem: "full" });
      return added;
    },
    retake: (pageId, photo) => queue(pageId, () => replace(pageId, async () => photo)),
    turn: (pageId) => queue(pageId, () => replace(pageId, async () => pageOf(pageId)?.jpeg ?? api.photo(pageId), 1)),
    remove(pageId) {
      const page = pageOf(pageId);
      if (!page) return;
      dispatch({ type: "problem", problem: null });
      dispatch({ type: "removed", id: pageId });
      queue(pageId, async () => {
        await letGo(pageId);
        if (over || !created) return;
        try {
          await created;
          await api.removePage(id, pageId);
        } catch (e) {
          if (problemOf(e) === "gone") return;
          dispatch({ type: "restored", page: { ...page, upload: page.upload === "sent" ? "sent" : "unsent" } });
          throw e;
        }
      });
    },
    show: (pageId) => dispatch({ type: "shown", id: pageId }),
    resend() {
      dispatch({ type: "problem", problem: null });
      resend();
    },
    start,
    retryPage: (pageId) => ask(() => api.retryPage(id, pageId).then(refresh).then(() => undefined)).then(() => undefined),
    skipPage: (pageId) => ask(() => api.skipPage(id, pageId).then(refresh).then(() => undefined)).then(() => undefined),
    sync: (reading) => {
      created ??= Promise.resolve(); // it is there: what is removed here goes there too
      if (!over && !state.busy) dispatch({ type: "server", reading });
    },
    discard: () =>
      ask(async () => {
        await settled();
        dispatch({ type: "problem", problem: null }); // an upload's, not ours
        if (created) await api.discard(id);
        await held.releaseReading(id).catch(netFailed);
        over = true;
      }),
    async cancel() {
      const photos: PreparedImage[] = [];
      const stopped = await ask(async () => {
        for (const p of state.pages)
          photos.push({ jpeg: p.jpeg ?? (await api.photo(p.id)), width: p.width, height: p.height });
        await api.discard(id);
        over = true;
      });
      return stopped ? photos : null;
    },
    clearProblem: () => dispatch({ type: "problem", problem: null }),
    leave() {
      left = true;
      hold();
    },
  };

  if (from.resume) dispatch({ type: "server", reading: from.resume });
  if (from.resume || from.unsent) {
    // Pages it was closed with before they were sent
    void held.of(deps.userId).then((mine) => {
      for (const p of mine) {
        if (p.reading.id !== id || pageOf(p.id)?.upload === "sending") continue;
        const { width, height, position } = p;
        const jpeg = new Blob([p.jpeg], { type: "image/jpeg" });
        stored.add(p.id);
        dispatch({ type: "restored", page: { id: p.id, position, width, height, jpeg, upload: "unsent", state: null, errorCode: null } });
        queue(p.id, () => send(p.id));
      }
    }, netFailed);
  }
  return session;
}

/** Sends what an earlier visit couldn't (the app was ended, no network).
 * `skip`: a reading an open view is sending itself. Stays quiet: whatever
 * fails is still held, and one reading's trouble is not the next one's.
 * True = something was sent. */
export async function sendHeldPages(
  { api, held, userId }: Pick<SessionDeps, "api" | "held" | "userId">,
  skip: (readingId: string) => boolean = () => false,
): Promise<boolean> {
  let sent = false;
  try {
    const readings = Map.groupBy(await held.of(userId), (p) => p.reading.id);
    for (const [id, pages] of readings) {
      if (skip(id)) continue;
      try {
        await api.create(pages[0]!.reading);
        for (const p of pages) {
          if (skip(id)) break; // opened meanwhile: a page may be scanned again there
          await api.putPage(id, p.id, { jpeg: new Blob([p.jpeg], { type: "image/jpeg" }), position: p.position });
          await held.release(p.id);
          sent = true;
        }
      } catch (e) {
        const problem = problemOf(e);
        console.warn("[paper] still held", problem);
        if (problem === "offline") break;
        // For a computer that no longer waits: nobody is left to ask about them
        if (problem === "gone" && pages[0]!.reading.asked) await held.releaseReading(id);
        // It has them, and only its answer was lost: read since, say
        if (problem === "busy") {
          const there = await api.reading(id).then((r) => new Set(r.pages.map((p) => p.id)), () => new Set<string>());
          const known = pages.filter((p) => there.has(p.id)).map((p) => p.id);
          if (known.length) await held.release(...known);
        }
      }
    }
  } catch (e) {
    console.error("[paper] held pages", e);
  }
  return sent;
}
