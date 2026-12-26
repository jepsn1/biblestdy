import type { NoteAbout } from "@biblestdy/shared";

/** What a note stores once it is put under `book` (null = "No book"). A
 * chapter stored with that same book (from a photographed page's heading)
 * stays: nobody chose to drop it. */
export function underBook(about: NoteAbout | null, book: string | null): NoteAbout | null {
  if (book === null) return null;
  return about?.book === book ? about : { book };
}
