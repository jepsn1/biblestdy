import type { NoteAbout } from "@biblestdy/shared";
import { homeChapter } from "@biblestdy/shared/note-place";

/** What the picker marks in a book: the chapter the note is about, in the
 * reading translation's numbering (`abbr`), where its book's page has it too;
 * "whole" = the whole book, null = nothing in this book. */
export function chosenIn(about: NoteAbout | null, book: string, abbr: string): number | "whole" | null {
  if (about?.book !== book) return null;
  return homeChapter({ about, anchors: [], refs: [] }, book, abbr, () => abbr) ?? "whole";
}
