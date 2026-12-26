import { formatScriptureHref, scriptureLinkMarkdown, type Anchor, type Annotation, type ScriptureRef } from "@biblestdy/shared";
import { clippingMarkdown, type Clipping } from "./clipping";
import { versification } from "./localizer";

/** A verse as it stands in a note's text; `clipping`: an annotation, as a strip
 * torn out of the page. */
export type Chip = { href: string; text: string; markdown: string; clipping?: Clipping };

/** The whole verses the words stand in, in the numbers notes are kept in. null:
 * they have no counterpart there (a psalm's title alone). */
export function verseChip({ book, chapter, startVerse, endVerse }: Anchor, label: string, translation: string): Promise<Chip | null> {
  return placeChip({ book, chapter, verse: startVerse, ...(endVerse > startVerse && { endVerse }) }, label, translation);
}

/** A verse, or a chapter, in `translation`'s numbers. */
export async function placeChip(place: ScriptureRef, label: string, translation: string): Promise<Chip | null> {
  const { canonicalRef } = await versification.load();
  const ref = canonicalRef(place, translation);
  const href = ref && formatScriptureHref(ref);
  const markdown = ref && scriptureLinkMarkdown(ref, label);
  return href && markdown ? { href, text: label, markdown } : null;
}

/** An annotation as it is now: its words, its mark, and where it stands. */
export async function clippingChip(row: Annotation, label: string, abbr: string): Promise<Chip & { clipping: Clipping }> {
  const { translationId, book, chapter, startVerse, startWord, endVerse, endWord, mark = null } = row;
  // No counterpart in the numbers notes are kept in (a psalm's title): named
  const href = (await verseChip(row, label, abbr))?.href ?? "";
  const clipping: Clipping = { translationId, book, chapter, startVerse, startWord, endVerse, endWord, mark, href, label, abbr, words: (row.text ?? "").trim() };
  return { href, text: label, markdown: clippingMarkdown(clipping), clipping };
}
