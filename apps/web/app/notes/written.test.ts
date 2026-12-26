import { bookName, type Annotation, type Note, type Translation } from "@biblestdy/shared";
import * as place from "@biblestdy/shared/note-place";
import * as vz from "@biblestdy/shared/versification";
import { describe, expect, it, vi } from "vitest";
import { makeLocalizer } from "../reader/localizer";
import { byRecent, countWritten, inVerseOrder, keepOrder, searchWritten, written, writtenMargin, writtenNote } from "./written";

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
const margin = (id: string, at: ReturnType<typeof anchor>, over: Partial<Annotation> = {}): Annotation => ({ ...at, id, text: "x", updatedAt: T, ...over });
const da = (id: string) => bookName(id, "da");
const translations = [
  { id: "WEB", abbreviation: "WEB" },
  { id: "BPH", abbreviation: "BPH" },
] as Translation[];
const bph = makeLocalizer(vz, translations, "BPH");

describe("written", () => {
  it("notes and margin notes in one list, last edited first; pen marks without words are left out", () => {
    const list = written(
      [note("n1", { updatedAt: "2026-01-01" }), note("n2", { updatedAt: "2026-03-01" })],
      [margin("m1", anchor("ROM", 8, 28), { updatedAt: "2026-02-01" }), margin("m2", anchor("ROM", 8, 1), { text: "  " }), margin("m3", anchor("ROM", 8, 1), { text: null })],
    );
    expect(list.map((w) => w.id)).toEqual(["n2", "m1", "n1"]);
    expect(countWritten(list)).toEqual({ notes: 2, margins: 1 });
  });
  it("a margin note stands under its book and is counted there", () => {
    expect(place.shelvesOf(writtenMargin(margin("m", anchor("ROM", 8, 28))))).toEqual(["ROM"]);
  });
});

describe("inVerseOrder", () => {
  it("by the first verse in the chapter, in the numbers being read; the whole chapter first", () => {
    const at = { book: "MAL", chapter: 3, abbr: "BPH" };
    const abbrOf = (id: string) => id;
    const items = [
      writtenMargin(margin("late", anchor("MAL", 4, 5))),
      writtenMargin(margin("first", anchor("MAL", 3, 1))),
      writtenNote(note("whole", { about: { book: "MAL", chapter: 3, scheme: "org" } })),
      writtenMargin(margin("mid", { ...anchor("MAL", 3, 19), translationId: "BPH" })),
    ];
    expect(inVerseOrder(items, at, place, abbrOf).map((w) => w.id)).toEqual(["whole", "first", "mid", "late"]);
  });
});

describe("byRecent", () => {
  it("last edit first, the given list untouched", () => {
    const list = [{ updatedAt: "2026-01-02" }, { updatedAt: "2026-03-01" }, { updatedAt: "2026-02-01" }];
    expect(byRecent(list).map((n) => n.updatedAt)).toEqual(["2026-03-01", "2026-02-01", "2026-01-02"]);
    expect(list[0].updatedAt).toBe("2026-01-02");
  });
});

describe("searchWritten", () => {
  const notes = [
    note("a", { title: "Sermon: God so loved", anchors: [anchor("JHN", 3, 16), anchor("ROM", 5, 8)], tags: [{ id: "t1", name: "nåde" }] }),
    note("b", { title: "In the beginning", body: "John 1 echoes this", anchors: [anchor("GEN", 1, 1)] }),
    note("c", { title: "Draft", body: "no passages yet", about: { book: "LEV", chapter: 14, scheme: "org" } }),
    note("d", { title: "Elijah", body: "See [Mal 4:5](bible:MAL.4.5)" }),
  ];
  const find = (query: string) => searchWritten(notes.map(writtenNote), query, { bookName: da, locale: "da", localizer: bph }).map((n) => n.id);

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
    const search = (query: string, localizer: typeof bph | null = bph) => searchWritten([writtenNote(read)], query, { bookName: da, locale: "da", localizer }).length;
    expect(search("mal")).toBe(1);
    const once = text.mock.calls.length;
    expect([search("mala"), search("malak"), search("malak 3"), search("xx")]).toEqual([1, 1, 1, 0]);
    expect(text).toHaveBeenCalledTimes(once);
    expect(search("malak 3", null)).toBe(0);
    expect(searchWritten([writtenNote({ ...read, title: "Ny titel" })], "ny titel", { bookName: da, locale: "da", localizer: bph })).toHaveLength(1);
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

describe("keepOrder", () => {
  const n = (id: string) => ({ id });
  it("an edited note (now first by last edit) stays where it was", () => {
    expect(keepOrder([n("b"), n("a"), n("c")], ["a", "b", "c"]).map((x) => x.id)).toEqual(["a", "b", "c"]);
  });
  it("a note new since the view was entered comes first; deleted ones drop out", () => {
    expect(keepOrder([n("new"), n("a"), n("c")], ["a", "b", "c"]).map((x) => x.id)).toEqual(["new", "a", "c"]);
  });
});

describe("searchWritten, margin notes", () => {
  const items = [
    writtenMargin(margin("m1", anchor("MAL", 4, 5), { text: "Elias igen", quote: "I will send you Elijah" })),
    writtenNote(note("n1", { title: "Elias på bjerget" })),
  ];
  const find = (q: string) => searchWritten(items, q, { bookName: da, locale: "da", localizer: bph }).map((w) => w.id);
  it("by its text, the words it stands at, and its verse in either numbering", () => {
    expect(find("elias")).toEqual(["m1", "n1"]);
    expect(find("elijah")).toEqual(["m1"]);
    expect(find("malakias 4,5")).toEqual(["m1"]);
    expect(find("malakias 3,23")).toEqual(["m1"]);
  });
});
