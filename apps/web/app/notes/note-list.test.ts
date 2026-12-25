import { describe, expect, it, vi } from "vitest";
import { bookName, parseReference, type Chapter, type Note, type ScriptureRef, type Translation } from "@biblestdy/shared";
import * as vz from "@biblestdy/shared/versification";
import { makeLocalizer } from "../reader/localizer";
import {
  anchorForReference,
  anchorLabel,
  byRecent,
  cutSnippet,
  keepOrder,
  notePreview,
  noteRefLabels,
  noteTitle,
  headedBy,
  overviewRows,
  referenceLabel,
  refSnippet,
  searchNotes,
  snippetChapters,
} from "./note-list";

const T = "2026-11-01T00:00:00.000Z";
const anchor = (book: string, chapter: number, startVerse: number, endVerse = startVerse) => ({
  id: `${book}${chapter}${startVerse}`,
  translationId: "WEB",
  book,
  chapter,
  startVerse,
  startWord: 0,
  endVerse,
  endWord: 3,
});
const note = (id: string, over: Partial<Note>): Note => ({ id, title: "", body: "", anchors: [], refs: [], about: null, updatedAt: T, ...over });
const da = (id: string) => bookName(id, "da");
const en = (id: string) => bookName(id, "en");

describe("noteTitle", () => {
  it("is the title when there is one", () => {
    expect(noteTitle({ title: " Grace ", body: "x" }, "Untitled")).toBe("Grace");
  });
  it("falls back to the first written line, markdown stripped", () => {
    expect(noteTitle({ title: "", body: "\n\n## Born **anew**\nmore" }, "Untitled")).toBe("Born anew");
  });
  it("is the untitled label for an empty note", () => {
    expect(noteTitle({ title: "", body: "  \n" }, "Untitled")).toBe("Untitled");
  });
});

describe("anchorLabel", () => {
  it("speaks the UI language: Danish names and comma", () => {
    expect(anchorLabel(anchor("JHN", 3, 16, 18), da, "da")).toBe("Johannes 3,16–18");
    expect(anchorLabel(anchor("ROM", 5, 8), en, "en")).toBe("Romans 5:8");
  });
});

describe("referenceLabel", () => {
  it.each([
    ["da", "chapter", { book: "JHN", chapter: 3 }, "Johannes 3"],
    ["da", "single verse", { book: "JHN", chapter: 3, verse: 16 }, "Johannes 3,16"],
    ["da", "range", { book: "JHN", chapter: 3, verse: 14, endVerse: 15 }, "Johannes 3,14–15"],
    ["da", "cross-chapter range", { book: "JHN", chapter: 3, verse: 36, endChapter: 4, endVerse: 2 }, "Johannes 3,36–4,2"],
    ["da", "book only", { book: "GEN" }, "1 Mosebog"],
    ["en", "chapter", { book: "JHN", chapter: 3 }, "John 3"],
    ["en", "single verse", { book: "JHN", chapter: 3, verse: 16 }, "John 3:16"],
    ["en", "range", { book: "JHN", chapter: 3, verse: 14, endVerse: 15 }, "John 3:14–15"],
    ["en", "cross-chapter range", { book: "JHN", chapter: 3, verse: 36, endChapter: 4, endVerse: 2 }, "John 3:36–4:2"],
    ["en", "book only", { book: "GEN" }, "Genesis"],
  ] as const)("%s %s", (locale, _, ref, want) => {
    expect(referenceLabel(ref, locale === "da" ? da : en, locale)).toBe(want);
  });
  it("round-trips through the passage parser (palette, add reference)", () => {
    for (const label of ["Johannes 3,16", "Johannes 3,14–15", "Johannes 3,36–4,2", "1 Mosebog 1"]) {
      const ref = parseReference(label, "da");
      expect(ref && referenceLabel(ref, da, "da")).toBe(label);
    }
    for (const label of ["John 3:16", "John 3:14–15", "1 John 2:1"]) {
      const ref = parseReference(label, "en");
      expect(ref && referenceLabel(ref, en, "en")).toBe(label);
    }
  });
  it("one psalm is singular, the book plural", () => {
    expect(referenceLabel({ book: "PSA", chapter: 23 }, da, "da")).toBe("Salme 23");
    expect(referenceLabel({ book: "PSA", chapter: 23, verse: 1 }, en, "en")).toBe("Psalm 23:1");
    expect(referenceLabel({ book: "PSA" }, da, "da")).toBe("Salmerne");
    expect(referenceLabel({ book: "JAS", chapter: 1 }, da, "da")).toBe("Jakobsbrevet 1");
    expect(referenceLabel({ book: "JUD", chapter: 1, verse: 3 }, da, "da")).toBe("Judasbrevet 1,3");
    for (const label of ["Salme 23,1", "Jakobsbrevet 1", "Judasbrevet 1,3"]) {
      const ref = parseReference(label, "da");
      expect(ref && referenceLabel(ref, da, "da")).toBe(label);
    }
    expect(parseReference("Jakobsbrev 1", "da")).toEqual({ book: "JAS", chapter: 1 });
  });
  it("a one-verse range reads as the verse", () => {
    expect(referenceLabel({ book: "PSA", chapter: 23, verse: 1, endVerse: 1 }, da, "da")).toBe("Salme 23,1");
  });
});

