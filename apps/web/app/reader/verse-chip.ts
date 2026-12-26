import { formatScriptureHref, scriptureLinkMarkdown, type Anchor, type ScriptureRef } from "@biblestdy/shared";
import { versification } from "./localizer";

/** A verse as it stands in a note's text. */
export type Chip = { href: string; text: string; markdown: string };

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
