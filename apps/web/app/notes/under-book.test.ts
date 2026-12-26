import { describe, expect, it } from "vitest";
import { underBook } from "./under-book";

describe("underBook", () => {
  const lev14 = { book: "LEV", chapter: 14, scheme: "org" } as const;
  it("stores the book alone", () => {
    expect(underBook(null, "ROM")).toEqual({ book: "ROM" });
    expect(underBook(lev14, "ROM")).toEqual({ book: "ROM" });
  });
  it("keeps a stored chapter when the same book is picked again", () => {
    expect(underBook(lev14, "LEV")).toBe(lev14);
  });
  it("no book", () => {
    expect(underBook(lev14, null)).toBeNull();
    expect(underBook(null, null)).toBeNull();
  });
});
