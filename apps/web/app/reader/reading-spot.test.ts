import { describe, expect, it } from "vitest";
import { firstBelow, landingTop, turnedSpot } from "./reading-spot";

describe("the first word in sight", () => {
  // Three words a line, a line each 30
  const tops = Array.from({ length: 12 }, (_, i) => Math.floor(i / 3) * 30);
  const at = (scrolled: number, edge: number) => firstBelow(tops.length, (i) => tops[i] - scrolled, edge);

  it("is the first of the first whole line under the floating row", () => {
    expect(at(0, 0)).toBe(0);
    expect(at(1, 0)).toBe(3); // the first line is cut
    expect(at(60, 0)).toBe(6);
    expect(at(60, -30)).toBe(3);
  });
  it("is nobody when the text ended above it", () => {
    expect(at(500, 0)).toBe(-1);
    expect(firstBelow(0, () => 0, 0)).toBe(-1);
  });
});

describe("where it lands again", () => {
  it("stands as far down as it did", () => {
    expect(landingTop(140, { top: 99 }, 844)).toBe(140);
  });
  it("never behind the top row, nor in the lower half of a lower screen", () => {
    expect(landingTop(20, { top: 99 }, 844)).toBe(99);
    expect(landingTop(600, { top: 60 }, 360)).toBe(210);
  });
});

describe("upright again after reading by pages", () => {
  const left = { verse: 27, word: 4, top: 130 };
  it("is the very word it was left at", () => {
    expect(turnedSpot(left, 27, 1)).toBe(left);
  });
  it("or the verse the pages were turned to", () => {
    expect(turnedSpot(left, 31, 1)).toEqual({ verse: 31, top: 0 });
    expect(turnedSpot(null, 31, 1)).toEqual({ verse: 31, top: 0 });
    expect(turnedSpot(left, 1, 1)).toEqual({ verse: 1 }); // the very start
  });
});
