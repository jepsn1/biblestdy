import { formatScriptureHref, getBook, parseScriptureHref, wordRangeInVerse, words, type Anchor, type AnnotationMark, type Chapter, type Verse } from "@biblestdy/shared";
import { plainMarkdown } from "../paper/insert-text";

/**
 * An annotation in a note, as a strip torn out of the Bible page
 * (docs/open-note-spec.md). In the note's markdown it is a quote:
 *
 *   > [John 3:12](bible:JHN.3.12) · [WEB](/read/JHN/3?v=12#clip=<translation>,12.19-12.20,circle)
 *   >
 *   > Which ones does he mean?
 *
 * Only ordinary markdown, so whatever doesn't know clippings (search, a list's
 * preview, an older tab that saves the note) shows the verse and the words and
 * keeps every character. The first link is a reference like any other. The
 * second carries what the drawing needs, as an address that also leads there:
 * a title would be dropped by an older editor. Never a word of the Bible
 * (docs/LICENSING.md): the verse is fetched when it is shown.
 */
export type Clipping = Anchor & {
  /** The reference in the numbers notes are kept in; "": it has none there. */
  href: string;
  /** "John 3:12" and "WEB", as they were when it was cut. */
  label: string;
  abbr: string;
  /** null: the pen's usual one for so many verses. */
  mark: AnnotationMark | null;
  /** The annotation. */
  words: string;
};

