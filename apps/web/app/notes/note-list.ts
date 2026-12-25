import {
  bookIndex,
  formatScriptureHref,
  refsInMarkdown,
  resolveInChapter,
  scriptureLinks,
  toScriptureRef,
  wordRangeInVerse,
  words,
  type Anchor,
  type CitedRef,
  type BookLocale,
  type Chapter,
  type Note,
  type NoteAnchor,
  type Reference,
  type ResolvedRange,
  type ScriptureRef,
} from "@biblestdy/shared";
import { referenceLabel } from "~/lib/reference-label";
import { plainText } from "~/lib/plain-text";
import type { Localizer } from "../reader/localizer";

/**
 * The Notes page's pure parts (notes plan, Phase 1): how a note is named and
 * where it points, in the UI language; filtering and ordering the list; and
 * turning a typed passage into an anchor. No React, no fetching — tested in
 * note-list.test.ts.
 */

/** A note's name: its title, else its first line, else `untitled`. */
export function noteTitle(note: Pick<Note, "title" | "body">, untitled: string): string {
  const title = note.title.trim();
  if (title) return title;
  const first = note.body.split("\n").map(plainText).find((l) => l !== "");
  if (!first) return untitled;
  return first.length > 60 ? `${first.slice(0, 60).trimEnd()}…` : first;
}

/** A reference in the UI language (lib/reference-label.ts). */
export { referenceLabel };

/** An anchor's verse range in the UI language. */
export function anchorLabel(a: Anchor, bookName: (id: string) => string, locale: BookLocale): string {
  return referenceLabel({ book: a.book, chapter: a.chapter, verse: a.startVerse, endVerse: a.endVerse }, bookName, locale);
}

/** Bible order of two anchors (book, chapter, verse, word). */
export function compareAnchors(
  a: Pick<Anchor, "book" | "chapter" | "startVerse" | "startWord">,
  b: Pick<Anchor, "book" | "chapter" | "startVerse" | "startWord">,
): number {
  return (
    bookIndex(a.book) - bookIndex(b.book) ||
    a.chapter - b.chapter ||
    a.startVerse - b.startVerse ||
    a.startWord - b.startWord
  );
}

/** One row of a note's references overview (#161). */
export type OverviewRow =
  /** `ref.mark`: tagged with one of the reader's marks (#216). */
  /** `written`: only words from paper link it, never a chip with its number. */
  | { kind: "text"; key: string; ref: CitedRef; written?: true }
  | { kind: "marked"; key: string; anchor: NoteAnchor };

/**
 * A note's references overview (#161): the references in its text, in
 * text order, each once (the live body: no wait for the save), then the
 * reader selections in Bible order.
 */
export function overviewRows(body: string, anchors: readonly NoteAnchor[]): OverviewRow[] {
  const numbered = new Set(scriptureLinks(body).flatMap((l) => (l.written ? [] : [l.href])));
  const text = refsInMarkdown(body).map((ref): OverviewRow => {
    const href = formatScriptureHref(ref) ?? "";
    return { kind: "text", key: `t:${href}`, ref, ...(!numbered.has(href) && { written: true }) };
  });
  const marked = [...anchors].sort(compareAnchors).map((anchor): OverviewRow => ({ kind: "marked", key: `m:${anchor.id}`, anchor }));
  return [...text, ...marked];
}

/** The reference a row is headed by. A chip shows the number it was given,
 * and so does its row; words from paper show none, so theirs has the number
 * the reading translation prints beside it, not a second one. */
export function headedBy(row: Extract<OverviewRow, { kind: "text" }>, local: { ref: ScriptureRef } | null | undefined): ScriptureRef {
  return row.written && local ? local.ref : row.ref;
}

/** Where a row's snippet comes from: whole-verse refs quote the reading
 * translation, word-precise anchors their home translation. */
export type SnippetChapter = { translationId: string; book: string; chapter: number };

/** A text ref in the reading translation's numbering (#163: English Mal 4
 * is BPH Mal 3); null = no counterpart there, or not known yet. */
export type LocalizeRef = (ref: ScriptureRef) => ScriptureRef | null;

const asIs: LocalizeRef = (ref) => ref;

export function snippetChapterOf(row: OverviewRow, readingId: string | undefined, localize: LocalizeRef = asIs): SnippetChapter | null {
  if (row.kind === "marked") return { translationId: row.anchor.translationId, book: row.anchor.book, chapter: row.anchor.chapter };
  const at = readingId ? localize(row.ref) : null;
  return at && readingId ? { translationId: readingId, book: at.book, chapter: at.chapter } : null;
}

export const chapterKey = (c: SnippetChapter) => `${c.translationId}/${c.book}/${c.chapter}`;

