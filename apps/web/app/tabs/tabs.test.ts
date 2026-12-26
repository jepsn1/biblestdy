import { describe, expect, it } from "vitest";
import { keyboardCover } from "./bar-state";
import { planSwitch, planUp } from "./tab-history";
import { asksForPlace, keptHref, MAX_SPOTS, MEMORY_KEY, spotAddress, tabMemory } from "./tab-memory";
import { isOpenNote, lastReadPage, tabOf } from "./tabs";
import { wordFit } from "./word-fit";

describe("which page belongs to which tab", () => {
  it.each([
    ["/read/JHN/3", "read"],
    ["/read/JHN", "read"],
    ["/notes", "notes"],
    ["/notes/deleted", "notes"],
    ["/notes/abc", "notes"],
    ["/settings", "settings"],
    ["/search/", "search"],
    ["/", null],
    ["/signin", null],
    ["/privacy", "settings"],
    ["/copyright", "settings"],
    ["/read", null],
    ["/notes/a/b", null],
    ["/nope", null],
  ])("%s → %s", (path, tab) => expect(tabOf(path)).toBe(tab));

  it("an open note is a note's own page, Recently deleted a list", () => {
    expect(isOpenNote("/notes/abc")).toBe(true);
    expect(isOpenNote("/notes/deleted-things")).toBe(true);
    expect(isOpenNote("/notes/deleted")).toBe(false);
    expect(isOpenNote("/notes")).toBe(false);
  });

  it("Read opens at the page last read, else at John 3", () => {
    expect(lastReadPage("PSA/23?p=2")).toBe("/read/PSA/23?p=2");
    expect(lastReadPage(null)).toBe("/read/JHN/3");
    expect(lastReadPage("//evil")).toBe("/read/JHN/3");
  });
});

describe("what a tab remembers", () => {
  function device() {
    const data = new Map<string, string>();
    return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) };
  }

  it("addresses and spots come back after a restart", () => {
    const storage = device();
    const a = tabMemory(storage, () => "anna");
    a.visit("read", "/read/JHN/3");
    a.remember("read", "/read/JHN/3", { verse: 16, word: 4 });
    a.remember("search", "/search", { words: "shepherd", top: 120 });
    a.save();
    const b = tabMemory(storage, () => "anna");
    expect(b.href("read")).toBe("/read/JHN/3");
    expect(b.href("notes")).toBeNull();
    expect(b.recall("read", "/read/JHN/3")).toEqual({ verse: 16, word: 4 });
    expect(b.recall("read", "/read/JHN/4")).toBeNull();
    expect(b.recall("search", "/search")).toEqual({ words: "shepherd", top: 120 });
  });

  it("is one user's", () => {
    const storage = device();
    const a = tabMemory(storage, () => "anna");
    a.remember("search", "/search", { words: "shepherd", top: 0 });
    a.save();
    expect(tabMemory(storage, () => "bo").recall("search", "/search")).toBeNull();
  });

  it("is gone once signed out, also what waited to be written", () => {
    const storage = device();
    const m = tabMemory(storage, () => "anna");
    m.remember("search", "/search", { words: "shepherd", top: 0 });
    m.save();
    m.remember("search", "/search", { words: "shepherds", top: 0 });
    m.clear();
    m.save();
    expect(storage.getItem(MEMORY_KEY)).toBeNull();
    expect(m.recall("search", "/search")).toBeNull();
  });

  it("keeps the newest lists only", () => {
    const m = tabMemory(null, () => null);
    for (let i = 0; i <= MAX_SPOTS; i++) m.remember("notes", `/notes?book=${i}`, { top: i });
    expect(m.recall("notes", "/notes?book=0")).toBeNull();
    expect(m.recall("notes", `/notes?book=${MAX_SPOTS}`)).toEqual({ top: MAX_SPOTS });
  });

  it("survives rubbish in storage", () => {
    for (const bad of ["{", "3", '{"user":null,"read":3}', '{"user":null,"read":{"href":"/x"}}']) {
      const storage = device();
      storage.setItem(MEMORY_KEY, bad);
      const m = tabMemory(storage, () => null);
      expect(m.recall("read", "/read/JHN/3")).toBeNull();
    }
  });

  it("drops what pointed at a verse or a note from the address", () => {
    expect(keptHref("read", { pathname: "/read/JHN/3", search: "?v=16&note=a&p=2" })).toBe("/read/JHN/3?p=2");
    expect(keptHref("read", { pathname: "/read/JHN/3", search: "?v=16" })).toBe("/read/JHN/3");
    expect(keptHref("notes", { pathname: "/notes", search: "?book=JHN" })).toBe("/notes?book=JHN");
    expect(spotAddress("read", { pathname: "/read/JHN/3", search: "?p=2" })).toBe("/read/JHN/3");
    expect(spotAddress("notes", { pathname: "/notes", search: "?book=JHN" })).toBe("/notes?book=JHN");
  });

  it("a link to a verse or a note wins", () => {
    expect(asksForPlace("?v=16")).toBe(true);
    expect(asksForPlace("?note=a&mark=b")).toBe(true);
    expect(asksForPlace("?p=2")).toBe(false);
  });
});

