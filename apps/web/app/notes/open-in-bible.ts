import type { Anchor } from "@biblestdy/shared";
import { readHref } from "./verse-resolver";

/**
 * To what was written or marked, in the text: the Bible at its verse, in the
 * translation it was made in (its words are only there).
 */
export function openInBible(a: Anchor): { to: string; onClick: () => void } {
  return {
    to: readHref({ book: a.book, chapter: a.chapter, verse: a.startVerse, ...(a.endVerse > a.startVerse && { endVerse: a.endVerse }) }),
    // As the search does it: the reader opens in this one
    onClick: () => localStorage.setItem("translationId", a.translationId),
  };
}