/** Snippets are fetched for this many distinct chapters at most (quota,
 * FUMS); rows beyond show the label and "Show text". */
export const SNIPPET_CHAPTER_CAP = 10;

/**
 * The chapters the overview fetches for its snippets: distinct, in row
 * order, the first `cap` of them, plus any the reader asked for ("Show
 * text").
 */
export function snippetChapters(
  rows: readonly OverviewRow[],
  readingId: string | undefined,
  {
    cap = SNIPPET_CHAPTER_CAP,
    asked = new Set<string>(),
    localize = asIs,
  }: { cap?: number; asked?: ReadonlySet<string>; localize?: LocalizeRef } = {},
): SnippetChapter[] {
  const seen = new Map<string, SnippetChapter>();
  const out: SnippetChapter[] = [];
  for (const row of rows) {
    const c = snippetChapterOf(row, readingId, localize);
    if (!c) continue;
    const key = chapterKey(c);
    if (seen.has(key)) continue;
    seen.set(key, c);
    if (seen.size <= cap || asked.has(key)) out.push(c);
  }
  return out;
}

/** A snippet cut on a word boundary, ending in "…" when cut. */
export function cutSnippet(text: string, max = 90): string {
  const s = text.replace(/\s+/g, " ").trim();
  if (s.length <= max) return s;
  const head = s.slice(0, max + 1);
  const space = head.lastIndexOf(" ");
  // One very long word: cut it rather than show nothing
  const cut = space > max / 3 ? head.slice(0, space) : s.slice(0, max);
  return `${cut.replace(/[\s,;:.\u2013\u2014-]+$/u, "")}…`;
}

/** The words an anchor covers (its home translation's chapter). */
export function anchorSnippet(chapter: Chapter, a: Anchor, max?: number): string {
  const covered: string[] = [];
  for (const v of chapter.verses) {
    const tokens = words(v.text);
    const r = wordRangeInVerse(a, v.verse, tokens.length);
    if (r) covered.push(...tokens.slice(r.start, r.end + 1));
  }
  return cutSnippet(covered.join(" "), max);
}

/**
 * A whole-verse reference's snippet in a chapter of some translation: the
 * verses it resolves to (a bridge whole), cut; `notInTranslation` when the
 * translation lacks them — never a neighbour. `chapter` null = a 404.
 */
export function refSnippet(
  ref: ScriptureRef,
  chapter: Chapter | null,
  max?: number,
): { text: string; at: ResolvedRange } | "notInTranslation" {
  const at = resolveInChapter(ref, chapter);
  if (!at || at === "notInTranslation" || !chapter) return "notInTranslation";
  const text = chapter.verses
    .filter((v) => v.verse >= at.startVerse && v.verse <= at.endVerse)
    .map((v) => v.text)
    .join(" ");
  return { text: cutSnippet(text, max), at };
}

/** A row's place in the reading translation's numbers. The stored numbers
 * where there is no counterpart, or before the numbering is known. */
export function localPlace(row: OverviewRow, localizer: Localizer | null): ScriptureRef {
  if (row.kind === "text") return localizer?.local(row.ref)?.ref ?? row.ref;
  const { translationId, book, chapter, startVerse, endVerse } = row.anchor;
  const ref: ScriptureRef = { book, chapter, verse: startVerse, ...(endVerse !== startVerse && { endVerse }) };
  return localizer?.fromTranslation(ref, translationId)?.ref ?? ref;
}

/** Every reference a note has, as one list (overview order), in the reading
 * translation's numbers — for search and Recently deleted. */
export function noteRefLabels(
  note: Pick<Note, "body" | "anchors">,
  bookName: (id: string) => string,
  locale: BookLocale,
  localizer: Localizer | null = null,
): string[] {
  return overviewRows(note.body, note.anchors).map((r) => referenceLabel(localPlace(r, localizer), bookName, locale));
}

const wordsOf = (s: string): string[] => s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

/** The lines after those that only say the title again, whole or part by
 * part ("3 Mos 14" and "Rent og urent" under "3 Mos 14: Rent og urent"). */
function afterTitle(title: string, lines: string[]): string[] {
  let left = wordsOf(title);
  let at = 0;
  while (at < lines.length && left.length) {
    const said = wordsOf(lines[at]!);
    if (!said.length || said.some((w, i) => w !== left[i])) break;
    left = left.slice(said.length);
    at++;
  }
  return lines.slice(at);
}

/** The note's first lines under its title: its text, line by line, without
 * what the title says already (or the line that stands in for a missing one). */
