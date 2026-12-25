import type { BookLocale, PaperCheck } from '@biblestdy/shared';
import {
  inlinesOf,
  parseInline,
  parseMarkdown,
  type Block,
  type Inline,
} from './markdown';
import type { PageResult } from './prompt';

/** Doubt about some words of a text: found by position until the text is
 * written, then stored as a PaperCheck. */
export interface Doubt {
  kind: 'word' | 'unreadable';
  inline: Inline;
  start: number;
  end: number;
  alternatives: string[];
}

/** One page, ready for linking: its text without marks, and what they said. */
export interface CleanPage {
  heading: Inline | null;
  blocks: Block[];
  /** In reading order, the heading's first. */
  doubts: Doubt[];
}

const UNREADABLE: Record<BookLocale, string> = {
  da: '[ulæseligt]',
  en: '[unreadable]',
};

const MARK = /⟦([^⟦⟧]*)⟧/g;
const MAX_ALTERNATIVES = 2;
/** How much text beside a check's words helps to find them again. */
const BESIDE = 24;

/** Reads the reader's markdown (dropping links, images and HTML) and turns
 * its ⟦doubt marks⟧ into words and doubts. */
export function cleanPage(page: PageResult, locale: BookLocale): CleanPage {
  const heading = page.heading ? parseInline(page.heading) : null;
  const blocks = parseMarkdown(page.markdown);
  const doubts: Doubt[] = [];
  const texts = [...(heading ? [heading] : []), ...inlinesOf(blocks)];
  for (const inline of texts) {
    doubts.push(...takeMarks(inline, UNREADABLE[locale]));
  }
  // Told not to repeat the heading, a reader may still do it
  const [first] = blocks;
  if (
    heading &&
    (first?.type === 'heading' || first?.type === 'paragraph') &&
    first.inline.text === heading.text
  ) {
    blocks.shift();
    return {
      heading,
      blocks,
      doubts: doubts.filter((d) => d.inline !== first.inline),
    };
  }
  return { heading: heading?.text ? heading : null, blocks, doubts };
}

/** Replaces the marks in one text by their best reading, in place. */
function takeMarks(inline: Inline, unreadable: string): Doubt[] {
  const doubts: Doubt[] = [];
  let text = '';
  const format: number[] = [];
  let from = 0;
  const copy = (to: number) => {
    text += inline.text.slice(from, to);
    format.push(...inline.format.slice(from, to));
  };
  for (const m of inline.text.matchAll(MARK)) {
    copy(m.index);
    from = m.index + m[0].length;
    const [best, ...others] = m[1].split('|').map((w) => w.trim());
    const known = best !== '' && best !== '?';
    const word = known ? best : unreadable;
    const start = text.length;
    text += word;
    // The format of the mark's own first word, which may be bold inside it
    const f = inline.format[m.index + 1] ?? 0;
    format.push(...Array.from({ length: word.length }, () => f));
    doubts.push({
      kind: known ? 'word' : 'unreadable',
      inline,
      start,
      end: text.length,
      alternatives: [...new Set(others)]
        .filter((w) => w !== '' && w !== '?' && w !== best)
        .slice(0, known ? MAX_ALTERNATIVES : 0),
    });
  }
  copy(inline.text.length);
  // A mark that was never closed is no mark
  const stray = /[⟦⟧]/g;
  if (doubts.length === 0 && !stray.test(text)) return doubts;
  inline.format = format.filter((_, i) => !'⟦⟧'.includes(text[i]));
  for (const d of doubts) {
    const gone = (to: number) => text.slice(0, to).replace(/[^⟦⟧]/g, '').length;
    const [start, end] = [d.start - gone(d.start), d.end - gone(d.end)];
    d.start = start;
    d.end = end;
  }
  inline.text = text.replace(stray, '');
  return doubts;
}

/** A mark written out in one of the reader's own answers: its best reading. */
export const withoutMarks = (text: string): string =>
  text.replace(MARK, (_, inner: string) => inner.split('|')[0].trim());

/** Text cut at any length, without the half of a character (an emoji) left at
 * the cut: Postgres can't store one. */
export const wholeCharacters = (text: string): string =>
  text.replace(/\p{Surrogate}/gu, '');

/** The words at a position and the text beside them, as a check keeps them. */
export function quoteAt(
  inline: Inline,
  start: number,
  end: number,
): Pick<PaperCheck, 'quote' | 'before' | 'after'> {
  const { text } = inline;
  return {
    quote: text.slice(start, end),
    before: wholeCharacters(text.slice(Math.max(0, start - BESIDE), start)),
    after: wholeCharacters(text.slice(end, end + BESIDE)),
  };
}
