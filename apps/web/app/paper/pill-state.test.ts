import type { PaperErrorCode, PaperReading, PaperReadingStatus, ScanRequest } from "@biblestdy/shared";
import { describe, expect, it } from "vitest";
import { isOver, pillOf, type PhoneAsk } from "./pill-state";

const T = Date.parse("2026-12-27T12:00:00Z");
/** The server's clock is an hour ahead of this computer's. */
const AHEAD = 3_600_000;
const iso = (ms: number) => new Date(T + AHEAD + ms).toISOString();
const request = (change: Partial<ScanRequest> = {}): ScanRequest => ({
  id: "r", noteId: "n", askedAt: iso(0), expiresAt: iso(1_800_000), phoneOpen: false, notified: 0, reading: null, ...change,
}) as ScanRequest;
const ask = (change: Partial<PhoneAsk> = {}): PhoneAsk => ({ id: "r", noteId: "n", asking: false, request: request(), problem: null, askedAt: T, opened: false, ...change });
const reading = (status: PaperReadingStatus, at: number, codes: (PaperErrorCode | null)[] = [null]) =>
  ({ id: "r", status, updatedAt: iso(at), pages: codes.map((errorCode, i) => ({ id: `p${i + 1}`, state: errorCode ? "failed" : status === "collecting" ? "uploaded" : "read", ...(errorCode && { errorCode }) })) }) as PaperReading;
const at = (a: PhoneAsk, ms: number, list: PaperReading[] = [], notifies = false) => pillOf(a, list, notifies, T + ms);

describe("what is said while the phone scans", () => {
  it("sent to a phone, or open the app yourself", () => {
    expect(at(ask({ request: request({ notified: 1 }) }), 0)).toEqual({ is: "waiting", say: "check" });
    expect(at(ask(), 0)).toEqual({ is: "waiting", say: "open" });
  });
  it("an older API says nothing of phones told", () => {
    const old = request();
    delete (old as Partial<ScanRequest>).notified;
    expect(at(ask({ request: old }), 0)).toEqual({ is: "waiting", say: "open" });
  });
  it("on its way: as the server last said of notifications", () => {
    expect(at(ask({ asking: true, request: null }), 0, [], true)).toEqual({ is: "waiting", say: "check" });
    expect(at(ask({ asking: true, request: null }), 0)).toEqual({ is: "waiting", say: "open" });
  });
  it("after 15 seconds without a phone: what to do; not when one had answered", () => {
    expect(at(ask(), 14_999)).toMatchObject({ say: "open" });
    expect(at(ask(), 15_000)).toMatchObject({ say: "nothing" });
    expect(at(ask({ opened: true, request: request({ notified: 1 }) }), 60_000)).toMatchObject({ say: "check" });
  });
  it("scanning: its view is open, or a page came just now, by the server's clock", () => {
    expect(at(ask({ request: request({ phoneOpen: true }) }), 0)).toEqual({ is: "scanning" });
    const sent = ask({ opened: true, request: request({ reading: reading("collecting", 20_000) }) });
    expect(at(sent, 40_000)).toEqual({ is: "scanning" });
    expect(at(sent, 51_000)).toMatchObject({ is: "waiting" });
  });
  it("read, and ready until it is in", () => {
    for (const s of ["reading", "ready"] as const) expect(at(ask(), 20_000, [reading(s, 5)])).toEqual({ is: "reading" });
  });
  it("the newest word counts: the request's or the list's", () => {
    const older = ask({ request: request({ reading: reading("reading", 5) }) });
    expect(at(older, 20_000, [reading("attention", 9, ["unreadable"])]).is).toBe("failed");
  });
});

describe("a page that couldn't be read", () => {
  const failed = (codes: (PaperErrorCode | null)[]) => at(ask({ opened: true }), 20_000, [reading("attention", 10_000, codes)]);
  it("scan it again, read it again, or neither", () => {
    expect(failed(["unreadable"])).toMatchObject({ trouble: "unreadable", n: 1, again: "scan", skip: false });
    expect(failed(["too_long"])).toMatchObject({ again: "scan" });
    expect(failed(["not_notes"])).toMatchObject({ again: "scan" });
    expect(failed(["refused"])).toMatchObject({ trouble: "refused", again: null });
    expect(failed(["interrupted"])).toMatchObject({ trouble: "service", again: "retry" });
    expect(failed(["budget"])).toMatchObject({ trouble: "wait", again: "retry" });
  });
  it("beside pages that were read, on without it", () => {
    expect(failed([null, "unreadable"])).toMatchObject({ n: 2, pageId: "p2", skip: true });
  });
  it("asked again: back to the phone", () => {
    const again = ask({ opened: true, askedAt: T + 15_000, request: request({ askedAt: iso(15_000), notified: 1 }) });
    expect(at(again, 16_000, [reading("attention", 10_000, ["unreadable"])])).toEqual({ is: "waiting", say: "check" });
    expect(at(ask({ asking: true }), 0, [reading("attention", 10, ["unreadable"])]).is).toBe("waiting");
  });
});

it("a problem is said before anything else", () => {
  expect(at(ask({ problem: "offline" }), 0, [reading("reading", 5)])).toEqual({ is: "problem", problem: "offline" });
});

it("over when nobody can use it any more, not while its page is read", () => {
  expect(isOver(ask(), null, T + 1_799_000)).toBe(false);
  expect(isOver(ask(), null, T + 1_800_000)).toBe(true);
  expect(isOver(ask(), reading("reading", 5), T + 9_000_000)).toBe(false);
  expect(isOver(ask(), reading("done", 5), T)).toBe(true);
  expect(isOver(ask({ request: null }), null, T + 9_000_000)).toBe(false);
});
