import { describe, expect, it } from "vitest";
import { notesHref, parseListView, type ListView } from "./list-view";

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
    ];
    for (const view of views) {
      const url = new URL(notesHref(view, "n1"), "http://x");
      expect(url.pathname).toBe("/notes/n1");
      expect(parseListView(url.searchParams)).toEqual(view);
    }
    expect(notesHref({ kind: "home" })).toBe("/notes");
  });
});
