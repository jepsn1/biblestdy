import { describe, expect, it } from "vitest";
import { loupePlace, loupeSize } from "./loupe-geometry";
import { dragRange, nearestBoundary, nearestWord, type WordBox } from "./selection-geometry";

const box = (left: number, top: number, width = 40) => ({ left, right: left + width, top, bottom: top + 20 });
const word = (i: number, left: number, top: number): WordBox => {
  const r = box(left, top);
  return { pos: { verse: 1, word: i }, first: r, last: r };
};
// Two lines of three words: 0 1 2 / 3 4 5, 50px apart, lines at 0 and 30
const words = [0, 1, 2, 3, 4, 5].map((i) => word(i, (i % 3) * 50, i < 3 ? 0 : 30));

describe("the boundary nearest a point", () => {
  it("is the closest word edge on the closest line", () => {
    expect(nearestBoundary(words, 2, 10)).toBe(0);
    expect(nearestBoundary(words, 38, 10)).toBe(1);
    expect(nearestBoundary(words, 60, 41)).toBe(4);
  });
  it("works in the margins and between lines, where no word is hit", () => {
    expect(nearestBoundary(words, 400, 10)).toBe(3);
    expect(nearestBoundary(words, -50, 40)).toBe(3);
    expect(nearestBoundary(words, 400, 900)).toBe(6);
  });
  it("a word broken over two lines has its start on the first, its end on the last", () => {
    const broken: WordBox = { pos: { verse: 1, word: 0 }, first: box(100, 0), last: box(0, 30) };
    expect(nearestBoundary([broken], 110, 10)).toBe(0);
    expect(nearestBoundary([broken], 5, 40)).toBe(1);
  });
});

it("the nearest word: under the point, else the closest on its line", () => {
  expect(nearestWord(words, 60, 12)).toBe(1);
  expect(nearestWord(words, 400, 42)).toBe(5);
});

describe("dragging a handle", () => {
  it("moves one end, the other stays", () => {
    expect(dragRange(1, 5, "end", 6)).toEqual({ from: 1, to: 4 });
    expect(dragRange(4, 2, "start", 6)).toEqual({ from: 2, to: 3 });
  });
  it("flips over past the other end", () => {
    expect(dragRange(3, 1, "end", 6)).toEqual({ from: 1, to: 2 });
    expect(dragRange(3, 5, "start", 6)).toEqual({ from: 3, to: 4 });
  });
  it("never lets the selection get empty", () => {
    expect(dragRange(3, 3, "end", 6)).toEqual({ from: 3, to: 3 });
    expect(dragRange(3, 3, "start", 6)).toEqual({ from: 2, to: 2 });
    expect(dragRange(6, 6, "end", 6)).toEqual({ from: 5, to: 5 });
    expect(dragRange(0, 0, "start", 6)).toEqual({ from: 0, to: 0 });
  });
});

describe("the loupe", () => {
  const line = { middle: 300, height: 30 };
  const screen = { width: 390, top: 0 };
  it("is iOS's size, and grows with large text", () => {
    expect(loupeSize(30)).toEqual({ height: 47.5, width: 80 });
    expect(loupeSize(60).height).toBe(79);
  });
  it("sits above the line, centred on the point", () => {
    expect(loupePlace({ x: 200, y: 300 }, line, screen)).toEqual({ left: 160, top: 300 - 26 - 47.5 });
  });
  it("stays on the screen", () => {
    expect(loupePlace({ x: 5, y: 300 }, line, screen)!.left).toBe(10);
    expect(loupePlace({ x: 389, y: 300 }, line, screen)!.left).toBe(390 - 10 - 80);
    expect(loupePlace({ x: 200, y: 40 }, { middle: 40, height: 30 }, { width: 390, top: 20 })!.top).toBe(24);
  });
  it("goes away when the finger is well under the line", () => {
    expect(loupePlace({ x: 200, y: 349 }, line, screen)).toBeNull();
  });
});
