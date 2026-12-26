import type { Anchor } from "@biblestdy/shared";
import { readHref } from "./verse-resolver";

/**
 * What a tap on a margin note, a highlight or a pen mark opens, wherever it is
 * listed: the Bible at its verse, in the translation it was made in (its words
 * are only there). The margin sheet takes this place: then only this changes.
 */
export function openMargin(a: Anchor): { to: string; onClick: () => void } {
  return {
    to: readHref({ book: a.book, chapter: a.chapter, verse: a.startVerse, ...(a.endVerse > a.startVerse && { endVerse: a.endVerse }) }),
    // As the search does it: the reader opens in this one
    onClick: () => localStorage.setItem("translationId", a.translationId),
  };
}
