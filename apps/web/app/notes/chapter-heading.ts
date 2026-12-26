import { chapterCount } from "@biblestdy/shared";
import type { TFunction } from "i18next";
import "../locales/notes-home";

/** A group's heading: "Chapter 14" / "Salme 23"; "Whole book" where that is
 * its one chapter. */
export function chapterHeading(t: TFunction, book: string, chapter: number): string {
  if (chapterCount(book) === 1) return t("notesHome.wholeBook");
  return t(book === "PSA" ? "notesHome.psalm" : "notesHome.chapter", { n: chapter });
}
