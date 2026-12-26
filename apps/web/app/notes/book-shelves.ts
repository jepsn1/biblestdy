import { bookIndex } from "@biblestdy/shared";
import { countWritten, type Counts, type Written } from "./written";

/** A row of the index: a book and how much is written under it. */
export interface BookShelf extends Counts {
  book: string;
}

export interface BookShelves {
  /** Books with something written only, in Bible order. */
  old: BookShelf[];
  new: BookShelf[];
  /** Notes under no book. */
  none: number;
}

const FIRST_NEW = bookIndex("MAT");

/** The index. A note citing several books counts under each. `shelvesOf` is
 * '@biblestdy/shared/note-place', which arrives lazily. */
export function bookShelves(items: readonly Written[], shelvesOf: (item: Written) => string[]): BookShelves {
  const under = new Map<string, Written[]>();
  let none = 0;
  for (const item of items) {
    const books = shelvesOf(item);
    if (books.length === 0) none++;
    for (const b of books) {
      const inIt = under.get(b);
      if (inIt) inIt.push(item);
      else under.set(b, [item]);
    }
  }
  const all = [...under].map(([book, inIt]) => ({ book, ...countWritten(inIt) })).sort((a, b) => bookIndex(a.book) - bookIndex(b.book));
  return {
    old: all.filter((s) => bookIndex(s.book) < FIRST_NEW),
    new: all.filter((s) => bookIndex(s.book) >= FIRST_NEW),
    none,
  };
}
