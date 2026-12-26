import {
  bookName,
  HIGHLIGHT_COLORS,
  suggestBooks,
  type Annotation,
  type BookLocale,
  type Highlight,
  type HighlightColor,
  type Note,
  type Reference,
  type Tag,
} from "@biblestdy/shared";
import { referenceLabel } from "~/lib/reference-label";
import { placesToOffer, START_PLACES } from "~/lib/recent-passages";
import { chapterHref, referenceHref } from "../reader/chapter-nav";
import { notesHref, passageView } from "../notes/list-view";
import { noteMarkId } from "../reader/spotlight";
import { bookQuery, compareQuery, findPassages, reversedBook, typoBooks, type PassageHit } from "./passage-query";

/**
 * Command palette results (one pure function, so the ranking is testable):
 * the typed text → fixed, grouped rows. Empty, it's a launcher: a few
 * commands, then recently read. Typed, it's a search: the passages it could
 * mean come first ("rom 8:28 ⏎" is one step; "j3" offers John 3, James 3…,
 * see passage-query), then books, your study
 * (colours, notes, margin notes, highlights), topics, and commands last.
 * Order never changes while typing. Prefixes narrow to one group: `>`
 * commands, `#` topics, `@` notes (and margin notes, highlights). Marks also
 * match on their marked words (`quote`); highlights also on the reader's own
 * name for their colour ("God speaking" — not plain "gold", too noisy; that
 * finds the colour itself). Rows carry the words to bold (`match`).
 * A group shows five rows, then "Show all 12", which opens it in place.
 * Never touches scripture (reading quota): rows are references and titles.
 */

export type GroupId =
  | "recent"
  | "start"
  | "passage"
  | "books"
  | "actions"
  | "notes"
  | "annotations"
  | "highlights"
  | "colors"
  | "topics"
  | "hint";

export type PaletteItem = {
  id: string;
  group: GroupId;
  label: string;
  detail?: string;
  /** Navigational rows are links (⌘/Ctrl-click opens a new tab). */
  href?: string;
  /** Action rows run this registry id. */
  action?: string;
  shortcut?: string;
  checked?: boolean;
  /** Tab puts this text in the input (book completion). */
  complete?: string;
  /** Not selectable (a hint line). */
  disabled?: boolean;
  /** Opens in this translation (a margin note lives in one). */
  translationId?: string;
  /** A highlight row's colour (dot). */
  color?: HighlightColor;
  /** Small kind hint after the label ("Mark": a margin note without words). */
  kind?: string;
  /** The typed words, to bold where they hit label, detail and kind. */
  match?: string;
  /** A colour row: brings this colour out in the reader (colour key filter). */
  filterColor?: HighlightColor;
  /** Opens Compare translations for this passage, without moving the reader (#167). */
  compare?: Reference & { chapter: number };
  /** "Show all 12": shows the rest of this group, in place. */
  opens?: GroupId;
};

export type PaletteAction = {
  id: string;
  label: string;
  /** Extra words that find it, both UI languages ("mørk", "dark"). */
  keywords: string[];
  shortcut?: string;
  checked?: boolean;
  /** Offered on the empty palette. */
  common?: boolean;
};

/** `page`: 0-based, the one last open (absent = the first). */
export type RecentPassage = { book: string; chapter: number; page?: number };

