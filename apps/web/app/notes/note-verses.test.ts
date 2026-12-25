import type { NoteAnchor, Translation } from "@biblestdy/shared";
import * as vz from "@biblestdy/shared/versification";
import { describe, expect, it } from "vitest";
import { makeLocalizer } from "../reader/localizer";
import { rowVerses, verseHref } from "./note-verses";

const TRANSLATIONS = [
  { id: "BPH", abbreviation: "BPH" },
  { id: "WEB", abbreviation: "WEB" },
] as Translation[];
const bph = makeLocalizer(vz, TRANSLATIONS, "BPH");
const anchor = (over: Partial<NoteAnchor>): NoteAnchor => ({
  id: "a1",
  translationId: "WEB",
  book: "LEV",
  chapter: 14,
  startVerse: 4,
  startWord: 0,
  endVerse: 4,
  endWord: 2,
  ...over,
});
const labels = (body: string, anchors: NoteAnchor[] = [], within?: { book: string; chapter?: number }) =>
  rowVerses({ body, anchors }, bph, "da", within).map((v) => v.label.replace(/\u00a0/g, " "));

describe("rowVerses", () => {
  it("text references first, then marked passages, each place once", () => {
    expect(labels("[v. 5](bible:LEV.14.5) og [Hebr 9,19](bible:HEB.9.19)", [anchor({}), anchor({ id: "a2", startVerse: 5, endVerse: 5 })])).toEqual([
      "3 Mos 14,5",
      "Hebr 9,19",
      "3 Mos 14,4",
    ]);
  });
  it("keeps to a book, or a chapter of it", () => {
    const body = "[a](bible:LEV.14.5) [b](bible:LEV.13.2) [c](bible:HEB.9.19)";
    expect(labels(body, [], { book: "LEV" })).toEqual(["3 Mos 14,5", "3 Mos 13,2"]);
    expect(labels(body, [], { book: "LEV", chapter: 13 })).toEqual(["3 Mos 13,2"]);
  });
  it("chapters are the reading translation's: English Mal 4 is Danish Mal 3", () => {
    expect(labels("[x](bible:MAL.4.5)", [], { book: "MAL", chapter: 3 })).toEqual(["Mal 3,23"]);
    expect(labels("[x](bible:MAL.4.5)", [], { book: "MAL", chapter: 4 })).toEqual([]);
  });
  it("a range over two chapters is in both", () => {
    const body = "[x](bible:ISA.52.13-53.12)";
    expect(labels(body, [], { book: "ISA", chapter: 53 })).toHaveLength(1);
    expect(labels(body, [], { book: "ISA", chapter: 54 })).toHaveLength(0);
  });
});

describe("verseHref", () => {
  it("a text reference reads in the reading translation's chapter, its mark the stored one", () => {
    expect(verseHref("n1", { ref: { book: "MAL", chapter: 4, verse: 5 } }, bph)).toBe("/read/MAL/3?v=23&note=n1&mark=bible%3AMAL.4.5");
  });
  it("a marked passage opens where it was made", () => {
    expect(verseHref("n1", { anchor: anchor({}) }, bph)).toBe("/read/LEV/14?v=4&note=n1&mark=note%3An1%3Aa1");
  });
});
