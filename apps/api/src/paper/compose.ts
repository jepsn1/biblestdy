import {
  aboutChapterOf,
  chapterCount,
  sameScriptureRef,
  type BookLocale,
  type NoteAbout,
  type PaperCheck,
  type PaperLeftOut,
  type PaperTarget,
  type Reference,
} from '@biblestdy/shared';
import {
  mapRange,
  numberingOf,
  type Scheme,
} from '@biblestdy/shared/versification';
import { findReferences } from '@biblestdy/shared/reference-finder';
import { cleanPage, quoteAt, type CleanPage } from './clean';
import { linkPage, type LinkedPage } from './link';
import { inlinesOf, writeMarkdown, type Block, type Inline } from './markdown';
import type { PageResult } from './prompt';

const MAX_TITLE = 200;
/** What a note's text may be (note.dto.ts). */
const MAX_BODY = 100_000;

export interface ComposeInput {
  /** The pages that were read, in order. */
  pages: { id: string; page: PageResult }[];
  target: PaperTarget;
  /** Where the user started from. */
  place: NoteAbout | null;
  locale: BookLocale;
  /** The translation being read: an English or other page is taken to count
   * verses its way. null = unknown. */
  reading: { abbreviation: string; language: string } | null;
}

export interface Composed {
  title: string;
  markdown: string;
  /** target 'new': the book the note is put under. A chapter only when the
   * page's own heading says so. */
  about: NoteAbout | null;
  checks: PaperCheck[];
  leftOut: PaperLeftOut[];
  linked: number;
  renumbered: boolean;
}

/** Joins the pages read into one text with links and questions. Pure. Fails
 * only when the text is longer than a note can be, naming the page that made
 * it so. */
export function composeNote(
  input: ComposeInput,
): { ok: true; note: Composed } | { ok: false; tooLongAt: string } {
  const { pages, target, place, locale } = input;
  let title = '';
  let markdown = '';
  let headingAbout: NoteAbout | null = null;
  /** Books the heading only mentions: one-tap answers to "which book". */
  let mentioned: string[] = [];
  /** A verse, linked or asked about, says where the note belongs. */
  let places = false;
  let linked = 0;
  let renumbered = false;
  const checks: PaperCheck[] = [];
  const leftOut = new Set<PaperLeftOut>();
  /** Where the page before left off, and whose chapter numbers that uses. */
  let carried: { at: Reference; scheme?: Scheme } | null = place && {
    at: {
      book: place.book,
      ...(place.chapter !== undefined && { chapter: place.chapter }),
      ...(chapterCount(place.book) === 1 && { chapter: 1 }),
    },
    scheme: place.scheme,
  };

  for (const [n, { id, page }] of pages.entries()) {
    const language = page.language === 'other' ? locale : page.language;
    const numbering = numberingFor(page.language, input.reading);
    const { scheme } = numberingOf(numbering);
    const clean = cleanPage(page, language);
    const links = linkPage(clean, page.references, {
      language,
      locale,
      numbering,
      carried: carried && inScheme(carried.at, carried.scheme, scheme),
    });
    carried = links.context && { at: links.context, scheme };
    linked += links.links.length;
    renumbered ||= links.links.some(
      (l) => !sameScriptureRef(l.written, l.canonical),
    );
    page.left_out.forEach((kind) => leftOut.add(kind));

    const { heading, blocks } = clean;
    if (heading && n === 0) title = clip(heading.text, MAX_TITLE);
    if (heading && n === 0 && target === 'new') {
      const said = placeOf(heading, links, clean, { language, numbering });
      headingAbout = said.about;
      mentioned = said.books;
      const linkedHere = links.links.filter((l) => l.inline === heading);
      if (linkedHere.length > 0) {
        blocks.unshift(referenceLine(heading, linkedHere));
      }
    } else if (heading) {
      blocks.unshift({ type: 'heading', depth: 2, inline: heading });
    }
    places ||= links.links.length > 0 || links.doubts.some((d) => d.suggestion);
    const text = writeMarkdown(blocks);
    if (text) markdown += (markdown ? '\n\n' : '') + text;
    if (markdown.length > MAX_BODY) return { ok: false, tooLongAt: id };
    checks.push(...checksOf(id, clean.doubts, links.doubts, clean, blocks));
  }

  const started = place && { book: place.book };
  const about = target === 'new' ? (headingAbout ?? started) : null;
  if (target === 'new' && !about && !places && pages.length > 0) {
    checks.unshift(bookCheck(pages[0].id, mentioned));
  }
  return {
    ok: true,
    note: {
      title,
      markdown,
      about,
      checks,
      leftOut: [...leftOut],
      linked,
      renumbered,
    },
  };
}

/** A place in another numbering of chapters. Only a chapter that is one whole
 * chapter there too comes along: Danish Joel 3 is the end of English Joel 2,
 * so "v. 1" would count from the wrong verse. Else just the book. */
