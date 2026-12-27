import { PAPER_MAX_PAGES, type NewPaperReading, type PaperReading, type PhoneScanState, type ScanRequest } from "@biblestdy/shared";
import { problemOf, type PaperApi } from "./paper-api";
import { paperSession, type PaperSession, type SessionDeps } from "./paper-session";
import type { PhoneScanApi } from "./phone-scan-api";
import type { SheetPage, SheetState } from "./sheet-state";

/**
 * The phone's side of "Scan paper note" on a computer: pages for the note open
 * there. The pages themselves are a paperSession; this knows the computer's
 * request around it: whether it still waits, what it is told, and what the
 * view shows. Closing never cancels the request: that is the computer's.
 */
export type PhoneView =
  | "start"
  | "pages"
  | "sending"
  /** The server took them: nothing left to do here. */
  | "sent"
  /** A page couldn't be read, and the paper may still be in hand. */
  | "retake"
  /** The computer no longer waits. */
  | "over";

export interface PhoneScanSnapshot {
  view: PhoneView;
  sheet: SheetState;
  /** The page that couldn't be read ("retake"). */
  failed: SheetPage | null;
  /** Pages that go with the next "Send". */
  count: number;
  /** The next page is the other half of one with too much on it. */
  halved: boolean;
}

export interface PhoneScan {
  readonly id: string;
  /** Which time the computer asked; null = not known yet. */
  asked(): Pick<ScanRequest, "id" | "askedAt"> | null;
  getState(): PhoneScanSnapshot;
  subscribe(listener: () => void): () => void;
  /** Opens the camera: only in the tap itself. */
  scan(): void;
  retake(pageId: string): void;
  turn(pageId: string): void;
  remove(pageId: string): void;
  show(pageId: string): void;
  send(): Promise<void>;
  /** After a problem: what didn't get through is sent; `send` once asked for. */
  tryAgain(): void;
  /** Reads a page once more as it is. */
  readAgain(pageId: string): void;
  /** The reading as the server's list has it now. */
  sync(reading: PaperReading): void;
  /** The app is in front again, or back on the network. */
  wake(): void;
  /** Pages here that closing would leave unsent. */
  unsent(): number;
  /** Deletes the pages; the computer waits on. False = it couldn't. */
  deletePages(): Promise<boolean>;
  /** The view closed. */
  leave(): void;
}

export interface PhoneScanDeps extends SessionDeps {
  requests: PhoneScanApi;
  /** The camera, in the tap. */
  choose(options?: { several?: boolean }): Promise<File[]>;
  /** The app is in front. */
  visible(): boolean;
  /** The server took the pages. */
  onSent(): void;
  /** This one ended with nothing scanned, and a newer one waits. */
  onOther(request: ScanRequest): void;
}

/** How often the open view says so: half a minute without, and the computer
 * stops saying "Scanning on your phone…". */
export const BEAT_MS = 10_000;

/** Nothing on it to scan again: the server kept no picture and says so. */
const lost = (p: SheetPage) => p.errorCode === "refused";

/** The page to put right: one that can be first; one that can't only when
 * nothing new waits to be sent. */
export function failedPage(sheet: Pick<SheetState, "status" | "pages">): SheetPage | null {
  if (sheet.status !== "attention") return null;
  const failed = sheet.pages.filter((p) => p.state === "failed" && p.upload === "sent");
  const mendable = failed.find((p) => !lost(p));
  if (mendable) return mendable;
  return sheet.pages.some((p) => p.state === null || p.state === "uploaded") ? null : (failed[0] ?? null);
}

const toSend = (sheet: Pick<SheetState, "pages">) =>
  sheet.pages.filter((p) => p.state !== "read" && p.state !== "skipped" && !(p.state === "failed" && lost(p))).length;

export function viewOf(s: { sent: boolean; ended: boolean; sending: boolean; sheet: SheetState }): PhoneView {
  if (s.sent) return "sent";
  // Read or in the note, and not from here: another phone was first
  if (s.ended || (s.sheet.status !== "collecting" && s.sheet.status !== "attention")) return "over";
  if (s.sending) return "sending";
  if (failedPage(s.sheet)) return "retake";
  return s.sheet.pages.length ? "pages" : "start";
}

/** `from`: the request, or only its id (a tapped notification): the view
 * opens at once, and asks for the rest meanwhile. */
