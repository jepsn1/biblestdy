import type { Verse } from "@biblestdy/shared";
import { describe, expect, it } from "vitest";
import type { NoteMark } from "./note-marks";
import { citesMore, markerNotes, noteMarkers, type MarkerNote } from "./note-markers";

const verses: Verse[] = [1, 2, 3, 4].map((verse) => ({ verse, text: "some words here" }));
const mark = (noteId: string, from: number, to = from, over: Partial<NoteMark> = {}): NoteMark => ({
  id: `${noteId}${from}-${to}`, noteId, title: noteId.toUpperCase(), translationId: "WEB", book: "JHN", chapter: 3,
  startVerse: from, startWord: 0, endVerse: to, endWord: 2, ...over,
});
const ids = (list: MarkerNote[]) => list.map((n) => n.noteId).join();
const run = (...marks: NoteMark[]) => Object.fromEntries([...noteMarkers(marks, verses)].map(([v, m]) => [v, [ids(m.chapter), ids(m.verse)]]));

describe("where the icons stand", () => {
  it("on every verse of a range", () => expect(run(mark("a", 2, 4))).toEqual({ 2: ["", "a"], 3: ["", "a"], 4: ["", "a"] }));
  it("a note once a verse, the closest reference first", () => {
    expect(run(mark("a", 2, 4), mark("b", 3), mark("b", 3, 3, { id: "again", startWord: 1 }))).toEqual({ 2: ["", "a"], 3: ["", "b,a"], 4: ["", "a"] });
    expect(noteMarkers([mark("a", 2, 4), mark("a", 3)], verses).get(3)!.verse[0].marks.map((m) => m.id)).toEqual(["a3-3", "a2-4"]);
  });
  it("the whole chapter: at the chapter number only, which is verse 1's too", () =>
    expect(run(mark("all", 1, 4, { wholeChapter: true }), mark("one", 1))).toEqual({ 1: ["all", "one"] }));
  it("a range over all its verses is the whole chapter", () => expect(run(mark("a", 1, 4))).toEqual({ 1: ["a", ""] }));
  it("a chapter of one verse has no range", () =>
    expect(noteMarkers([mark("a", 1)], verses.slice(0, 1)).get(1)).toMatchObject({ chapter: [], verse: [{ noteId: "a" }] }));
  it("a bridge's stored verse stands for all it prints", () =>
    expect([...noteMarkers([mark("a", 1, 3)], [verses[0], { verse: 3, label: "3-4", text: "x" }, verses[3]]).keys()]).toEqual([1, 3]));
});

describe("what is listed at one", () => {
  it("counts a note once, though it cites the chapter and the verse", () =>
    expect(markerNotes(noteMarkers([mark("a", 1, 4), mark("a", 1), mark("b", 1)], verses).get(1)!)).toHaveLength(2));
  it("says the reference when it is more than the verse", () => {
    expect(citesMore(mark("a", 2), false)).toBe(false);
    expect(citesMore(mark("a", 2, 3), false)).toBe(true);
    // The last verse, and on into the next chapter
    expect(citesMore(mark("a", 4, 4, { ref: { book: "JHN", chapter: 3, verse: 4, endChapter: 4, endVerse: 2 } }), false)).toBe(true);
    expect(citesMore(mark("a", 1, 1, { ref: { book: "JHN", chapter: 2, verse: 20, endChapter: 3, endVerse: 1 } }), false)).toBe(true);
    expect(citesMore(mark("a", 1, 4), true)).toBe(false);
  });
});
