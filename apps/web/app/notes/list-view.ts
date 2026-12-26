import { bookIndex, chapterCount, type Reference } from "@biblestdy/shared";

/**
 * What the Notes list shows, kept in the URL so Back and a reload return to
 * it, with or without a note open (`/notes/:id` keeps the query): the index,
 * one book, a chapter or its verses, every note (newest first), notes without
 * a book, or a topic.
 */
export type ListView =
  | { kind: "home" }
  | { kind: "all" }
  | { kind: "none" }
  | { kind: "book"; book: string }
  | PassageView
  | { kind: "topic"; topic: string };

/** A chapter, or verses in it, in the numbers of the translation being read.
 * `endVerse` Infinity: to the chapter's end. */
export type PassageView = { kind: "passage"; book: string; chapter: number; verse?: number; endVerse?: number };

/** What is written on a typed or picked place; across chapters it is the
 * first chapter's part. */
export function passageView(ref: Reference): PassageView {
  const chapter = ref.chapter ?? 1;
  const view: PassageView = { kind: "passage", book: ref.book, chapter };
  if (ref.verse === undefined) return view;
  view.verse = ref.verse;
  if (ref.endChapter !== undefined && ref.endChapter > chapter) view.endVerse = Infinity;
  else if (ref.endVerse !== undefined && ref.endVerse > ref.verse) view.endVerse = ref.endVerse;
  return view;
}

const NUMBER = /^[1-9]\d{0,2}$/;
const VERSES = /^([1-9]\d{0,2})(?:-([1-9]\d{0,2}|end))?$/;

function parsePassage(book: string, params: URLSearchParams): PassageView | null {
  const chapter = params.get("chapter") ?? "";
  if (!NUMBER.test(chapter) || Number(chapter) > Math.max(chapterCount(book, "eng"), chapterCount(book, "org"))) return null;
  const view: PassageView = { kind: "passage", book, chapter: Number(chapter) };
  const verses = VERSES.exec(params.get("verse") ?? "");
  if (!verses) return view;
  view.verse = Number(verses[1]);
  const end = verses[2] === "end" ? Infinity : Number(verses[2]);
  if (end > view.verse) view.endVerse = end;
  return view;
}

/** `?topic=` / `?book=LEV|all|none`, `&chapter=8&verse=28-30`; anything else
 * is the index. */
export function parseListView(params: URLSearchParams): ListView {
  const topic = params.get("topic")?.trim();
  if (topic) return { kind: "topic", topic };
  const book = params.get("book")?.toUpperCase();
  if (book === "ALL") return { kind: "all" };
  if (book === "NONE") return { kind: "none" };
  if (book && bookIndex(book) >= 0) return parsePassage(book, params) ?? { kind: "book", book };
  return { kind: "home" };
}

/** The view's query string, "" for the index. */
export function listQuery(view: ListView): string {
  switch (view.kind) {
    case "home":
      return "";
    case "topic":
      return `?${new URLSearchParams({ topic: view.topic })}`;
    case "book":
      return `?book=${view.book}`;
    case "passage": {
      const end = view.endVerse === undefined ? "" : `-${view.endVerse === Infinity ? "end" : view.endVerse}`;
      return `?book=${view.book}&chapter=${view.chapter}${view.verse === undefined ? "" : `&verse=${view.verse}${end}`}`;
    }
    default:
      return `?book=${view.kind}`;
  }
}

/** The Notes page's URL for a view, with a note open or not. */
export function notesHref(view: ListView, id?: string): string {
  return `/notes${id ? `/${id}` : ""}${listQuery(view)}`;
}
