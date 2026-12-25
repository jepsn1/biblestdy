import { chapterCount, type NoteAbout } from "@biblestdy/shared";
import type { TFunction } from "i18next";
import "../locales/notes-home";

/** "About Leviticus, chapter 14" / "Handler om Salmerne, salme 23". */
export function aboutLabel(t: TFunction, about: NoteAbout, bookName: (id: string) => string): string {
  const book = bookName(about.book);
  if (about.chapter === undefined || chapterCount(about.book) === 1) return t("notesHome.aboutBook", { book });
  return t(about.book === "PSA" ? "notesHome.aboutPsalm" : "notesHome.about", { book, n: about.chapter });
}

/** A group's heading: "Chapter 14" / "Salme 23"; "Whole book" where that is
 * its one chapter. */
export function chapterHeading(t: TFunction, book: string, chapter: number): string {
  if (chapterCount(book) === 1) return t("notesHome.wholeBook");
  return t(book === "PSA" ? "notesHome.psalm" : "notesHome.chapter", { n: chapter });
}
