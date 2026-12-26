import { formatScriptureHref, scriptureLinkMarkdown, type Anchor } from "@biblestdy/shared";
import { versification } from "./localizer";

/** A verse as it stands in a note's text. */
export type Chip = { href: string; text: string; markdown: string };

/** The whole verses the words stand in, in the numbers notes are kept in. null:
 * they have no counterpart there (a psalm's title alone). */
export async function verseChip(anchor: Anchor, label: string, translation: string): Promise<Chip | null> {
  const { book, chapter, startVerse, endVerse } = anchor;
  const { canonicalRef } = await versification.load();
  const ref = canonicalRef({ book, chapter, verse: startVerse, ...(endVerse > startVerse && { endVerse }) }, translation);
  const href = ref && formatScriptureHref(ref);
  const markdown = ref && scriptureLinkMarkdown(ref, label);
  return href && markdown ? { href, text: label, markdown } : null;
}
