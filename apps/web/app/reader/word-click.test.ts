import { describe, expect, it } from "vitest";
import { anchorOf, eraseClick, notesAtWord, notesInStroke, wordClick } from "./word-click";

const base = { translationId: "web", book: "JHN", chapter: 3 };
const span = (sv: number, sw: number, ev: number, ew: number) => ({
  ...base,
  startVerse: sv,
  startWord: sw,
  endVerse: ev,
  endWord: ew,
});
const note = (id: string, noteId: string, title: string, s: ReturnType<typeof span>, verseLevel = false) => ({
  ...s,
  id,
  noteId,
  title,
  verseLevel,
});
const pen = { id: "p1", text: null };
const written = { id: "a1", text: "Look here" };
const gold = { id: "h1", color: "gold" };

describe("notesAtWord", () => {
  const marks = [
    note("x", "n1", "Bronze serpent", span(14, 0, 15, 9)),
    note("y", "n2", "Born again", span(14, 2, 14, 4)),
    note("z", "n1", "Bronze serpent", span(14, 0, 14, 12), true),
  ];
  it("lists each note once, the most specific link first", () => {
    expect(notesAtWord(marks, { verse: 14, word: 3 }).map((n) => n.noteId)).toEqual(["n2", "n1"]);
  });
  it("misses words outside every link", () => {
    expect(notesAtWord(marks, { verse: 16, word: 0 })).toEqual([]);
  });
});

describe("wordClick (C3)", () => {
  const one = [{ noteId: "n1", title: "Bronze serpent" }];
  const verse = [{ noteId: "n3", title: "God so loved" }];

  it("a word with only note links is plain text: its verse's icon opens them", () => {
    expect(wordClick({ annotation: null, highlight: null, notes: one })).toEqual({ kind: "none" });
  });
  it("a highlight under a note link opens the highlight's menu, with the note as a row", () => {
    expect(wordClick({ annotation: null, highlight: gold, notes: one })).toEqual({
      kind: "inkMenu",
      annotation: null,
      highlight: gold,
      notes: [{ noteId: "n1", title: "Bronze serpent" }],
    });
  });
  it("a pen mark on a highlight opens one menu for both, with the note as a row", () => {
    expect(wordClick({ annotation: pen, highlight: gold, notes: one })).toMatchObject({
      kind: "inkMenu",
      annotation: pen,
      highlight: gold,
      notes: [{ noteId: "n1" }],
    });
  });
  it("margin text always opens its own sheet, with the note and the highlight there", () => {
    expect(wordClick({ annotation: written, highlight: null, notes: [] })).toEqual({
      kind: "margin",
      annotation: written,
      highlight: null,
      notes: [],
    });
    expect(wordClick({ annotation: written, highlight: gold, notes: one })).toEqual({
      kind: "margin",
      annotation: written,
      highlight: gold,
      notes: [{ noteId: "n1", title: "Bronze serpent" }],
    });
  });
  it("plain words: nothing", () => {
    expect(wordClick({ annotation: null, highlight: null, notes: [] })).toEqual({ kind: "none" });
  });
});

describe("eraseClick", () => {
  const one = [{ noteId: "n1", title: "Bronze serpent" }];
  it("erases the reader's ink even under a note link", () => {
    expect(eraseClick({ annotation: pen, highlight: gold, notes: one })).toEqual({ kind: "annotation", annotation: pen });
    expect(eraseClick({ annotation: null, highlight: gold, notes: one })).toEqual({ kind: "highlight", highlight: gold });
  });
  it("never erases a link", () => {
    expect(eraseClick({ annotation: null, highlight: null, notes: one })).toEqual({ kind: "none" });
  });
  it("plain words: nothing", () => {
    expect(eraseClick({ annotation: null, highlight: null, notes: [] })).toEqual({ kind: "none" });
  });
});

describe("notesInStroke", () => {
  it("finds the notes a stroke crosses, once each", () => {
    const marks = [
      note("x", "n1", "A", span(14, 0, 14, 5)),
      note("y", "n1", "A", span(16, 0, 16, 3)),
      note("z", "n2", "B", span(17, 0, 17, 3)),
    ];
    expect(notesInStroke(marks, span(14, 4, 16, 1))).toEqual([{ noteId: "n1", title: "A" }]);
    expect(notesInStroke(marks, span(15, 0, 15, 3))).toEqual([]);
  });
});

describe("anchorOf", () => {
  it("keeps only the anchor's fields", () => {
    expect(anchorOf({ ...span(3, 1, 3, 2), id: "h1", color: "gold" } as never)).toEqual(span(3, 1, 3, 2));
  });
});
