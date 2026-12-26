import { describe, expect, it } from "vitest";
import type { NoteAnchor } from "@biblestdy/shared";
import * as vz from "@biblestdy/shared/versification";
import { makeLocalizer } from "../reader/localizer";
import { overviewRows } from "./note-list";
import { attachedOnly, eachOnce, snippetMax } from "./verse-rows";

const translation = (id: string) => ({ id, name: id, abbreviation: id, language: id === "BPH" ? "da" : "en" });
const bph = makeLocalizer(vz, [translation("WEB"), translation("BPH")] as never, "BPH");
const anchor = (book: string, chapter: number, verse: number, translationId = "WEB"): NoteAnchor => ({
  id: `${book}${chapter}${verse}`, translationId, book, chapter, startVerse: verse, startWord: 0, endVerse: verse, endWord: 3,
});

describe("attachedOnly", () => {
  const loose = (body: string, ...anchors: NoteAnchor[]) => [...attachedOnly(overviewRows(body, anchors), bph)];
  it("a verse attached to the note that its text doesn't cite", () => {
    expect(loose("Nothing here", anchor("JHN", 3, 16))).toHaveLength(1);
    expect(loose("[Joh 3,16](bible:JHN.3.16)", anchor("JHN", 3, 16))).toEqual([]);
    expect(loose("[Joh 3,14-18](bible:JHN.3.14-18)", anchor("JHN", 3, 16))).toEqual([]);
    expect(loose("[Joh 3,17](bible:JHN.3.17)", anchor("JHN", 3, 16))).toHaveLength(1);
  });
  it("in either numbering: Danish Mal 3,23 is English Mal 4:5", () => {
    expect(loose("[Mal 3,23](bible:MAL.4.5)", anchor("MAL", 3, 23, "BPH"))).toEqual([]);
    expect(loose("[Mal 3,18](bible:MAL.3.18)", anchor("MAL", 3, 23, "BPH"))).toHaveLength(1);
  });
  it("a chapter in the text isn't its verses", () => {
    expect(loose("[Joh 3](bible:JHN.3)", anchor("JHN", 3, 16))).toHaveLength(1);
  });
});

describe("eachOnce", () => {
  const keys = (body: string, ...anchors: NoteAnchor[]) => eachOnce(overviewRows(body, anchors), bph).map((r) => r.key[0]);
  it("a passage attached and in the text is one row, in either numbering", () => {
    expect(keys("[Joh 3,16](bible:JHN.3.16)", anchor("JHN", 3, 16))).toEqual(["t"]);
    expect(keys("[Mal 3,23](bible:MAL.4.5)", anchor("MAL", 3, 23, "BPH"))).toEqual(["t"]);
  });
  it("another passage keeps its own row, also one inside a longer citation", () => {
    expect(keys("[Joh 3,14-18](bible:JHN.3.14-18)", anchor("JHN", 3, 16))).toEqual(["t", "m"]);
    expect(keys("Nothing", anchor("JHN", 3, 16))).toEqual(["m"]);
  });
});

describe("snippetMax", () => {
  it("a verse or a few are shown whole; a chapter and a long stretch are cut", () => {
    expect(snippetMax({ book: "JHN", chapter: 3, verse: 16 })).toBe(Infinity);
    expect(snippetMax({ book: "JHN", chapter: 3, verse: 16, endVerse: 18 })).toBe(Infinity);
    expect(snippetMax({ book: "JHN", chapter: 3, verse: 1, endVerse: 21 })).toBeLessThan(1000);
    expect(snippetMax({ book: "JHN", chapter: 3 })).toBeLessThan(1000);
    expect(snippetMax({ book: "ISA", chapter: 52, verse: 13, endChapter: 53, endVerse: 14 })).toBeLessThan(1000);
  });
});
