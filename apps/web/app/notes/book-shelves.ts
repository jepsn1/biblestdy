import { bookIndex } from "@biblestdy/shared";
import type { WrittenNote } from "./written";

/** A row of the index: a book and how many notes stand under it. */
export interface BookShelf {
  book: string;
  count: number;
}

export interface BookShelves {
  /** Books with notes only, in Bible order. */
  old: BookShelf[];
  new: BookShelf[];
  /** Notes under no book. */
  none: number;
}

const FIRST_NEW = bookIndex("MAT");

/** The index. A note citing several books counts under each. `shelvesOf` is
 * '@biblestdy/shared/note-place', which arrives lazily. */
export function bookShelves(items: readonly WrittenNote[], shelvesOf: (item: WrittenNote) => string[]): BookShelves {
  const under = new Map<string, number>();
  let none = 0;
  for (const item of items) {
    const books = shelvesOf(item);
    if (books.length === 0) none++;
    for (const b of books) under.set(b, (under.get(b) ?? 0) + 1);
  }
  const all = [...under].map(([book, count]) => ({ book, count })).sort((a, b) => bookIndex(a.book) - bookIndex(b.book));
  return {
    old: all.filter((s) => bookIndex(s.book) < FIRST_NEW),
    new: all.filter((s) => bookIndex(s.book) >= FIRST_NEW),
    none,
  };
}
