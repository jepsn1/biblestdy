import type { PaperReading, ScanRequest } from "@biblestdy/shared";
import type { PaperProblem } from "./paper-api";
import { canSkip, TROUBLE } from "./sheet-state";

/** A request to the phone as this computer knows it. */
export interface PhoneAsk {
  id: string;
  noteId: string;
  /** On its way to the server. */
  asking: boolean;
  request: ScanRequest | null;
  /** It couldn't be asked, or what was pressed since didn't work. */
  problem: PaperProblem | null;
  /** This computer's clock, at the last asking. */
  askedAt: number;
  /** The phone has answered since: opened its view, or sent a page. */
  opened: boolean;
}

export type Pill =
  /** `nothing`: a while has passed and no phone has answered. */
  | { is: "waiting"; say: "check" | "open" | "nothing" }
  | { is: "scanning" }
  | { is: "reading" }
  /** `n`: the page's number. `skip`: go on without it; else it is all there
   * is. */
  | { is: "failed"; reading: PaperReading; pageId: string; n: number; trouble: (typeof TROUBLE)[keyof typeof TROUBLE]; again: "scan" | "retry" | null; skip: boolean }
  | { is: "problem"; problem: PaperProblem };

export const NOTHING_MS = 15_000;
/** A page on its way is quiet no longer than this. */
const ARRIVING_MS = 30_000;

/** The newest word on the reading: the request's, or the list's. */
export function latestReading(ask: Pick<PhoneAsk, "id" | "request">, readings: readonly PaperReading[]): PaperReading | null {
  const asked = ask.request?.reading ?? null;
  const listed = readings.find((r) => r.id === ask.id) ?? null;
  if (!asked || !listed) return asked ?? listed;
  return listed.updatedAt >= asked.updatedAt ? listed : asked;
}

/** The server's clock, from this one's. */
export const serverNow = (ask: Pick<PhoneAsk, "askedAt" | "request">, now: number) => (ask.request ? now - ask.askedAt + Date.parse(ask.request.askedAt) : now);

export function pillOf(ask: PhoneAsk, readings: readonly PaperReading[], notifies: boolean, now: number): Pill {
  if (ask.problem) return { is: "problem", problem: ask.problem };
  const { request } = ask;
  const r = latestReading(ask, readings);
  // Ready: it goes in as soon as nobody types
  if (r?.status === "reading" || r?.status === "ready") return { is: "reading" };
  const failed = r?.status === "attention" ? r.pages.findIndex((p) => p.state === "failed") : -1;
  // Asked again since: the phone is to scan it once more
  if (r && failed >= 0 && !ask.asking && !(request && request.askedAt > r.updatedAt)) {
    const page = r.pages[failed]!;
    const trouble = TROUBLE[page.errorCode ?? "service"];
    const again = trouble === "refused" ? null : trouble === "service" || trouble === "wait" ? "retry" : "scan";
    return { is: "failed", reading: r, pageId: page.id, n: failed + 1, trouble, again, skip: canSkip(r, page.id) };
  }
  const arriving = r?.status === "collecting" && r.pages.length > 0 && serverNow(ask, now) - Date.parse(r.updatedAt) < ARRIVING_MS;
  if (request?.phoneOpen || arriving) return { is: "scanning" };
  if (!ask.opened && !ask.asking && now - ask.askedAt >= NOTHING_MS) return { is: "waiting", say: "nothing" };
  return { is: "waiting", say: (ask.asking || !request ? notifies : (request.notified ?? 0) > 0) ? "check" : "open" };
}

/** Nobody can send pages for it any more, and none are being read. */
export function isOver(ask: PhoneAsk, reading: PaperReading | null, now: number): boolean {
  if (!ask.request || ask.asking) return false;
  if (reading?.status === "done") return true;
  if (reading?.status === "reading" || reading?.status === "ready") return false;
  return serverNow(ask, now) >= Date.parse(ask.request.expiresAt);
}
