import {
  bookName,
  ONE_PSALM,
  formatScriptureHref,
  getBook,
  sameScriptureRef,
  scriptureLinkMarkdown,
  type BookLocale,
  type PaperCheck,
  type Reference,
  type ScriptureRef,
} from '@biblestdy/shared';
import {
  findReferences,
  parseReading,
  type FoundReference,
} from '@biblestdy/shared/reference-finder';
import { canonicalRef } from '@biblestdy/shared/versification';
import { withoutMarks, type CleanPage } from './clean';
import { inlinesOf, type Inline } from './markdown';
import type { PageResult } from './prompt';

/** A reference that wasn't sure enough to link. */
export interface VerseDoubt {
  inline: Inline;
  start: number;
  end: number;
  suggestion?: PaperCheck['suggestion'];
}

export interface LinkedPage {
  /** What was linked, in text order. */
  links: {
    inline: Inline;
    start: number;
    end: number;
    /** On the page, in its own numbering, and as stored. */
    written: ScriptureRef;
    canonical: ScriptureRef;
  }[];
  doubts: VerseDoubt[];
  /** Where the page leaves off, for the next one. */
  context: Reference | null;
}

interface LinkOptions {
  /** The language the page is written in. */
  language: BookLocale;
  /** The language to label suggestions in. */
  locale: BookLocale;
  /** A translation abbreviation: whose verse numbers the page uses. */
  numbering: string;
  /** Where the page before left off, or what the note is about. */
  carried: Reference | null;
}

/**
 * Links a page's Bible references, writing the links into its texts. A link
 * needs our finder to be sure by itself, or to agree with the reader; what
 * only one of them saw, or they see differently, becomes a question.
 */
export function linkPage(
  page: CleanPage,
  references: PageResult['references'],
  o: LinkOptions,
): LinkedPage {
  const texts = [
    ...(page.heading ? [page.heading] : []),
    ...inlinesOf(page.blocks),
  ];
  const starts: number[] = [];
  let whole = '';
  for (const t of texts) {
    starts.push(whole.length);
    whole += `${t.text}\n`;
  }
  /** The text a stretch of the whole page lies in, and where; null when it
   * runs over two. */
  const locate = (start: number, end: number) => {
    const i = starts.findLastIndex((s) => s <= start);
    const inline = texts[i];
    if (!inline || end > starts[i] + inline.text.length) return null;
    return { inline, start: start - starts[i], end: end - starts[i] };
  };

  const find = (context: Reference | null) =>
    findReferences(whole, {
      locale: o.language,
      numbering: o.numbering,
      context,
    });
  const own = find(null).matches;
  const { matches, context } = o.carried ? find(o.carried) : find(null);
  /** It took its book or chapter from another page, or from About. */
  const isCarried = (m: FoundReference) =>
    m.source === 'context' &&
    !own.some((x) => x.start === m.start && sameScriptureRef(x.ref, m.ref));

  const readings = readingsIn(whole, references, o.numbering);
  const out: LinkedPage = { links: [], doubts: [], context };
  const placed: { start: number; end: number; add: () => void }[] = [];

  for (const m of matches) {
    const at = locate(m.start, m.end);
    if (!at) continue;
    const canonical = m.inBounds ? canonicalRef(m.ref, o.numbering) : null;
    const theirs = readings.filter((r) => r.start < m.end && r.end > m.start);
    const refs = theirs.flatMap((r) => r.refs);
    const agrees = refs.some((r) => sameScriptureRef(r, m.ref));
    // "Jonas 3 dage": no reference, unless the reader took it for one
    if (m.doubt === 'count' && theirs.length === 0) continue;
    const doubtful = page.doubts.some(
      (d) => d.inline === at.inline && d.start < at.end && d.end > at.start,
    );
    const sure =
      canonical !== null &&
      !doubtful &&
      !isCarried(m) &&
      (m.source === 'explicit' && !m.doubt
        ? refs.length === 0 || agrees
        : agrees);
    // It names its place, yet the reader read another: one of the two is
    // wrong, so neither is offered as the answer
    const disputed = m.source === 'explicit' && refs.length > 0 && !agrees;
    placed.push({
      start: m.start,
      end: m.end,
      add: sure
        ? () => {
            at.inline.links.push({
              start: at.start,
              end: at.end,
              markdown: scriptureLinkMarkdown(canonical, m.written, {
                written: true,
              })!,
            });
            out.links.push({ ...at, written: m.ref, canonical });
          }
        : () =>
            out.doubts.push({
              ...at,
              ...(!disputed && suggest(m.ref, canonical, o)),
            }),
    });
  }

  // What only the reader saw
  for (const r of readings) {
    if (placed.some((p) => p.start < r.end && p.end > r.start)) continue;
    const at = locate(r.start, r.end);
    if (!at) continue;
    const [ref] = r.refs;
    const canonical =
      ref && r.refs.length === 1 && r.inBounds
        ? canonicalRef(ref, o.numbering)
        : null;
    placed.push({
      start: r.start,
      end: r.end,
      add: () => out.doubts.push({ ...at, ...suggest(ref, canonical, o) }),
    });
  }
  placed.sort((a, b) => a.start - b.start).forEach((p) => p.add());
  return out;
}