export function phoneScan(deps: PhoneScanDeps, from: ScanRequest | string): PhoneScan {
  const id = typeof from === "string" ? from : from.id;
  let request = typeof from === "string" ? null : from;
  let sent = false;
  let ended = false;
  let sending = false;
  let closed = false;
  /** The camera is open. */
  let choosing = 0;
  let halved: string | null = null;
  const listeners = new Set<() => void>();

  // Whatever answers from the server, `sent` is true from the moment it takes
  // the pages, not from the moment we have heard what it makes of them
  const taking =
    <A extends unknown[]>(call: (...args: A) => Promise<void>) =>
    async (...args: A) => {
      await call(...args);
      sent = true;
      halved = null;
      changed();
      deps.onSent();
    };
  const api: PaperApi = { ...deps.api, start: taking(deps.api.start), retryPage: taking(deps.api.retryPage) };

  const readingFor = (r: ScanRequest): NewPaperReading => ({
    id,
    target: "insert",
    noteId: r.noteId,
    translationId: r.translationId,
    locale: r.locale,
    asked: true,
  });
  const open = request?.reading ?? undefined;
  const session: PaperSession = paperSession(
    {
      ...deps,
      api,
      onReading: (reading) => {
        heard(reading);
        deps.onReading(reading);
      },
    },
    {
      target: "insert",
      noteId: request?.noteId ?? null,
      describe: async () => readingFor(request ?? learn(await tell("open"))),
      resume: open && (open.status === "collecting" || open.status === "attention") ? open : undefined,
      // Only its id is used: pages this phone still has for it come back
      unsent: { id, target: "insert", translationId: "", locale: "da", asked: true },
    },
  );

  const compute = (): PhoneScanSnapshot => {
    const sheet = session.getState();
    const view = viewOf({ sent, ended, sending, sheet });
    return { view, sheet, failed: view === "retake" ? failedPage(sheet) : null, count: toSend(sheet), halved: halved !== null && sheet.pages.some((p) => p.id === halved) };
  };
  let snapshot = compute();
  const changed = () => {
    snapshot = compute();
    listeners.forEach((l) => l());
  };

  const release = deps.holdUpdates();
  const uploading = () => session.getState().pages.some((p) => p.upload !== "sent");
  const letGo = () => void deps.held.releaseReading(id).catch((e: unknown) => console.error("[paper] held pages", e));

  function end() {
    if (ended || sent) return;
    ended = true;
    letGo(); // or they would become a note of their own one day
    changed();
  }
  /** Nobody waits for this one. With nothing scanned yet, the one the
   * computer asks for now takes its place. */
  async function gone() {
    if (ended || sent || closed) return;
    // Late, but the server still takes pages that were on their way: it says
    // itself when it doesn't
    if (uploading()) return session.resend();
    if (!session.getState().pages.length) {
      const [other] = await deps.requests.requests().catch(() => []);
      if (closed) return;
      if (other && other.id !== id) return deps.onOther(other);
    }
    end();
  }

  /** One at a time: "closed" never lands before the "open" it follows. */
  let telling: Promise<unknown> = Promise.resolve();
  function tell(state: PhoneScanState): Promise<ScanRequest> {
    const next = telling.then(() => deps.requests.phone(id, state));
    telling = next.catch(() => {});
    return next;
  }
  function beat() {
    if (closed || sent || ended || sending || choosing || !deps.visible()) return;
    tell("open").then(learn, (e: unknown) => {
      if (problemOf(e) === "gone" && !sending) void gone();
    });
  }
  /** The first answer brings what is there already (pages of an earlier
   * visit); later ones may be older than what was done here since. */
  function learn(r: ScanRequest): ScanRequest {
    const first = !request;
    request = r;
    if (first && r.reading && !closed) session.sync(r.reading);
    return r;
  }

  function heard(reading: PaperReading) {
    if (reading.id !== id || !sent || reading.status !== "attention") return;
    sent = false;
    changed();
    beat();
  }

  async function photos(options?: { several?: boolean }): Promise<File[]> {
    const chosen = deps.choose(options); // before anything is awaited: the tap
    choosing++;
    void tell("camera").catch(() => {});
    const files = await chosen;
    choosing--;
    return closed ? [] : files;
  }

  const send = async () => {
    if (sending || closed) return;
    sending = true;
    changed();
    await session.start();
    sending = false;
    changed();
  };

  session.subscribe(() => {
    if (session.getState().problem === "gone" && !sent) end();
    changed();
  });
  const timer = setInterval(beat, BEAT_MS);
  beat();

  return {
    id,
    asked: () => request,
    getState: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    scan() {
      void photos().then((files) => {
        const after = halved;
        halved = null;
        if (files.length) session.add(files, after);
        beat();
      });
    },
    retake(pageId) {
      void photos({ several: false }).then(([file]) => {
        const page = session.getState().pages.find((p) => p.id === pageId);
        if (file && page) {
          if (page.state === "failed" && page.errorCode === "too_long" && session.getState().pages.length < PAPER_MAX_PAGES) halved = pageId;
          session.show(pageId);
          session.retake(pageId, file);
        }
        beat();
      });
    },
    turn: session.turn,
    remove: session.remove,
    show: session.show,
    send,
    tryAgain() {
      if (session.getState().pages.some((p) => p.upload === "unsent")) session.resend();
      else if (session.getState().pages.length) void send();
      else session.clearProblem();
    },
    readAgain: (pageId) => void session.retryPage(pageId),
    sync(reading) {
      if (session.getState().busy) return;
      session.sync(reading);
      heard(reading);
    },
    wake() {
      if (closed || ended) return;
      if (session.getState().pages.some((p) => p.upload === "unsent")) session.resend();
      beat();
    },
    unsent: () => (snapshot.view === "pages" ? snapshot.count : 0),
    deletePages: session.discard,
    leave() {
      if (closed) return;
      const empty = !session.getState().pages.length;
      closed = true;
      clearInterval(timer);
      // The last page was removed again: nothing of it stays behind
      if (empty && !sent && !ended) void session.discard();
      session.leave();
      release();
      if (!sent && !ended) void tell("closed").catch(() => {});
    },
  };
}