export function notePreview(note: Pick<Note, "title" | "body">, max = 220): string {
  const lines = note.body
    .replace(/```[\s\S]*?```/g, "\n")
    .split("\n")
    .map(plainText)
    .filter(Boolean);
  const text = (note.title.trim() ? afterTitle(note.title, lines) : lines.slice(1)).join(" · ");
  return text.length > max ? `${text.slice(0, max).trimEnd()}…` : text;
}

/** Lowercase, accents and Danish letters folded, so "Nåde" finds "nade". */
function fold(s: string): string {
  return s
    .toLowerCase()
    .replace(/æ/g, "ae")
    .replace(/ø/g, "o")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}

/** Last edit first. */
export function byRecent<N extends Pick<Note, "updatedAt">>(notes: readonly N[]): N[] {
  return [...notes].sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0));
}

type SearchIn = { bookName: (id: string) => string; locale: BookLocale; localizer: Localizer | null };

/** What a note is found by. Reading its references out of its text is the
 * slow part of a search, and only the typed words change between letters: a
 * note object is read once per language and numbering. */
const folded = new WeakMap<Note, { locale: BookLocale; localizer: Localizer | null; text: string }>();
function searchText(n: Note, { bookName, locale, localizer }: SearchIn): string {
  const known = folded.get(n);
  if (known?.locale === locale && known.localizer === localizer) return known.text;
  const text = fold(
    [
      n.title,
      plainText(n.body),
      ...noteRefLabels(n, bookName, locale),
      ...noteRefLabels(n, bookName, locale, localizer),
      ...n.anchors.map((a) => `${a.book} ${a.chapter}:${a.startVerse}`),
      ...refsInMarkdown(n.body).map((r) => `${r.book} ${r.chapter}:${r.verse ?? ""}`),
      ...(n.about ? [referenceLabel({ book: n.about.book, chapter: n.about.chapter }, bookName, locale), bookName(n.about.book)] : []),
      ...(n.tags ?? []).map((t) => t.name),
    ].join(" \n "),
  );
  folded.set(n, { locale, localizer, text });
  return text;
}

/**
 * The notes, in their order, whose title, text, topics, book or references
 * contain every typed word. A reference is found by the stored numbers and by
 * the reading translation's ("Mal 4" and "Mal 3,19" are one place).
 */
export function searchNotes<N extends Note>(
  notes: readonly N[],
  query: string,
  within: SearchIn,
): N[] {
  const terms = fold(query).split(/\s+/).filter(Boolean);
  if (terms.length === 0) return [...notes];
  return notes.filter((n) => {
    const hay = searchText(n, within);
    // A number is that number: "1 mosebog" isn't "3 Mosebog 14"
    return terms.every((t) => (/^\d+$/.test(t) ? new RegExp(`(^|\\D)${t}(\\D|$)`).test(hay) : hay.includes(t)));
  });
}

/** Why a typed passage can't become a reference. */
export type ReferenceProblem = "noChapter" | "crossChapter" | "noVerse";

/**
 * A typed passage → a note anchor over whole verses in the chapter's
 * translation: a chapter alone covers all of it, a verse its every word.
 * A verse inside a bridge takes the whole bridge (BPH John 3:15 is stored
 * under 14 as "14–15"), a range past the chapter's end stops at its last
 * verse (the shared resolver, #158). An anchor sits in one chapter, so a
 * range into the next is refused.
 */
export function anchorForReference(ref: Reference, chapter: Chapter): Anchor | ReferenceProblem {
  if (ref.chapter === undefined) return "noChapter";
  if (ref.endChapter !== undefined && ref.endChapter !== ref.chapter) return "crossChapter";
  const asked = toScriptureRef(ref);
  const at = asked && resolveInChapter(asked, chapter);
  if (!at || at === "notInTranslation") return "noVerse";
  const end = chapter.verses.find((v) => v.verse === at.endVerse);
  if (!end) return "noVerse";
  return {
    translationId: chapter.translationId,
    book: chapter.book,
    chapter: chapter.chapter,
    startVerse: at.startVerse,
    startWord: 0,
    endVerse: at.endVerse,
    endWord: Math.max(0, words(end.text).length - 1),
  };
}

/**
 * Keeps the list still while a note is being edited: `notes` in the order of
 * `frozen` (ids as they stood when the view was entered), notes not in it
 * (new since) first in their given order. Saving a note bumps its last-edit
 * time — without this the row would jump to the top mid-sentence.
 */
export function keepOrder<T extends { id: string }>(notes: T[], frozen: string[]): T[] {
  const at = new Map(frozen.map((id, i) => [id, i]));
  const fresh = notes.filter((n) => !at.has(n.id));
  const known = notes.filter((n) => at.has(n.id)).sort((a, b) => at.get(a.id)! - at.get(b.id)!);
  return [...fresh, ...known];
}
