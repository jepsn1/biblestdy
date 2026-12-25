import type { Anchor } from "@biblestdy/shared";
import { describe, expect, it } from "vitest";
import { EDGE_ZONE, edgeScroll, inAnchor, PILL_CLEAR, PILL_EDGE, PILL_GAP, pillLeft, pillSide, pillTop } from "./held-selection";

describe("held tap-selection (#206)", () => {
  const a = { startVerse: 3, startWord: 4, endVerse: 5, endWord: 1 } as Anchor;

  it("knows the words inside the selection, ends included", () => {
    expect(inAnchor(a, { verse: 3, word: 4 })).toBe(true);
    expect(inAnchor(a, { verse: 4, word: 40 })).toBe(true);
    expect(inAnchor(a, { verse: 5, word: 1 })).toBe(true);
  });

  it("and the words outside it", () => {
    expect(inAnchor(a, { verse: 3, word: 3 })).toBe(false);
    expect(inAnchor(a, { verse: 5, word: 2 })).toBe(false);
    expect(inAnchor(a, { verse: 2, word: 9 })).toBe(false);
  });
});

describe("pill place (#206)", () => {
  const box = (left: number, top: number, w = 40, h = 24) => ({ left, right: left + w, top, bottom: top + h });
  const view = { left: 0, right: 390, top: 50, bottom: 800 };
  const H = 48;
  const side = (now: Parameters<typeof pillSide>[0], top: number, bottom = top, settled = false) =>
    pillSide(now, box(100, top), box(170, bottom), H, view, settled);

  it("starts above the first line, clear of the start handle", () => {
    expect(side(null, 300)).toBe("above");
    expect(pillTop("above", box(100, 300), box(170, 300), H, view)).toBe(300 - PILL_CLEAR - H);
  });
  it("starts below when there is no room above", () => {
    expect(side(null, 100)).toBe("below");
    expect(pillTop("below", box(100, 100), box(170, 100), H, view)).toBe(124 + PILL_CLEAR);
  });
  it("scrolled, it stays on its side while it is in view", () => {
    expect(side("above", 140)).toBe("above");
    expect(side("below", 600)).toBe("below");
  });
  it("crossing the edge, it goes to the other side at once", () => {
    expect(side("above", 130)).toBe("below");
    expect(side("below", 720)).toBe("above");
  });
  it("no room on either side: left alone while scrolling, then at the bottom edge", () => {
    expect(side("above", 20, 760)).toBeNull();
    expect(side("above", 20, 760, true)).toBe("edge");
    expect(pillTop("edge", box(100, 20), box(170, 760), H, view)).toBe(800 - PILL_GAP - H);
  });
  it("from the bottom edge it goes back to a side as soon as there is room", () => {
    expect(side("edge", 200, 780)).toBe("above");
  });
  it("the selection out of sight: it goes with it", () => {
    expect(side("below", 10, 10, true)).toBeNull();
    expect(side("above", 810, 810, true)).toBeNull();
  });
  it("is centred on the selection, 16px from the sides at least", () => {
    expect(pillLeft(box(100, 0), box(170, 0), 200, view)).toBe(155 - 100);
    expect(pillLeft(box(10, 0), box(10, 0), 260, view)).toBe(PILL_EDGE);
    expect(pillLeft(box(350, 0), box(350, 0), 260, view)).toBe(390 - PILL_EDGE - 260);
  });
});

describe("edge auto-scroll while dragging a handle (#206)", () => {
  it("only within 48px of the text's edges", () => {
    expect(edgeScroll(400, 60, 844)).toBe(0);
    expect(edgeScroll(60 + EDGE_ZONE + 1, 60, 844)).toBe(0);
  });
  it("ramps 2 → 14 px a frame towards the edge, up at the top, down at the bottom", () => {
    expect(edgeScroll(60 + EDGE_ZONE - 1, 60, 844)).toBe(-2);
    expect(edgeScroll(60, 60, 844)).toBe(-14);
    expect(edgeScroll(844, 60, 844)).toBe(14);
    expect(edgeScroll(900, 60, 844)).toBe(14);
  });
});
