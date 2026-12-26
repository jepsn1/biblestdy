import { formatScriptureHref, scriptureLinkMarkdown, type Anchor, type ScriptureRef } from "@biblestdy/shared";
import { plainMarkdown } from "../paper/insert-text";
import { versification } from "./localizer";

/** A verse as it stands in a note's text. `words`: an annotation's, that go in
 * after it, line by line; `apart`: on lines of their own. */
export type Chip = { href: string; text: string; markdown: string; words?: string[]; apart?: boolean };

/** Longer than this it doesn't stand in the middle of a sentence. */
const LONG = 80;

/** An annotation's verse and words. A place without a counterpart (a psalm's
 * title) is named in plain words. */
export function withWords(chip: Chip | null, label: string, text: string, apart?: boolean): Chip {
  const words = text.split(/\n+/).map((l) => l.trim()).filter(Boolean);
  apart ||= words.length > 1 || text.length > LONG;
  // Shown as typed: "1. " or "- " at a line's start is no list either
  const lines = words.map((line) => plainMarkdown(line).replace(/^(\d*)([.)+-])/, "$1\\$2"));
  return { href: chip?.href ?? "", text: label, words, apart, markdown: [chip?.markdown ?? plainMarkdown(label), ...lines].join(apart ? "\n\n" : " ") };
}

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
