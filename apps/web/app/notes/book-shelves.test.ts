import { shelvesOf } from "@biblestdy/shared/note-place";
import type { Note } from "@biblestdy/shared";
import { describe, expect, it } from "vitest";
import { bookShelves } from "./book-shelves";
import { writtenNote } from "./written";

const at = (book: string) => ({ id: book, translationId: "WEB", book, chapter: 1, startVerse: 1, startWord: 0, endVerse: 1, endWord: 1 });
const note = (...books: string[]) => writtenNote({ id: books.join(), title: "", body: "", anchors: books.map(at), refs: [], about: null, updatedAt: "" } as Note);

describe("bookShelves", () => {
  it("books with notes only, in Bible order, by testament", () => {
    expect(bookShelves([note("JHN"), note("LEV"), note("GEN"), note("LEV"), note("MAT")], shelvesOf)).toEqual({
      old: [
        { book: "GEN", count: 1 },
        { book: "LEV", count: 2 },
      ],
      new: [
        { book: "MAT", count: 1 },
        { book: "JHN", count: 1 },
      ],
      none: 0,
    });
  });
  it("a note under several books counts under each, one under none apart", () => {
    expect(bookShelves([note("LEV", "HEB"), note()], shelvesOf)).toEqual({
      old: [{ book: "LEV", count: 1 }],
      new: [{ book: "HEB", count: 1 }],
      none: 1,
    });
  });
});
