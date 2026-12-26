import { describe, expect, it } from "vitest";
import { notesHref, parseListView, passageView, type ListView } from "./list-view";

const parse = (query: string) => parseListView(new URLSearchParams(query));

describe("the Notes list's view in the URL", () => {
  it.each<[string, ListView]>([
    ["", { kind: "home" }],
    ["book=LEV", { kind: "book", book: "LEV" }],
    ["book=lev", { kind: "book", book: "LEV" }],
    ["book=all", { kind: "all" }],
    ["book=none", { kind: "none" }],
    ["book=XYZ", { kind: "home" }],
    ["topic=n%C3%A5de", { kind: "topic", topic: "nåde" }],
    ["topic=", { kind: "home" }],
    ["book=ROM&chapter=8", { kind: "passage", book: "ROM", chapter: 8 }],
    ["book=ROM&chapter=8&verse=28", { kind: "passage", book: "ROM", chapter: 8, verse: 28 }],
    ["book=ROM&chapter=8&verse=28-30", { kind: "passage", book: "ROM", chapter: 8, verse: 28, endVerse: 30 }],
    ["book=ROM&chapter=8&verse=28-end", { kind: "passage", book: "ROM", chapter: 8, verse: 28, endVerse: Infinity }],
    // Nonsense falls back a step
    ["book=ROM&chapter=8&verse=30-28", { kind: "passage", book: "ROM", chapter: 8, verse: 30 }],
    ["book=ROM&chapter=8&verse=x", { kind: "passage", book: "ROM", chapter: 8 }],
    ["book=ROM&chapter=17", { kind: "book", book: "ROM" }],
    ["book=ROM&chapter=0", { kind: "book", book: "ROM" }],
    // Hebrew numbering: Joel has four chapters
    ["book=JOL&chapter=4", { kind: "passage", book: "JOL", chapter: 4 }],
    ["chapter=8", { kind: "home" }],
    // Topic chips everywhere link with ?topic= alone; it wins
    ["topic=bøn&book=LEV", { kind: "topic", topic: "bøn" }],
  ])("?%s", (query, view) => {
    expect(parse(query)).toEqual(view);
  });

  it("round-trips, with a note open too", () => {
    const views: ListView[] = [
      { kind: "home" },
      { kind: "all" },
      { kind: "none" },
      { kind: "book", book: "1CO" },
      { kind: "topic", topic: "bøn & faste" },
      { kind: "passage", book: "ROM", chapter: 8 },
      { kind: "passage", book: "ROM", chapter: 8, verse: 28, endVerse: 30 },
      { kind: "passage", book: "ROM", chapter: 8, verse: 28, endVerse: Infinity },
    ];
    for (const view of views) {
      const url = new URL(notesHref(view, "n1"), "http://x");
      expect(url.pathname).toBe("/notes/n1");
      expect(parseListView(url.searchParams)).toEqual(view);
    }
    expect(notesHref({ kind: "home" })).toBe("/notes");
  });

  it("across chapters: the first chapter's part", () => {
    expect(passageView({ book: "ROM", chapter: 8, verse: 28, endChapter: 9, endVerse: 5 })).toEqual({ kind: "passage", book: "ROM", chapter: 8, verse: 28, endVerse: Infinity });
    expect(passageView({ book: "ROM", chapter: 8, verse: 28, endChapter: 8, endVerse: 30 })).toEqual({ kind: "passage", book: "ROM", chapter: 8, verse: 28, endVerse: 30 });
    expect(passageView({ book: "JUD" })).toEqual({ kind: "passage", book: "JUD", chapter: 1 });
  });
});
