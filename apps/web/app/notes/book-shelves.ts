import { bookIndex } from "@biblestdy/shared";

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
export function bookShelves<N>(notes: readonly N[], shelvesOf: (note: N) => string[]): BookShelves {
  const counts = new Map<string, number>();
  let none = 0;
  for (const note of notes) {
    const books = shelvesOf(note);
    if (books.length === 0) none++;
    for (const b of books) counts.set(b, (counts.get(b) ?? 0) + 1);
  }
  const all = [...counts].map(([book, count]) => ({ book, count })).sort((a, b) => bookIndex(a.book) - bookIndex(b.book));
  return {
    old: all.filter((s) => bookIndex(s.book) < FIRST_NEW),
    new: all.filter((s) => bookIndex(s.book) >= FIRST_NEW),
    none,
  };
}