const MARKS: readonly string[] = ["contour", "underline", "circle", "bracket"] satisfies AnnotationMark[];
const ADDRESS = /^\/read\/([1-3A-Z][A-Z0-9]{2})\/(\d{1,3})(?:\?[^#]*)?#clip=([\w-]{1,64}),(\d{1,3})\.(\d{1,4})-(\d{1,3})\.(\d{1,4})(?:,([a-z]+))?$/;
const DOT = " · ";

/** The second link's address. */
export function clipAddress(c: Anchor & Pick<Clipping, "mark">): string {
  const verses = c.endVerse > c.startVerse ? `${c.startVerse}-${c.endVerse}` : c.startVerse;
  return `/read/${c.book}/${c.chapter}?v=${verses}#clip=${c.translationId},${c.startVerse}.${c.startWord}-${c.endVerse}.${c.endWord}${c.mark ? `,${c.mark}` : ""}`;
}

export function parseClipAddress(url: string): (Anchor & Pick<Clipping, "mark">) | null {
  const m = ADDRESS.exec(url);
  if (!m) return null;
  const [, book, chapter, translationId, startVerse, startWord, endVerse, endWord, mark] = m;
  const at = {
    translationId,
    book,
    chapter: +chapter,
    startVerse: +startVerse,
    startWord: +startWord,
    endVerse: +endVerse,
    endWord: +endWord,
    mark: MARKS.includes(mark) ? (mark as AnnotationMark) : null,
  };
  const chapters = getBook(book)?.chapters ?? 0;
  const forward = at.startVerse < at.endVerse || (at.startVerse === at.endVerse && at.startWord <= at.endWord);
  return at.chapter >= 1 && at.chapter <= chapters && forward && (!mark || at.mark) ? at : null;
}

/** Its lines, without the blank ones around them. */
const paragraphs = (text: string) =>
  text
    .split(/\n\s*\n/)
    .map((p) => p.split("\n").map((l) => l.trim()).filter(Boolean).join("\n"))
    .filter(Boolean);

type Md = { type: string; value?: string; url?: string; title?: string | null; children?: Md[] };
const text = (value: string): Md => ({ type: "text", value });
const link = (url: string, name: string): Md => ({ type: "link", url, title: null, children: [text(name)] });

/** The quote, as markdown's own tree. */
export function clippingToMd(c: Clipping): Md {
  const named = c.href ? [link(c.href, c.label), text(DOT)] : [text(c.label + DOT)];
  const p = (children: Md[]): Md => ({ type: "paragraph", children });
  return { type: "blockquote", children: [p([...named, link(clipAddress(c), c.abbr)]), ...paragraphs(c.words).map((w) => p([text(w)]))] };
}

const wordsIn = (node: Md): string | null => (node.type === "text" ? (node.value ?? "") : node.type === "break" ? "\n" : null);

/** The clipping a quote is; null: any other quote, or one that was written in
 * and says more than a clipping can: it stays the quote it is. */
export function clippingOfMd(node: Md): Clipping | null {
  if (node.type !== "blockquote" || !node.children?.length || node.children.some((c) => c.type !== "paragraph")) return null;
  const [first, ...rest] = node.children;
  const parts = first.children ?? [];
  const last = parts.at(-1);
  const cut = last?.type === "link" ? parseClipAddress(last.url ?? "") : null;
  const nameOf = (l: Md) => (l.children?.length === 1 && l.children[0].type === "text" ? (l.children[0].value ?? "") : "");
  if (!cut || !nameOf(last!)) return null;
  let href = "";
  let label: string;
  if (parts.length === 3 && parts[0].type === "link" && parts[1].type === "text" && parts[1].value === DOT) {
    const ref = parseScriptureHref(parts[0].url ?? "");
    if (ref?.book !== cut.book) return null;
    href = formatScriptureHref(ref)!;
    label = nameOf(parts[0]);
  } else if (parts.length === 2 && parts[0].type === "text" && parts[0].value?.endsWith(DOT)) label = parts[0].value.slice(0, -DOT.length);
  else return null;
  const said = rest.map((p) => (p.children ?? []).map(wordsIn));
  if (!label || said.some((p) => p.includes(null))) return null;
  return { ...cut, href, label, abbr: nameOf(last!), words: paragraphs(said.map((p) => p.join("")).join("\n\n")).join("\n\n") };
}

/** The same for a text the editor can't read: written, not built. */
export function clippingMarkdown(c: Clipping): string {
  const name = c.href ? `[${plainMarkdown(c.label)}](${c.href})` : plainMarkdown(c.label);
  // Shown as typed: "1. " or "- " at a line's start is no list
  const line = (l: string) => plainMarkdown(l).replace(/^(\d*)([.)+-])/, "$1\\$2");
  const all = [`${name}${DOT}[${plainMarkdown(c.abbr)}](${clipAddress(c)})`, ...paragraphs(c.words).map((p) => p.split("\n").map(line).join("\n"))];
  return all.join("\n\n").split("\n").map((l) => (l ? `> ${l}` : ">")).join("\n");
}

/** What it says where it isn't drawn. */
export const clippingText = (c: Clipping) => [`${c.label}${DOT}${c.abbr}`, c.words].filter(Boolean).join("\n");

export type CutVerse = { verse: number; label: string; runs: { text: string; marked: boolean }[] };
export type Cut = { before: string; verses: CutVerse[]; /** Verses left out after the first. */ gap: boolean; after: { label: string; text: string } | null; /** Verses it shows words of. */ count: number };

/** Verses shown whole; of more, the first and the last. */
const WHOLE = 3;
/** Letters of the verses around it: about a line. */
const AROUND = 48;

const labelOf = (v: Verse) => v.label ?? String(v.verse);

/** The words on the strip: the verses, which of them are marked, and a line of
 * what stands around them in the chapter. null: they aren't in this text. */
export function cutFrom(chapter: Chapter, at: Anchor): Cut | null {
  const { verses } = chapter;
  const inside = verses.filter((v) => v.verse >= at.startVerse && v.verse <= at.endVerse);
  if (!inside.length || inside[0].verse !== at.startVerse) return null;
  const gap = inside.length > WHOLE;
  const shown = gap ? [inside[0], inside.at(-1)!] : inside;
  const prev = verses[verses.indexOf(inside[0]) - 1];
  const next = verses[verses.indexOf(inside.at(-1)!) + 1];
  /** The first of these words that make a line. */
  const lineOf = (all: string[]) => {
    let letters = 0;
    return all.filter((w) => (letters += w.length + 1) - w.length - 1 < AROUND);
  };
  return {
    before: prev ? lineOf(words(prev.text).reverse()).reverse().join(" ") : "",
    verses: shown.map((v) => {
      const all = words(v.text);
      const range = wordRangeInVerse(at, v.verse, all.length);
      const cut = range ? [all.slice(0, range.start), all.slice(range.start, range.end + 1), all.slice(range.end + 1)] : [all];
      return { verse: v.verse, label: labelOf(v), runs: cut.map((w, i) => ({ text: w.join(" "), marked: i === 1 })).filter((r) => r.text) };
    }),
    gap,
    after: next ? { label: labelOf(next), text: lineOf(words(next.text)).join(" ") } : null,
    count: shown.length + (prev ? 1 : 0) + (next ? 1 : 0),
  };
}

/** About how many letters it will show, before they are here: the room kept. */
export function lettersOf(at: Anchor): number {
  const verses = Math.min(at.endVerse - at.startVerse + 1, WHOLE);
  return Math.max(verses * 120, (verses - 1) * 120 + (at.endWord + 1) * 5.5 + 20) + 2 * AROUND;
}