export type PaletteContext = {
  locale: BookLocale;
  bookName: (id: string) => string;
  notes: Note[];
  /** Margin notes (inline annotations), most recent first. */
  annotations: Annotation[];
  /** Highlights, newest first. */
  highlights: Highlight[];
  tags: Tag[];
  actions: PaletteAction[];
  recent: RecentPassage[];
  here: RecentPassage;
  /** The phone's search screen (#243): empty, where you've read comes
   * first, then where to start (newcomers, or nothing read), then at most
   * `LIMITS.phoneCommon` commands. Absent: the desktop launcher order. */
  phone?: boolean;
  /** The phone's Search page: no chapter is on screen, so every place read
   * lately is one to go to, by its plain name; the good places to start always
   * stand there; commands only when typed. */
  page?: boolean;
  /** The reading translation: a note opens on its anchor in this one. */
  translationId: string;
  /** A translation's abbreviation ("KJV"), shown on other-version rows. */
  translationAbbr: (id: string) => string;
  /** The reader's own name for a highlight colour ("God speaking"), if any. */
  colorLabel: (c: HighlightColor) => string | undefined;
  /** A colour's plain names, both UI languages ("blue", "blå"): find its row. */
  colorWords: (c: HighlightColor) => string[];
  labels: {
    /** Detail of a passage found through a typo ("jonh 3" → John 3). */
    closest: string;
    morePassages: (n: number) => string;
    invalid: string;
    /** Nothing found: says so, with the typed text. */
    noMatches: (q: string) => string;
    /** The last row of a group with more than it shows: "Show all 12". */
    showAll: (n: number) => string;
    /** A colour row: "Focus on God speaking" + "Colour · 2 highlights". */
    focusColor: (name: string) => string;
    colorDetail: (n: number) => string;
    untitled: string;
    /** Kind hint of a margin note that's only a pen mark (no words). */
    mark: string;
    /** "Continue: John 3, page 2" (page 0-based; none on the first). */
    continueAt: (place: string, page?: number) => string;
    /** A good place to start's plain line (START_PLACES `line`). */
    startLine: (line: string) => string;
    /** "Compare John 3:16" under a typed passage (#167); absent = not offered. */
    compareRef?: (ref: string) => string;
    /** "What you wrote on John 3:16": its page in Notes. */
    writtenOn: (ref: string) => string;
  };
};

/** `group`: rows before "Show all"; `narrowed`: the same, when a prefix asks
 * for that kind alone. */
export const LIMITS = { group: 5, narrowed: 50, recent: 5, common: 4, phoneCommon: 3 };

/** Lowercase, accents folded (é → e), so matching ignores both. */
export function fold(s: string): string {
  return s.toLocaleLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
}

