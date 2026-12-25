import {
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
import { cleanPage, quoteAt } from './clean';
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
  /** target 'new': what the note is about. */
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
  let firstBook: string | null = null;
  let linked = 0;
  let renumbered = false;
  const checks: PaperCheck[] = [];
  const leftOut = new Set<PaperLeftOut>();
  /** Where the page before left off, and whose chapter numbers that uses. */
  let carried: { at: Reference; scheme?: Scheme } | null = place && {
    at: {
      book: place.book,
      ...(place.chapter !== undefined && { chapter: place.chapter }),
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
    firstBook ??= links.links[0]?.canonical.book ?? null;
    page.left_out.forEach((kind) => leftOut.add(kind));

    const { heading, blocks } = clean;
    if (heading && n === 0) title = clip(heading.text, MAX_TITLE);
    if (heading && n === 0 && target === 'new') {
      const named = links.links.filter((l) => l.inline === heading);
      if (named.length > 0) {
        const { book, chapter } = named[0].written;
        headingAbout = { book, chapter, scheme };
        blocks.unshift(referenceLine(heading, named));
      }
    } else if (heading) {
      blocks.unshift({ type: 'heading', depth: 2, inline: heading });
    }
    const text = writeMarkdown(blocks);
    if (text) markdown += (markdown ? '\n\n' : '') + text;
    if (markdown.length > MAX_BODY) return { ok: false, tooLongAt: id };
    checks.push(...checksOf(id, clean.doubts, links.doubts, clean, blocks));
  }

  const about = target === 'new' ? (headingAbout ?? place) : null;
  if (target === 'new' && !about && pages.length > 0) {
    checks.unshift(bookCheck(pages[0].id, firstBook));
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

/** Pages often name no book. The person is asked; nothing is guessed. */
function bookCheck(pageId: string, linkedBook: string | null): PaperCheck {
  return {
    id: `${pageId}-book`,
    kind: 'book',
    pageId,
    quote: '',
    before: '',
    after: '',
    alternatives: [],
    books: linkedBook ? [linkedBook] : [],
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