describe("Back and the tabs", () => {
  const JHN = "/read/JHN/3";
  it("from Read a tab lies over it", () => {
    expect(planSwitch([JHN], 0, "notes", JHN)).toEqual({ back: 0, then: "push" });
  });
  it("from tab to tab nothing piles up", () => {
    expect(planSwitch([JHN, "/notes"], 1, "settings", JHN)).toEqual({ back: 0, then: "replace" });
    expect(planSwitch([JHN, "/notes", "/notes?book=JHN"], 2, "settings", JHN)).toEqual({ back: 1, then: "replace" });
  });
  it("to Read is back to it", () => {
    expect(planSwitch([JHN, "/notes", "/notes?book=JHN"], 2, "read", `${JHN}?p=2`)).toEqual({ back: 2, then: "stay" });
  });
  it("to a chapter read since then: in the old one's place", () => {
    expect(planSwitch([JHN, "/search", "/read/ACT/1"], 1, "read", "/read/ACT/1")).toEqual({ back: 1, then: "replace" });
  });
  it("opened on another tab: Read is put under", () => {
    expect(planSwitch(["/notes"], 0, "settings", JHN)).toEqual({ back: 0, then: "push", putRead: true });
    expect(planSwitch([null, "/notes"], 1, "read", JHN)).toEqual({ back: 0, then: "replace" });
  });
  it("back to Read before the other tab had loaded: no second copy", () => {
    expect(planSwitch([JHN], 0, "read", JHN)).toEqual({ back: 0, then: "replace" });
  });
  it("signed out: Back from sign-in is the page it was asked on", () => {
    expect(planSwitch(["/settings"], 0, "search", JHN, false)).toEqual({ back: 0, then: "push" });
    expect(planSwitch(["/settings"], 0, "read", JHN, false)).toEqual({ back: 0, then: "push" });
    expect(planSwitch([JHN, "/settings"], 1, "search", JHN, false)).toEqual({ back: 0, then: "push" });
  });
  it("signed out: Notes and Settings, one entry each", () => {
    expect(planSwitch(["/settings"], 0, "notes", JHN, false)).toEqual({ back: 0, then: "push" });
    expect(planSwitch(["/settings", "/notes"], 1, "settings", JHN, false)).toEqual({ back: 1, then: "stay" });
  });
  it("up to the tab's first page", () => {
    expect(planUp([JHN, "/notes", "/notes?book=JHN"], 2, "/notes")).toEqual({ back: 1, then: "stay" });
    expect(planUp([JHN, "/notes?book=JHN"], 1, "/notes")).toEqual({ back: 0, then: "replace" });
    expect(planUp([JHN, "/settings", "/privacy", "/copyright"], 3, "/settings")).toEqual({ back: 2, then: "stay" });
  });
  it("from an open note up to its list", () => {
    expect(planUp([JHN, "/notes", "/notes?book=JHN", "/notes/a?book=JHN"], 3, "/notes?book=JHN")).toEqual({ back: 1, then: "stay" });
  });
});

describe("the current tab's word", () => {
  // Widths at 1px of Geist 600
  const READ = 2.4;
  const DA_SETTINGS = 6.3;
  it("beside its icon at 14, 13 on a small phone", () => {
    expect(wordFit({ row: 282, narrow: false, perPx: READ, rem: 16 })).toEqual({ size: 14, under: false });
    expect(wordFit({ row: 220, narrow: true, perPx: READ, rem: 16 })).toEqual({ size: 13, under: false });
  });
  it("large text: to 16, where it fits", () => {
    expect(wordFit({ row: 282, narrow: false, perPx: READ, rem: 32 })).toEqual({ size: 16, under: false });
    expect(wordFit({ row: 252, narrow: false, perPx: DA_SETTINGS + 2, rem: 32 }).size).toBeLessThan(16);
  });
  it("too long: under the icon", () => {
    expect(wordFit({ row: 220, narrow: true, perPx: DA_SETTINGS, rem: 16 })).toEqual({ size: 12, under: true });
    expect(wordFit({ row: 220, narrow: true, perPx: 9.5, rem: 32 })).toEqual({ size: 11, under: true });
  });
});

describe("the keyboard", () => {
  const page = { page: 800, seen: 800, above: 0, tallest: 800, typing: false };
  it("is down, also with a hardware keyboard's bar or the browser's own", () => {
    expect(keyboardCover(page)).toBeNull();
    expect(keyboardCover({ ...page, seen: 700, typing: true })).toBeNull();
  });
  it("covers the bottom, less what the page was moved up", () => {
    expect(keyboardCover({ ...page, seen: 480 })).toBe(320);
    expect(keyboardCover({ ...page, seen: 480, above: 100 })).toBe(220);
  });
  it("or shrinks the page: only while a field has focus", () => {
    expect(keyboardCover({ ...page, page: 480, seen: 480, typing: true })).toBe(0);
    expect(keyboardCover({ ...page, page: 480, seen: 480 })).toBeNull();
  });
});
