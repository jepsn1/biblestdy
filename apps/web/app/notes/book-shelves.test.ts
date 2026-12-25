import { describe, expect, it } from "vitest";
import { bookShelves } from "./book-shelves";

describe("bookShelves", () => {
  const index = (notes: string[][]) => bookShelves(notes, (n) => n);
  it("books with notes only, in Bible order, by testament", () => {
    expect(index([["JHN"], ["LEV"], ["GEN"], ["LEV"], ["MAT"], ["MAL"]])).toEqual({
      old: [
        { book: "GEN", count: 1 },
        { book: "LEV", count: 2 },
        { book: "MAL", count: 1 },
      ],
      new: [
        { book: "MAT", count: 1 },
        { book: "JHN", count: 1 },
      ],
      none: 0,
    });
  });
  it("a note under several books counts under each, one under none apart", () => {
    expect(index([["LEV", "HEB"], []])).toEqual({ old: [{ book: "LEV", count: 1 }], new: [{ book: "HEB", count: 1 }], none: 1 });
  });
});