/** Reading a Danish Bible (BPH numbers the Old Testament the Hebrew way). */
const bph = makeLocalizer(vz, [{ id: "BPH", abbreviation: "BPH" }, { id: "WEB", abbreviation: "WEB" }] as Translation[], "BPH");

describe("byRecent", () => {
  it("last edit first, the given list untouched", () => {
    const list = [{ updatedAt: "2026-01-02" }, { updatedAt: "2026-03-01" }, { updatedAt: "2026-02-01" }];
    expect(byRecent(list).map((n) => n.updatedAt)).toEqual(["2026-03-01", "2026-02-01", "2026-01-02"]);
    expect(list[0].updatedAt).toBe("2026-01-02");
  });
});

describe("searchNotes", () => {
  const notes = [
    note("a", { title: "Sermon: God so loved", anchors: [anchor("JHN", 3, 16), anchor("ROM", 5, 8)], tags: [{ id: "t1", name: "nåde" }] }),
    note("b", { title: "In the beginning", body: "John 1 echoes this", anchors: [anchor("GEN", 1, 1)] }),
    note("c", { title: "Draft", body: "no passages yet", about: { book: "LEV", chapter: 14, scheme: "org" } }),
    note("d", { title: "Elijah", body: "See [Mal 4:5](bible:MAL.4.5)" }),
  ];
  const find = (query: string) => searchNotes(notes, query, { bookName: da, locale: "da", localizer: bph }).map((n) => n.id);

  it("keeps the given order, all of them with nothing typed", () => {
    expect(find("  ")).toEqual(["a", "b", "c", "d"]);
  });
  it("finds words in title, text and topics, every word, accents folded", () => {
    expect(find("echoes JOHN")).toEqual(["b"]);
    expect(find("nade")).toEqual(["a"]);
  });
  it("finds a note by its reference, in the reader's language", () => {
    expect(find("romerbrevet 5")).toEqual(["a"]);
    expect(find("1 mosebog")).toEqual(["b"]);
  });
  it("reads a note once for all the letters of a search, again when it or the numbering changes", () => {
    const text = vi.fn(() => "See [Mal 4:5](bible:MAL.4.5)");
    const read = Object.defineProperty(note("e", {}), "body", { get: text, enumerable: true });
    const search = (query: string, localizer: typeof bph | null = bph) => searchNotes([read], query, { bookName: da, locale: "da", localizer }).length;
    expect(search("mal")).toBe(1);
    const once = text.mock.calls.length;
    expect([search("mala"), search("malak"), search("malak 3"), search("xx")]).toEqual([1, 1, 1, 0]);
    expect(text).toHaveBeenCalledTimes(once);
    expect(search("malak 3", null)).toBe(0);
    expect(searchNotes([{ ...read, title: "Ny titel" }], "ny titel", { bookName: da, locale: "da", localizer: bph })).toHaveLength(1);
  });
  it("finds a note by the book and chapter it is about", () => {
    expect(find("3 mosebog")).toEqual(["c"]);
    expect(find("3 mosebog 14")).toEqual(["c"]);
  });
  it("finds a verse by either numbering: English Mal 4:5 is Danish Mal 3,23", () => {
    expect(find("mal 4:5")).toEqual(["d"]);
    expect(find("malakias 3,23")).toEqual(["d"]);
  });
});

describe("notePreview", () => {
  it("is the text, markdown stripped", () => {
    expect(notePreview({ title: "Birds", body: "* one <u>dead</u>\n* one **alive**" })).toBe("one dead · one alive");
  });
  it("keeps lines apart, so a verse and a list number don't run together", () => {
    expect(notePreview({ title: "x", body: "The vine, [v. 5](bible:JHN.15.5 \"written\")\n\n1. abide\n2. bear fruit" })).toBe("The vine, v. 5 · 1. abide · 2. bear fruit");
    expect(notePreview({ title: "x", body: "before\n\n```\ncode\n\nmore\n```\n\nafter" })).toBe("before · after");
  });
  it("doesn't say the title again", () => {
    expect(notePreview({ title: "John 15", body: "[John 15](bible:JHN.15)\n\nThe vine" })).toBe("The vine");
    expect(notePreview({ title: "Lev 14: Clean and unclean", body: "# Lev 14\n\nClean and unclean\n\nTwo birds" })).toBe("Two birds");
    expect(notePreview({ title: "Grace", body: "**Grace.**" })).toBe("");
  });
  it("keeps a line that only begins like the title", () => {
    expect(notePreview({ title: "God", body: "God is love" })).toBe("God is love");
    expect(notePreview({ title: "Grace and peace", body: "Gracious words" })).toBe("Gracious words");
  });
  it("leaves out the line that stands in for a title", () => {
    expect(notePreview({ title: " ", body: "\n# Two birds\nOne is set free" })).toBe("One is set free");
    expect(notePreview({ title: "", body: "Two birds" })).toBe("");
  });
  it("is cut", () => {
    expect(notePreview({ title: "x", body: "abcdef" }, 3)).toBe("abc…");
  });
});

