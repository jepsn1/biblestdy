import { formatScriptureHref, getBook, parseScriptureHref, wordRangeInVerse, words, type Anchor, type AnnotationMark, type Chapter, type Verse } from "@biblestdy/shared";
import { plainMarkdown } from "../paper/insert-text";

/**
 * An annotation or a highlight in a note, as a strip torn out of the Bible page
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
 * a title would be dropped by an older editor. A highlight's colour stands
 * before the pen's mark, "hl-gold", with its own words where they aren't the
 * pen's: "hl-gold:12.0-13.4,circle". Never a word of the Bible
 * (docs/LICENSING.md): the verse is fetched when it is shown.
 */
export type Clipping = Anchor & Ink & {
  /** The reference in the numbers notes are kept in; "": it has none there. */
  href: string;
  /** "John 3:12" and "WEB", as they were when it was cut. */
  label: string;
  abbr: string;
  /** The annotation; "": none. */
  words: string;
};

type Span = Pick<Anchor, "startVerse" | "startWord" | "endVerse" | "endWord">;
/** What was on the words. */
export type Ink = {
  /** null: the pen's usual one for so many verses; under a colour: no pen. */
  mark: AnnotationMark | null;
  /** The highlight's colour, by the name it is stored under. One this version
   * doesn't know is kept, and drawn in gold. */
  color?: string;
  /** The highlighted words, where they aren't the clipping's. */
  lit?: Span;
};

/** The pen's mark; null: only highlighted. */
export const penOf = ({ mark, color, startVerse, endVerse }: Span & Ink): AnnotationMark | null =>
  mark ?? (color ? null : startVerse === endVerse ? "circle" : "bracket");
/** The highlighted words. */
const litOf = (c: Span & Partial<Ink>): Span | null => (c.color ? (c.lit ?? c) : null);

const MARKS: readonly string[] = ["contour", "underline", "circle", "bracket"] satisfies AnnotationMark[];
const ADDRESS = /^\/read\/([1-3A-Z][A-Z0-9]{2})\/(\d{1,3})(?:\?[^#]*)?#clip=([\w-]{1,64}),(\d{1,3})\.(\d{1,4})-(\d{1,3})\.(\d{1,4})(?:,hl-([a-z]{1,16})(?::(\d{1,3})\.(\d{1,4})-(\d{1,3})\.(\d{1,4}))?)?(?:,([a-z]+))?$/;
const DOT = " · ";
const spanText = (s: Span) => `${s.startVerse}.${s.startWord}-${s.endVerse}.${s.endWord}`;
const span = ([startVerse, startWord, endVerse, endWord]: string[]): Span => ({ startVerse: +startVerse, startWord: +startWord, endVerse: +endVerse, endWord: +endWord });
const forward = (s: Span) => s.startVerse < s.endVerse || (s.startVerse === s.endVerse && s.startWord <= s.endWord);

/** The second link's address. */
export function clipAddress(c: Anchor & Ink): string {
  const verses = c.endVerse > c.startVerse ? `${c.startVerse}-${c.endVerse}` : c.startVerse;
  const color = c.color ? `,hl-${c.color}${c.lit ? `:${spanText(c.lit)}` : ""}` : "";
  return `/read/${c.book}/${c.chapter}?v=${verses}#clip=${c.translationId},${spanText(c)}${color}${c.mark ? `,${c.mark}` : ""}`;
}

export function parseClipAddress(url: string): (Anchor & Ink) | null {
  const m = ADDRESS.exec(url);
  if (!m) return null;
  const [, book, chapter, translationId] = m;
  const [color, litFrom] = [m[8], m[9]];
  const mark = m[13];
  const at = {
    translationId,
    book,
    chapter: +chapter,
    ...span(m.slice(4, 8)),
    ...(color && { color }),
    ...(litFrom && { lit: span(m.slice(9, 13)) }),
    mark: MARKS.includes(mark) ? (mark as AnnotationMark) : null,
  };
  const chapters = getBook(book)?.chapters ?? 0;
  const { lit } = at;
  const both = !lit || (forward(lit) && lit.startVerse <= at.endVerse && lit.endVerse >= at.startVerse);
  return at.chapter >= 1 && at.chapter <= chapters && forward(at) && both && (!mark || at.mark) ? at : null;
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

export type CutVerse = { verse: number; label: string; runs: Run[] };
/** `marked`: the clipping's words; `lit`: highlighted. */
type Run = { text: string; marked: boolean; lit?: boolean };
export type Cut = { before: string; verses: CutVerse[]; /** Verses left out after the first. */ gap: boolean; after: { label: string; text: string } | null; /** Verses it shows words of. */ count: number };

/** Verses shown whole; of more, the first and the last. */
const WHOLE = 3;
/** Letters of the verses around it: about a line. */
const AROUND = 48;

const labelOf = (v: Verse) => v.label ?? String(v.verse);

/** The words on the strip: the verses, which of them are marked, and a line of
 * what stands around them in the chapter. null: they aren't in this text. */
export function cutFrom(chapter: Chapter, at: Anchor & Partial<Ink>): Cut | null {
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
      const within = (s: Span | null) => {
        const range = s && wordRangeInVerse({ ...at, ...s }, v.verse, all.length);
        return (i: number) => !!range && i >= range.start && i <= range.end;
      };
      const [marked, lit] = [within(at), within(litOf(at))];
      const runs: Run[] = [];
      for (const [i, word] of all.entries()) {
        const run = runs.at(-1);
        if (run && run.marked === marked(i) && !!run.lit === lit(i)) run.text += ` ${word}`;
        else runs.push({ text: word, marked: marked(i), ...(lit(i) && { lit: true }) });
      }
      return { verse: v.verse, label: labelOf(v), runs };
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
