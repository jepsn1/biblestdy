import { shelvesOf } from "@biblestdy/shared/note-place";
import type { Annotation, Note } from "@biblestdy/shared";
import { describe, expect, it } from "vitest";
import { bookShelves } from "./book-shelves";
import { writtenMargin, writtenNote } from "./written";

const at = (book: string) => ({ id: book, translationId: "WEB", book, chapter: 1, startVerse: 1, startWord: 0, endVerse: 1, endWord: 1 });
const note = (...books: string[]) => writtenNote({ id: books.join(), title: "", body: "", anchors: books.map(at), refs: [], about: null, updatedAt: "" } as Note);
const margin = (book: string) => writtenMargin({ ...at(book), text: "x" } as Annotation);

describe("bookShelves", () => {
  it("books with something written only, in Bible order, by testament; a book with margin notes alone too", () => {
    expect(bookShelves([note("JHN"), note("LEV"), margin("GEN"), note("LEV"), margin("LEV"), note("MAT"), margin("GEN")], shelvesOf)).toEqual({
      old: [
        { book: "GEN", notes: 0, margins: 2 },
        { book: "LEV", notes: 2, margins: 1 },
      ],
      new: [
        { book: "MAT", notes: 1, margins: 0 },
        { book: "JHN", notes: 1, margins: 0 },
      ],
      none: 0,
    });
  });
  it("a note under several books counts under each, one under none apart", () => {
    expect(bookShelves([note("LEV", "HEB"), note()], shelvesOf)).toEqual({
      old: [{ book: "LEV", notes: 1, margins: 0 }],
      new: [{ book: "HEB", notes: 1, margins: 0 }],
      none: 1,
    });
  });
});