describe("anchorForReference", () => {
  const chapter: Chapter = {
    translationId: "WEB",
    book: "JHN",
    chapter: 3,
    verses: [
      { verse: 1, text: "Now there was a man" },
      { verse: 2, text: "He came to Jesus" },
      { verse: 3, text: "Jesus answered him" },
    ],
  };
  it("a verse covers all its words", () => {
    expect(anchorForReference({ book: "JHN", chapter: 3, verse: 2 }, chapter)).toMatchObject({
      startVerse: 2,
      startWord: 0,
      endVerse: 2,
      endWord: 3,
    });
  });
  it("a chapter alone covers the whole chapter", () => {
    expect(anchorForReference({ book: "JHN", chapter: 3 }, chapter)).toMatchObject({ startVerse: 1, endVerse: 3, endWord: 2 });
  });
  it("a range past the chapter's end stops at its last verse", () => {
    expect(anchorForReference({ book: "JHN", chapter: 3, verse: 2, endVerse: 40 }, chapter)).toMatchObject({ startVerse: 2, endVerse: 3 });
  });
  it("refuses what an anchor can't hold", () => {
    expect(anchorForReference({ book: "JHN" }, chapter)).toBe("noChapter");
    expect(anchorForReference({ book: "JHN", chapter: 3, verse: 2, endChapter: 4, endVerse: 1 }, chapter)).toBe("crossChapter");
    expect(anchorForReference({ book: "JHN", chapter: 3, verse: 9 }, chapter)).toBe("noVerse");
  });
  it("a verse inside a bridge takes the whole bridge (BPH John 3:15 under 14)", () => {
    const bph: Chapter = {
      translationId: "BPH",
      book: "JHN",
      chapter: 3,
      verses: [
        { verse: 13, text: "Ingen er steget op" },
        { verse: 14, label: "14–15", text: "Ligesom Moses løftede slangen op" },
        { verse: 16, text: "For så højt har Gud elsket verden" },
      ],
    };
    expect(anchorForReference({ book: "JHN", chapter: 3, verse: 15 }, bph)).toMatchObject({ startVerse: 14, endVerse: 14, endWord: 4 });
    expect(anchorForReference({ book: "JHN", chapter: 3, verse: 15, endVerse: 16 }, bph)).toMatchObject({ startVerse: 14, endVerse: 16 });
  });
});

describe("keepOrder", () => {
  const n = (id: string) => ({ id });
  it("an edited note (now first by last edit) stays where it was", () => {
    expect(keepOrder([n("b"), n("a"), n("c")], ["a", "b", "c"]).map((x) => x.id)).toEqual(["a", "b", "c"]);
  });
  it("a note new since the view was entered comes first; deleted ones drop out", () => {
    expect(keepOrder([n("new"), n("a"), n("c")], ["a", "b", "c"]).map((x) => x.id)).toEqual(["new", "a", "c"]);
  });
});

describe("overviewRows", () => {
  const body = "See [Rom 8,28](bible:ROM.8.28) and [Joh 3,16](bible:JHN.3.16), again [x](bible:ROM.8.28).";
  it("lists text refs in text order, once each, then marked passages in Bible order", () => {
    const rows = overviewRows(body, [anchor("JHN", 3, 14), anchor("GEN", 1, 1)]);
    expect(rows.map((r) => (r.kind === "text" ? `t ${r.ref.book}${r.ref.chapter}:${r.ref.verse}` : `m ${r.anchor.book}`))).toEqual([
      "t ROM8:28",
      "t JHN3:16",
      "m GEN",
      "m JHN",
    ]);
  });
  it("keeps a marked passage that a text ref also cites (they are different things)", () => {
    expect(overviewRows("[Joh 3,16](bible:JHN.3.16)", [anchor("JHN", 3, 16)])).toHaveLength(2);
  });
  it("has unique keys", () => {
    const rows = overviewRows(body, [anchor("JHN", 3, 16)]);
    expect(new Set(rows.map((r) => r.key)).size).toBe(rows.length);
  });
  it("words from paper are headed by the number they are read with here; a chip's own number stays", () => {
    const heads = (body: string, at: typeof bph | null = bph) =>
      overviewRows(body, []).map((r) => (r.kind === "text" ? referenceLabel(headedBy(r, at?.local(r.ref)), da, "da") : ""));
    const paper = '[v. 23](bible:MAL.4.5 "written")';
    expect(heads(paper)).toEqual(["Malakias 3,23"]);
    expect(heads("[Mal 4,5](bible:MAL.4.5)")).toEqual(["Malakias 4,5"]);
    expect(heads(`${paper} og [Mal 4,5](bible:MAL.4.5)`)).toEqual(["Malakias 4,5"]);
    expect(heads(paper, null)).toEqual(["Malakias 4,5"]);
  });
  it("ignores refs inside code", () => {
    expect(overviewRows("`[a](bible:JHN.3.16)`", [])).toEqual([]);
  });
});