interface Reading {
  start: number;
  end: number;
  refs: ScriptureRef[];
  inBounds: boolean;
}

/** The reader's list, placed in the text: each entry at the next place its
 * words stand. What isn't in the text can't be asked about and is left out. */
function readingsIn(
  text: string,
  references: PageResult['references'],
  numbering: string,
): Reading[] {
  const out: Reading[] = [];
  let from = 0;
  for (const { written, reading } of references) {
    const words = withoutMarks(written).trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;
    // Not from the middle of a word or number: "v. 5" isn't in "v. 57"
    const pattern = new RegExp(
      `(?<![\\p{L}\\p{N}])${words.map(literal).join('\\s*')}(?![\\p{L}\\p{N}])`,
      'gu',
    );
    pattern.lastIndex = from;
    let m = pattern.exec(text);
    if (!m) {
      pattern.lastIndex = 0;
      m = pattern.exec(text);
    }
    if (!m) continue;
    const end = m.index + m[0].length;
    from = Math.max(from, end);
    const parsed = parsedReadings(reading ?? '', numbering);
    out.push({
      start: m.index,
      end,
      refs: parsed.map((p) => p.ref),
      inBounds: parsed.every((p) => p.inBounds),
    });
  }
  return out;
}

const literal = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** "LEV 14:5"; also "LEV 14:3,5" and "LEV 14:3; LEV 14:5", though asked for
 * one entry each. */
function parsedReadings(reading: string, numbering: string) {
  const out: NonNullable<ReturnType<typeof parseReading>>[] = [];
  for (const part of reading.split(';')) {
    const [first, ...verses] = part.split(',');
    const chapter = /^(.*\d\s*:)/.exec(first)?.[1];
    const all = chapter
      ? [first, ...verses.map((v) => `${chapter}${v.trim()}`)]
      : [part];
    for (const r of all) {
      const parsed = parseReading(r, numbering);
      if (parsed) out.push(parsed);
    }
  }
  return out;
}

/** What the check offers: the link to make, named as the page counts. */
function suggest(
  ref: ScriptureRef | undefined,
  canonical: ScriptureRef | null,
  o: LinkOptions,
): Pick<VerseDoubt, 'suggestion'> {
  const href = canonical && formatScriptureHref(canonical);
  // An href can't name a chapter English Bibles don't have
  if (!ref || !href || !getBook(ref.book)) return {};
  return { suggestion: { href, label: refLabel(ref, o.locale) } };
}

/** "3 Mosebog 14,5" / "Leviticus 14:5"; one psalm is "Salme 23,4". */
function refLabel(ref: ScriptureRef, locale: BookLocale): string {
  const sep = locale === 'da' ? ',' : ':';
  const name =
    ref.book === 'PSA' ? ONE_PSALM[locale] : bookName(ref.book, locale);
  let label = `${name} ${ref.chapter}`;
  if (ref.verse === undefined) return label;
  label += `${sep}${ref.verse}`;
  if (ref.endVerse === undefined) return label;
  return ref.endChapter !== undefined && ref.endChapter !== ref.chapter
    ? `${label}–${ref.endChapter}${sep}${ref.endVerse}`
    : `${label}–${ref.endVerse}`;
}