/** Every query word starts some word of the text ("da mo" ↔ "Dark mode"). */
export function wordPrefixMatch(text: string, query: string): boolean {
  const words = fold(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  return fold(query)
    .split(/\s+/)
    .filter(Boolean)
    .every((q) => words.some((w) => w.startsWith(q)));
}

/**
 * Where the typed words hit `text`, as [start, end) ranges into it (for
 * bold): the start of every word that a query word starts, as
 * `wordPrefixMatch` matches — case- and accent-insensitive ("guds" in
 * "Guds", "anden" in "Ånden"), all hits, merged and in order.
 */
export function matchRanges(text: string, query: string): [number, number][] {
  const words = fold(query).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  if (!words.length || !text) return [];
  // The folded text, each folded char mapped back to its original char
  let folded = "";
  const from: number[] = [];
  const to: number[] = [];
  for (let i = 0; i < text.length; ) {
    const ch = String.fromCodePoint(text.codePointAt(i)!);
    const f = fold(ch);
    for (let k = 0; k < f.length; k++) {
      from.push(i);
      to.push(i + ch.length);
    }
    folded += f;
    i += ch.length;
  }
  const hits: [number, number][] = [];
  for (const m of folded.matchAll(/[\p{L}\p{N}]+/gu)) {
    // The longest query word that starts this word
    const len = Math.max(0, ...words.filter((w) => m[0].startsWith(w)).map((w) => w.length));
    if (len) hits.push([from[m.index], to[m.index + len - 1]]);
  }
  return hits;
}

export { plainText } from "~/lib/plain-text";
import { plainText } from "~/lib/plain-text";

/** A passage row's words to bold: letters and numbers apart ("j3" → "j 3":
 * the J of John, the 3). */
function passageMatch(q: string): string {
  return q.match(/\p{L}+|\d+/gu)?.join(" ") ?? "";
}

/** A passage as the reader's language writes it ("Salme 23", "Johannes
 * 3,16"): the app's one reference formatter, so a row reads as the Notes
 * page and the reader do. */
function refLabel(ctx: PaletteContext, ref: Reference): string {
  return referenceLabel(ref, ctx.bookName, ctx.locale);
}

/** The anchor a row shows and opens: the one that matched the typed passage,
 * else the one in the reading translation, else the first. */
function noteItem(ctx: PaletteContext, note: Note, q: string, snippet?: string, matched?: Note["anchors"][number]): PaletteItem {
  const a = matched ?? note.anchors.find((x) => x.translationId === ctx.translationId) ?? note.anchors[0];
  const more = new Set(note.anchors.map((x) => `${x.book}${x.chapter}${x.startVerse}`)).size - 1;
  const ref = a && refLabel(ctx, { book: a.book, chapter: a.chapter, verse: a.startVerse });
  const title = note.title.trim() || plainText(note.body).slice(0, 60) || ctx.labels.untitled;
  return {
    id: `note:${note.id}`,
    group: "notes",
    label: title,
    detail: [ref, more > 0 && ctx.labels.morePassages(more), snippet].filter(Boolean).join(" · ") || undefined,
    // Lands on the reference with the reader's one spotlight (#210)
    href: a
      ? `/read/${a.book}/${a.chapter}?note=${note.id}&mark=${encodeURIComponent(noteMarkId({ noteId: note.id, id: a.id }))}`
      : `/notes/${note.id}`,
    match: q || undefined,
  };
}

/** ±40 characters around the first hit of the first query word. */
function snippet(text: string, query: string): string | undefined {
  const q = fold(query).split(/\s+/)[0];
  if (!q) return undefined;
  const i = fold(text).indexOf(q);
  if (i < 0) return undefined;
  const start = Math.max(0, i - 40);
  return `${start > 0 ? "…" : ""}${text.slice(start, i + q.length + 40).trim()}${i + q.length + 40 < text.length ? "…" : ""}`;
}

/** ~80 characters: around the match, else the start. */
function excerpt(text: string, q: string): string {
  return snippet(text, q) ?? (text.length > 80 ? `${text.slice(0, 80).trim()}…` : text);
}

type Mark = Pick<Annotation, "book" | "chapter" | "startVerse" | "endVerse" | "translationId"> & { quote?: string | null };

/** Where a mark sits ("John 3:16"), plus the version if not this one, and
 * how to open it there. */
function markPlace(ctx: PaletteContext, a: Mark) {
  const end = a.endVerse !== a.startVerse ? a.endVerse : undefined;
  const ref = refLabel(ctx, { book: a.book, chapter: a.chapter, verse: a.startVerse, endVerse: end });
  const other = a.translationId !== ctx.translationId;
  return {
    ref,
    detail: other ? `${ref} · ${ctx.translationAbbr(a.translationId)}` : ref,
    href: referenceHref({ book: a.book, chapter: a.chapter, verse: a.startVerse }),
    translationId: other ? a.translationId : undefined,
  };
}

/** A margin note's own words (none for a pen mark without text). */
const noteText = (a: { text?: string | null }) => a.text?.trim() ?? "";
const quoteOf = (a: Mark) => a.quote?.trim() ?? "";

/** A margin note: its words, where it sits, and the version if not this one.
 * A pen mark without words shows the marked words instead ("Mark"); a match
 * only in the marked words shows them after the place. */
function annotationItem(ctx: PaletteContext, a: Annotation, q: string): PaletteItem {
  const { ref, detail, ...open } = markPlace(ctx, a);
  const text = noteText(a);
  const quote = quoteOf(a);
  const inQuote = !!q && !!quote && !(text && wordPrefixMatch(text, q));
  return {
    id: `annotation:${a.id}`,
    group: "annotations",
    label: text ? excerpt(text, q) : quote ? excerpt(quote, q) : ref,
    detail: text && inQuote ? `${detail} · ${excerpt(quote, q)}` : detail,
    kind: text ? undefined : ctx.labels.mark,
    match: q || undefined,
    ...open,
  };
}

/** A highlight: the marked words (around the match), its colour, where. */
function highlightItem(ctx: PaletteContext, h: Highlight, q: string): PaletteItem {
  const { ref, detail, ...open } = markPlace(ctx, h);
  const quote = quoteOf(h);
  return {
    id: `highlight:${h.id}`,
    group: "highlights",
    label: quote ? excerpt(quote, q) : ref,
    detail,
    color: h.color,
    // A renamed colour says what it means ("God speaking")
    kind: ctx.colorLabel(h.color),
    match: q || undefined,
    ...open,
  };
}

const actionItem = (a: PaletteAction, q = ""): PaletteItem => ({
  id: `action:${a.id}`,
  group: "actions",
  label: a.label,
  action: a.id,
  shortcut: a.shortcut,
  checked: a.checked,
  match: q || undefined,
});

const NONE_OPEN: ReadonlySet<GroupId> = new Set();

/** The rows for the typed text; `opened`: the groups shown in full. */
export function buildResults(input: string, ctx: PaletteContext, opened = NONE_OPEN): PaletteItem[] {
  return search(input, ctx, opened).items;
}

/** The rows, and whether the reader's own words were searched for what is
 * typed (not a passage, topics or commands alone): then the list ends by
 * saying that the Bible text wasn't. */
export function search(input: string, ctx: PaletteContext, opened = NONE_OPEN): { items: PaletteItem[]; words: boolean } {
  const raw = input.trim();
  return raw ? typedResults(raw, ctx, opened) : { items: launcher(ctx), words: false };
}

function launcher(ctx: PaletteContext): PaletteItem[] {
  if (ctx.page) {
    const recent = placesToOffer(ctx.recent, null, LIMITS.recent);
    return [
      ...[...(recent.continueAt ? [recent.continueAt] : []), ...recent.recent].map((r): PaletteItem => ({
        id: `recent:${r.book}/${r.chapter}`,
        group: "recent",
        label: refLabel(ctx, r),
        href: chapterHref(r, r.page ?? 0),
      })),
      ...START_PLACES.map((s): PaletteItem => ({ id: `start:${s.book}/${s.chapter}`, group: "start", label: refLabel(ctx, s), detail: ctx.labels.startLine(s.line), href: chapterHref(s) })),
    ];
  }
  // A launcher: a few commands first, then where you were — "Continue"
  // first, each on the page last open (#142) — and, for a newcomer, good
  // places to start
  const common = ctx.actions.filter((a) => a.common).slice(0, ctx.phone ? LIMITS.phoneCommon : LIMITS.common).map((a) => actionItem(a));
  const out: PaletteItem[] = ctx.phone ? [] : common;
  const offer = placesToOffer(ctx.recent, ctx.here, LIMITS.recent);
  const recentItem = (r: RecentPassage, label: string): PaletteItem => ({
    id: `recent:${r.book}/${r.chapter}`,
    group: "recent",
    label,
    href: chapterHref(r, r.page ?? 0),
  });
  if (offer.continueAt) out.push(recentItem(offer.continueAt, ctx.labels.continueAt(refLabel(ctx, offer.continueAt), offer.continueAt.page)));
  for (const r of offer.recent) out.push(recentItem(r, refLabel(ctx, r)));
  // Phone: the top is never only commands (Sofie) — nothing read, start here
  if (offer.start || (ctx.phone && !offer.continueAt)) {
    for (const s of START_PLACES) {
      if (s.book === ctx.here.book && s.chapter === ctx.here.chapter) continue;
      out.push({ id: `start:${s.book}/${s.chapter}`, group: "start", label: refLabel(ctx, s), detail: ctx.labels.startLine(s.line), href: chapterHref(s) });
    }
  }
  if (ctx.phone) out.push(...common);
  return out;
}

function typedResults(raw: string, ctx: PaletteContext, opened: ReadonlySet<GroupId>): { items: PaletteItem[]; words: boolean } {
  const prefix = raw[0];
  const only = prefix === ">" ? "actions" : prefix === "#" ? "topics" : prefix === "@" ? "notes" : null;
  // "compare rom 8:28" (#167): the passage, with Compare on top
  const compareText = only || !ctx.labels.compareRef ? null : compareQuery(raw);
  const q = only ? raw.slice(1).trim() : (compareText ?? raw);
  const out: PaletteItem[] = [];
  /** A group's rows: the first few and "Show all", or every one once opened. */
  const add = <T,>(group: GroupId, hits: T[], row: (hit: T, i: number) => PaletteItem, limit = only ? LIMITS.narrowed : LIMITS.group) => {
    const cut = hits.length > limit && !opened.has(group);
    out.push(...(cut ? hits.slice(0, limit) : hits).map(row));
    if (cut) out.push({ id: `more:${group}`, group, label: ctx.labels.showAll(hits.length), opens: group });
  };

  // 1. The passages it could mean (only a sure one scopes your study to
  // it: a typo's guess still searches your words, "3 john" is a book first)
  const bookPart = only ? undefined : /^\s*(\d?\.?\s*\p{L}[\p{L}\s.']*)$/u.exec(q)?.[1];
  const hits = only || bookPart ? [] : findPassages(q, ctx.locale, Infinity);
  const ref = hits[0]?.kind === "exact" || hits[0]?.kind === "prefix" ? hits[0].ref : null;
  const passageItem = (h: PassageHit, i: number): PaletteItem => {
    const label = refLabel(ctx, h.ref);
    return {
      id: i ? `passage:${h.ref.book}` : "passage",
      group: "passage",
      label,
      detail: h.kind === "fuzzy" ? ctx.labels.closest : undefined,
      href: referenceHref(h.ref),
      complete: label,
      match: passageMatch(q),
    };
  };
  // Compare {ref}: after those two (on top with the compare prefix)
  const compareItem: PaletteItem | null =
    ref && ref.chapter !== undefined && ctx.labels.compareRef
      ? { id: "compare", group: "passage", label: ctx.labels.compareRef(refLabel(ctx, ref)), compare: { ...ref, chapter: ref.chapter } }
      : null;
  add("passage", hits, passageItem);
  // Under the go-to row: its page in Notes, everything on it in one place
  if (ref) out.splice(1, 0, { id: "written", group: "passage", label: ctx.labels.writtenOn(refLabel(ctx, ref)), href: notesHref(passageView(ref)) });
  if (compareItem) out.splice(compareText !== null ? 0 : 2, 0, compareItem);

  // 2. Books (word-start, both languages, "first john" too, a misspelt name
  // last); Enter = chapter 1, Tab completes. "3 john" also offers John 3.
  if (bookPart) {
    const found = suggestBooks(bookQuery(bookPart), ctx.locale, Infinity);
    const ids = found.length ? found.map((s) => s.id) : typoBooks(bookPart, ctx.locale);
    add("books", ids, (id) => {
      const name = bookName(id, ctx.locale);
      const alt = bookName(id, ctx.locale === "da" ? "en" : "da");
      return { id: `book:${id}`, group: "books", label: name, detail: alt !== name ? alt : undefined, href: `/read/${id}/1`, complete: `${name} `, match: bookPart };
    });
    const flipped = reversedBook(bookPart, ctx.locale);
    if (flipped) out.push(passageItem(flipped, 1));
  } else if (!only && !hits.length && /\d/.test(q) && /\p{L}/u.test(q)) {
    // Looks like a reference but isn't one ("rom 99")
    out.push({ id: "invalid", group: "hint", label: ctx.labels.invalid, disabled: true });
  }

  // 3. Highlight colours, by the reader's name or the plain one ("God
  // speaking", "blue", "blå"): one row each, that brings the colour out
  const colorHit = (c: HighlightColor) =>
    !!q && [ctx.colorLabel(c) ?? "", ...ctx.colorWords(c)].some((w) => w && wordPrefixMatch(w, q));
  if (!only && !ref) {
    const counts = new Map<HighlightColor, number>();
    for (const h of ctx.highlights) counts.set(h.color, (counts.get(h.color) ?? 0) + 1);
    for (const c of HIGHLIGHT_COLORS) {
      const n = counts.get(c);
      if (!n || !colorHit(c)) continue;
      const own = ctx.colorLabel(c);
      out.push({
        id: `color:${c}`,
        group: "colors",
        label: ctx.labels.focusColor(own ?? ctx.colorWords(c)[0]),
        // A renamed colour also says its plain name (found by either)
        detail: `${ctx.labels.colorDetail(n)}${own ? ` · ${ctx.colorWords(c)[0]}` : ""}`,
        color: c,
        filterColor: c,
        match: q,
      });
    }
  }

  // A span on the typed passage (chapter, or verses overlapping the range)
  const onPassage = ref
    ? (() => {
        const from = ref.verse ?? 1;
        const to = ref.verse === undefined ? Infinity : (ref.endChapter && ref.endChapter !== ref.chapter ? Infinity : (ref.endVerse ?? ref.verse));
        return (a: { book: string; chapter: number; startVerse: number; endVerse: number }) =>
          a.book === ref.book && a.chapter === ref.chapter && a.endVerse >= from && a.startVerse <= to;
      })()
    : null;

  // 4. Notes: on the typed passage, else by words (title hits first)
  if (!only || only === "notes") {
    let notes: PaletteItem[] = [];
    if (onPassage) {
      const hits = (n: Note) => n.anchors.filter(onPassage);
      notes = ctx.notes.flatMap((n) => {
        const h = hits(n);
        return h.length ? [noteItem(ctx, n, "", undefined, h.find((a) => a.translationId === ctx.translationId) ?? h[0])] : [];
      });
    } else if (q) {
      const scored: { n: Note; score: number; body: string }[] = [];
      for (const n of ctx.notes) {
        const body = plainText(n.body);
        if (wordPrefixMatch(n.title, q)) scored.push({ n, score: 0, body });
        else if (wordPrefixMatch(body, q)) scored.push({ n, score: 1, body });
      }
      scored.sort((a, b) => a.score - b.score);
      notes = scored.map(({ n, score, body }) => noteItem(ctx, n, q, score === 1 ? snippet(body, q) : undefined));
    }
    add("notes", notes, (n) => n);
  }

  // 5. Margin notes: on the typed passage (this version first, in verse
  // order), else by words
  if (!only || only === "notes") {
    const elsewhere = (a: Annotation) => Number(a.translationId !== ctx.translationId);
    const hits = onPassage
      ? ctx.annotations
          .filter(onPassage)
          .sort((a, b) => elsewhere(a) - elsewhere(b) || a.startVerse - b.startVerse || a.startWord - b.startWord)
      : q
        ? ctx.annotations.filter((a) => wordPrefixMatch(noteText(a), q) || wordPrefixMatch(quoteOf(a), q))
        : [];
    add("annotations", hits, (a) => annotationItem(ctx, a, onPassage ? "" : q));
  }

  // 6. Highlights: on the typed passage (as margin notes), else by the
  // marked words or their colour's own name
  if (!only || only === "notes") {
    const elsewhere = (h: Highlight) => Number(h.translationId !== ctx.translationId);
    const byName = (h: Highlight) => wordPrefixMatch(ctx.colorLabel(h.color) ?? "", q);
    const hits = onPassage
      ? ctx.highlights
          .filter(onPassage)
          .sort((a, b) => elsewhere(a) - elsewhere(b) || a.startVerse - b.startVerse || a.startWord - b.startWord)
      : q
        ? ctx.highlights.filter((h) => wordPrefixMatch(quoteOf(h), q) || byName(h))
        : [];
    add("highlights", hits, (h) => highlightItem(ctx, h, onPassage ? "" : q));
  }

  // 7. Topics
  if ((!only && !ref) || only === "topics") {
    const hits = q ? ctx.tags.filter((t) => wordPrefixMatch(t.name, q)) : ctx.tags;
    add("topics", hits, (t) => ({
      id: `topic:${t.id}`,
      group: "topics",
      label: t.name,
      href: `/notes?topic=${encodeURIComponent(t.name)}`,
      match: q || undefined,
    }));
  }

  // 8. Commands last while searching (still found by name, both languages)
  if (!only || only === "actions") {
    const hits = q ? ctx.actions.filter((a) => wordPrefixMatch([a.label, ...a.keywords].join(" "), q)) : ctx.actions;
    add("actions", hits, (a) => actionItem(a, q), only ? Infinity : LIMITS.group);
  }

  if (out.length === 0) {
    out.push({ id: "none", group: "hint", label: ctx.labels.noMatches(raw), disabled: true });
  }
  // "rom 99" and nothing else: a passage mistyped, not words
  const notAPassage = out.length === 1 && out[0].id === "invalid";
  return { items: out, words: !!q && !ref && (!only || only === "notes") && !notAPassage };
}
