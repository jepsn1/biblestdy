import type { PaperPage, PaperReading } from "@biblestdy/shared";
import { describe, expect, it } from "vitest";
import { canSkip, emptySheet, finishedBetween, hasUnread, onServerOnly, readingNow, screenOf, sheetReducer, type SheetAction, type SheetState, writeInstead } from "./sheet-state";

const page = (id: string, position: number, over: Partial<PaperPage> = {}): PaperPage => ({
  id, position, state: "uploaded", width: 3, height: 4, errorCode: null, ...over,
});
const reading = (over: Partial<PaperReading> = {}): PaperReading => ({
  id: "r", target: "new", noteId: null, noteDeleted: false, status: "collecting", sample: true, place: null,
  pages: [], result: null, createdAt: "", updatedAt: "", expiresAt: "", ...over,
});
const run = (...actions: SheetAction[]): SheetState =>
  actions.reduce(sheetReducer, emptySheet({ readingId: "r", target: "new", noteId: null }));
const jpeg = new Blob(["x"]);
const added = (id: string, position: number): SheetAction[] => [
  { type: "added", id, position },
  { type: "prepared", id, jpeg, width: 3, height: 4 },
  { type: "upload", id, upload: "sent" },
];

describe("the sheet's pages", () => {
  it("shows the page just taken, and its neighbour when it is removed", () => {
    const s = run(...added("a", 0), ...added("b", 1), ...added("c", 2));
    expect(s.shown).toBe("c");
    expect(sheetReducer(s, { type: "removed", id: "c" }).shown).toBe("b");
    expect(sheetReducer({ ...s, shown: "a" }, { type: "removed", id: "a" }).shown).toBe("b");
    expect(run(...added("a", 0), { type: "removed", id: "a" }).shown).toBeNull();
  });
  it("asks the server only for photos it has: not one still being prepared here", () => {
    const [preparing] = run({ type: "added", id: "a", position: 0 }).pages;
    const [here] = run(...added("a", 0)).pages;
    const [resumed] = run({ type: "server", reading: reading({ pages: [page("a", 0)] }) }).pages;
    expect([preparing, here, resumed].map((p) => onServerOnly(p!))).toEqual([false, false, true]);
  });
  it("takes a page's state from the server but keeps this device's photo", () => {
    const s = run(...added("a", 0), { type: "server", reading: reading({ status: "attention", pages: [page("a", 0, { state: "failed", errorCode: "blank" })] }) });
    expect(s.pages[0]).toMatchObject({ state: "failed", errorCode: "blank", jpeg });
    expect(screenOf(s)).toBe("attention");
  });
  it("keeps a new photo on its way over what the server said of the old one", () => {
    const s = run(
      ...added("a", 0),
      { type: "upload", id: "a", upload: "preparing" },
      { type: "server", reading: reading({ pages: [page("a", 0, { state: "failed", errorCode: "blank" })] }) },
    );
    expect(s.pages[0]).toMatchObject({ upload: "preparing", state: null });
  });
  it("goes on with a reading only the server knows, pages in order", () => {
    const s = run({ type: "server", reading: reading({ pages: [page("b", 1), page("a", 0)] }) });
    expect(s.pages.map((p) => [p.id, p.upload, p.jpeg])).toEqual([["a", "sent", null], ["b", "sent", null]]);
    expect(s.shown).toBe("b");
  });
  it("asks before closing only while there are pages not read", () => {
    expect(hasUnread(run())).toBe(false);
    expect(hasUnread(run(...added("a", 0)))).toBe(true);
    expect(hasUnread({ ...run(...added("a", 0)), status: "attention" })).toBe(true);
    expect(hasUnread({ ...run(...added("a", 0)), status: "reading" })).toBe(false);
  });
});

describe("readingNow", () => {
  const at = (...states: PaperPage["state"][]) =>
    readingNow(run({ type: "server", reading: reading({ pages: states.map((state, i) => page(String(i), i, { state })) }) }));
  it("counts the page being read", () => {
    expect(at("read", "reading", "queued")).toMatchObject({ n: 2, total: 3, page: { id: "1" } });
    expect(at("queued", "queued")).toMatchObject({ n: 1, total: 2 });
    expect(at("reading", "reading")).toMatchObject({ n: 1, total: 2 });
  });
  it("leaves out skipped pages and stays on the last when all are read", () => {
    expect(at("skipped", "reading")).toMatchObject({ n: 1, total: 1, page: { id: "1" } });
    expect(at("read", "read")).toMatchObject({ n: 2, total: 2 });
    expect(at()).toEqual({ n: 1, total: 1, page: null });
  });
});

describe("a page that couldn't be read", () => {
  const of = (...states: PaperPage["state"][]) => ({
    pages: run({ type: "server", reading: reading({ pages: states.map((state, i) => page(String(i), i, { state })) }) }).pages,
  });
  it("can be gone on without only when another is left", () => {
    expect(canSkip(of("failed"), "0")).toBe(false);
    expect(canSkip(of("failed", "read"), "0")).toBe(true);
    expect(canSkip(of("failed", "skipped"), "0")).toBe(false);
  });
  it("is written by hand without losing the pages that were read", () => {
    expect(writeInstead(of("failed", "read"), "0")).toBe("skip");
    expect(writeInstead(of("failed"), "0")).toBe("discard");
    expect(writeInstead(of("failed", "skipped"), "0")).toBe("discard");
    // Another page may still be read
    expect(writeInstead(of("failed", "failed"), "0")).toBe("keep");
  });
});

describe("finishedBetween", () => {
  const busy = reading({ status: "reading" });
  it("tells a saved note, a text to insert and pages needing help", () => {
    expect(finishedBetween([busy], [])).toMatchObject([{ id: "r", now: "done" }]);
    expect(finishedBetween([busy], [reading({ status: "ready" })])).toMatchObject([{ now: "ready" }]);
    expect(finishedBetween([busy], [reading({ status: "attention" })])).toMatchObject([{ now: "attention" }]);
  });
  it("is quiet about the rest", () => {
    expect(finishedBetween([busy], [busy])).toEqual([]);
    expect(finishedBetween([busy], [reading()])).toEqual([]); // stopped: consent withdrawn
    expect(finishedBetween([reading()], [])).toEqual([]);
    expect(finishedBetween([], [reading({ status: "ready" })])).toEqual([]);
  });
});
