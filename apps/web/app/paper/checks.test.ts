import type { PaperCheck } from "@biblestdy/shared";
import { describe, expect, it } from "vitest";
import { answersOf, asksThePhoto, firstOpen, hardToRead, questionOf, remarksPlace } from "./checks";

const check = (over: Partial<PaperCheck>): PaperCheck => ({
  id: "c", kind: "word", pageId: "p", quote: "fuglen", before: "", after: "", alternatives: [], done: false, ...over,
});
const kinds = (c: PaperCheck, found = true) => answersOf(c, found).map((a) => a.kind);

describe("remarksPlace", () => {
  it("says what was left out on the visit the page came in, until seen", () => {
    expect(remarksPlace({ asking: false, first: true, seen: false })).toBe("row");
    expect(remarksPlace({ asking: false, first: true, seen: true })).toBeNull();
  });
  it("waits for the questions where the row has no room", () => {
    expect(remarksPlace({ asking: false, first: true, seen: false, waits: true })).toBeNull();
    expect(remarksPlace({ asking: true, first: true, seen: false, waits: true })).toBe("question");
  });
  it("later stands with the questions, never over a note at rest", () => {
    expect(remarksPlace({ asking: false, first: false, seen: false })).toBeNull();
    expect(remarksPlace({ asking: true, first: false, seen: false })).toBe("question");
    expect(remarksPlace({ asking: true, first: true, seen: true })).toBe("question");
  });
});

describe("a check's question and answers", () => {
  it("word: yes, the other readings, or type it", () => {
    const c = check({ alternatives: ["fuglene", "faglen", "x"] });
    expect(questionOf(c, true)).toEqual({ key: "word", quote: "fuglen" });
    expect(kinds(c)).toEqual(["yes", "alternative", "alternative", "fix"]);
  });
  it("verse: with a suggestion, and without", () => {
    const c = check({ kind: "verse", quote: "v. 5", suggestion: { href: "bible:LEV.14.5", label: "3 Mos 14,5" } });
    expect(questionOf(c, true)).toEqual({ key: "verse", quote: "v. 5", label: "3 Mos 14,5" });
    expect(kinds(c)).toEqual(["link", "otherVerse", "leave"]);
    const open = check({ kind: "verse", quote: "v. 5" });
    expect(questionOf(open, true).key).toBe("verseOpen");
    expect(kinds(open)).toEqual(["pickVerse", "leave"]);
  });
  it("unreadable: write it or leave it", () => {
    expect(kinds(check({ kind: "unreadable" }))).toEqual(["write", "leave"]);
  });
  it("book: the likely ones once each, always another and none", () => {
    expect(answersOf(check({ kind: "book", quote: "", books: ["LEV", "LEV"] }), false)).toEqual([
      { kind: "book", book: "LEV" }, { kind: "otherBook" }, { kind: "noBook" },
    ]);
    expect(kinds(check({ kind: "book" }))).toEqual(["pickBook", "noBook"]);
  });
  it("words that are gone can only be put aside", () => {
    for (const kind of ["word", "unreadable", "verse"] as const) {
      expect(questionOf(check({ kind }), false).key).toBe("lost");
      expect(kinds(check({ kind }), false)).toEqual(["done"]);
    }
  });
});

it("a phone asks under the photo about words, not about books and verses", () => {
  const kinds = (["word", "unreadable", "verse", "book"] as const).filter((kind) => asksThePhoto(check({ kind })));
  expect(kinds).toEqual(["word", "unreadable"]);
  expect(asksThePhoto(undefined)).toBe(false);
});

it("starts at the first one not answered", () => {
  expect(firstOpen([check({ done: true }), check({})])).toBe(1);
  expect(firstOpen([check({ done: true })])).toBe(0);
});

it("a page is hard to read when over a quarter of its words are in doubt", () => {
  const checks = [check({}), check({ kind: "unreadable" }), check({ kind: "verse" }), check({ kind: "book" })];
  expect(hardToRead({ checks }, "en to tre fire fem seks syv otte")).toBe(false);
  expect(hardToRead({ checks }, "en to tre fire fem seks syv")).toBe(true);
  expect(hardToRead({ checks: [] }, "")).toBe(false);
});