function inScheme(
  at: Reference,
  from: Scheme | undefined,
  to: Scheme,
): Reference {
  const { book, chapter } = at;
  if (chapter === undefined || from === undefined || from === to) return at;
  const over = (c: number, a: Scheme, b: Scheme) => {
    const plain = (scheme: Scheme) => ({ scheme, overrides: [] });
    const slices = mapRange({ book, chapter: c }, plain(a), plain(b));
    const chapters = new Set(
      slices.filter((s) => s.kind !== 'unmapped').map((s) => s.chapter),
    );
    return chapters.size === 1 ? [...chapters][0] : null;
  };
  const there = over(chapter, from, to);
  return there !== null && over(there, to, from) === chapter
    ? { book, chapter: there }
    : { book };
}

/** Whose verse numbers a page uses: Danish Bibles count the Old Testament the
 * Hebrew way. */
function numberingFor(
  language: PageResult['language'],
  reading: ComposeInput['reading'],
): string {
  if (language === 'da') return 'BPH';
  if (language === 'en' && !reading?.language.startsWith('en')) return 'NIV';
  return reading?.abbreviation ?? 'NIV';
}

/** What may stand between the parts of "Matt 5-7" and "Joh 3 og 5". */
const TOGETHER = /^\s*(?:[-–—.,;&+]|og|and|samt|til|to|through)*\s*$/i;

/**
 * Where a heading puts the page: its first reference that isn't a
 * look elsewhere ("jf. Sl 23"), or the book it names and nothing else.
 * Several chapters are the book: About names one at most. A book named among
 * other words is only offered.
 */
function placeOf(
  heading: Inline,
  { links }: LinkedPage,
  { doubts }: CleanPage,
  { language, numbering }: { language: BookLocale; numbering: string },
): { about: NoteAbout | null; books: string[] } {
  const { scheme } = numberingOf(numbering);
  const { matches, named } = findReferences(heading.text, {
    locale: language,
    numbering,
    context: null,
  });
  const aside = (start: number) =>
    matches.some((m) => m.start === start && m.aside);
  const main = links.find((l) => l.inline === heading && !aside(l.start));
  if (main) {
    const { book, chapter, endChapter = chapter } = main.written;
    let last = endChapter;
    let end = main.end;
    for (const m of matches) {
      if (m.start < end) continue;
      if (m.ref.book !== book || m.aside) break;
      if (!TOGETHER.test(heading.text.slice(end, m.start))) break;
      last = m.ref.endChapter ?? m.ref.chapter;
      if (last !== chapter) break;
      end = m.end;
    }
    const about = aboutChapterOf(book, chapter, scheme);
    return { about: last === chapter ? about : { book }, books: [] };
  }
  const sure = named.find(
    (n) =>
      n.alone &&
      !doubts.some(
        (d) => d.inline === heading && d.start < n.end && d.end > n.start,
      ),
  );
  return {
    about: sure ? { book: sure.book } : null,
    books: named.map((n) => n.book),
  };
}

/** The heading became the title, which can't hold a link: its references
 * open the text instead, as written. */
function referenceLine(heading: Inline, links: LinkedPage['links']): Block {
  const start = links[0].start;
  const end = links[links.length - 1].end;
  return {
    type: 'paragraph',
    inline: {
      text: heading.text.slice(start, end),
      format: heading.format.slice(start, end).map(() => 0),
      links: heading.links.map((l) => ({
        ...l,
        start: l.start - start,
        end: l.end - start,
      })),
    },
  };
}

/** A page's questions in reading order, a word before the verse it is in. */
function checksOf(
  pageId: string,
  words: ReturnType<typeof cleanPage>['doubts'],
  verses: LinkedPage['doubts'],
  { heading }: { heading: Inline | null },
  blocks: Block[],
): PaperCheck[] {
  const order = new Map<Inline, number>();
  if (heading) order.set(heading, -1);
  inlinesOf(blocks).forEach((t, i) => {
    if (!order.has(t)) order.set(t, i);
  });
  const all = [
    ...words.map((d) => ({ ...d, suggestion: undefined })),
    ...verses.map((d) => ({ ...d, kind: 'verse' as const, alternatives: [] })),
  ].sort(
    (a, b) =>
      (order.get(a.inline) ?? 0) - (order.get(b.inline) ?? 0) ||
      a.start - b.start,
  );
  return all.map((d, i) => ({
    id: `${pageId}-${i + 1}`,
    kind: d.kind,
    pageId,
    ...quoteAt(d.inline, d.start, d.end),
    alternatives: d.alternatives,
    ...(d.suggestion && { suggestion: d.suggestion }),
    done: false,
  }));
}

/** The page names no book and no verse, and was started from none: the person
 * is asked; nothing is guessed. */
function bookCheck(pageId: string, books: string[]): PaperCheck {
  return {
    id: `${pageId}-book`,
    kind: 'book',
    pageId,
    quote: '',
    before: '',
    after: '',
    alternatives: [],
    books: [...new Set(books)].slice(0, 2),
    done: false,
  };
}

/** At most `max` characters, never half of one. */
function clip(text: string, max: number): string {
  if (text.length <= max) return text;
  return text
    .slice(0, max)
    .replace(/[\uD800-\uDBFF]$/, '')
    .trimEnd();
}