describe("snippetChapters", () => {
  it("text refs quote the reading translation, anchors their own; each chapter once", () => {
    const rows = overviewRows("[a](bible:JHN.3.16) [b](bible:JHN.3.18)", [{ ...anchor("JHN", 3, 14), translationId: "BPH" }]);
    expect(snippetChapters(rows, "WEB")).toEqual([
      { translationId: "WEB", book: "JHN", chapter: 3 },
      { translationId: "BPH", book: "JHN", chapter: 3 },
    ]);
  });
  it("fetches the first 10 distinct chapters only, plus the ones asked for", () => {
    const body = Array.from({ length: 12 }, (_, i) => `[x](bible:PSA.${i + 1})`).join(" ");
    const rows = overviewRows(body, []);
    expect(snippetChapters(rows, "WEB")).toHaveLength(10);
    const asked = new Set(["WEB/PSA/12"]);
    expect(snippetChapters(rows, "WEB", { asked }).map((c) => c.chapter)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12]);
  });
  it("waits for the reading translation for text refs", () => {
    expect(snippetChapters(overviewRows("[a](bible:JHN.3.16)", []), undefined)).toEqual([]);
  });
  it("text refs fetch the chapter they are in here (#163: English Mal 4 is BPH Mal 3); none without a counterpart", () => {
    const rows = overviewRows("[a](bible:MAL.4.5) [b](bible:NEH.7.68)", []);
    const local = (r: ScriptureRef) => vz.localRef(r, "BPH")?.ref ?? null;
    expect(snippetChapters(rows, "BPH", { localize: local })).toEqual([{ translationId: "BPH", book: "MAL", chapter: 3 }]);
  });
});

describe("cutSnippet", () => {
  it("leaves short text alone", () => {
    expect(cutSnippet("For God so loved", 40)).toBe("For God so loved");
  });
  it("cuts on a word boundary with an ellipsis, dropping trailing punctuation", () => {
    expect(cutSnippet("For God so loved the world, that he gave", 28)).toBe("For God so loved the world…");
    expect(cutSnippet("For God so loved the world", 20)).toBe("For God so loved the…");
  });
  it("cuts a single overlong word rather than showing nothing", () => {
    expect(cutSnippet("abcdefghijklmnopqrstuvwxyz", 10)).toBe("abcdefghij…");
  });
});

describe("refSnippet", () => {
  const ch = (verses: { verse: number; label?: string; text: string }[]): Chapter => ({
    translationId: "BPH",
    book: "JHN",
    chapter: 3,
    verses,
    fumsToken: "",
  }) as unknown as Chapter;
  it("quotes the whole bridge a verse sits in", () => {
    const r = refSnippet({ book: "JHN", chapter: 3, verse: 15 }, ch([{ verse: 14, label: "14–15", text: "Som Moses" }, { verse: 16, text: "For så" }]));
    expect(r).not.toBe("notInTranslation");
    if (r !== "notInTranslation") {
      expect(r.text).toBe("Som Moses");
      expect(r.at.bridged).toBe(true);
    }
  });
  it("says when the translation lacks it", () => {
    expect(refSnippet({ book: "MAL", chapter: 4, verse: 1 }, null)).toBe("notInTranslation");
  });
});

describe("noteRefLabels", () => {
  it("counts inline refs too (a note cited only in its text has passages)", () => {
    expect(noteRefLabels(note("a", { body: "[Joh 3,16](bible:JHN.3.16)" }), da, "da")).toEqual(["Johannes 3,16"]);
  });
  it("uses the reading translation's numbers, an anchor's from its own", () => {
    const n = note("a", { body: "[Mal 4:5](bible:MAL.4.5)", anchors: [{ ...anchor("MAL", 4, 1, 2), translationId: "WEB" }, { ...anchor("MAL", 3, 23), id: "x", translationId: "BPH" }] });
    expect(noteRefLabels(n, da, "da", bph)).toEqual(["Malakias 3,23", "Malakias 3,23", "Malakias 3,19–20"]);
  });
});
