import { formatScriptureHref, scriptureLinkMarkdown, type Anchor, type Annotation, type Highlight, type ScriptureRef } from "@biblestdy/shared";
import { clippingMarkdown, penOf, type Clipping } from "./clipping";
import { versification } from "./localizer";

/** A verse as it stands in a note's text; `clipping`: an annotation or a
 * highlight, as a strip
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

/** What was cut out, as it is now: the annotation's words and mark, the
 * highlight's colour, or both, and where it stands: the pen's words, else the
 * highlight's. */
export async function clippingChip(row: Annotation | Highlight, label: string, abbr: string, highlight: Highlight | null = null): Promise<Chip & { clipping: Clipping }> {
  const { translationId, book, chapter, startVerse, startWord, endVerse, endWord } = row;
  const pen = "color" in row ? null : row;
  const lit = pen ? highlight : (row as Highlight);
  const own = lit && (["startVerse", "startWord", "endVerse", "endWord"] as const).some((k) => lit[k] !== row[k]);
  // No counterpart in the numbers notes are kept in (a psalm's title): named
  const href = (await verseChip(row, label, abbr))?.href ?? "";
  const clipping: Clipping = {
    translationId, book, chapter, startVerse, startWord, endVerse, endWord,
    // Without a colour, "none chosen" says itself; under one it would say "no pen"
    mark: pen && lit ? penOf({ ...pen, mark: pen.mark ?? null }) : (pen?.mark ?? null),
    ...(lit && { color: lit.color }),
    ...(lit && own && { lit: { startVerse: lit.startVerse, startWord: lit.startWord, endVerse: lit.endVerse, endWord: lit.endWord } }),
    href, label, abbr, words: (pen?.text ?? "").trim(),
  };
  return { href, text: label, markdown: clippingMarkdown(clipping), clipping };
}
