import { bookIndex } from "@biblestdy/shared";

/**
 * What the Notes list shows, kept in the URL so Back and a reload return to
 * it, with or without a note open (`/notes/:id` keeps the query): the index,
 * one book, every note (newest first), notes without a book, or a topic.
 */
export type ListView =
  | { kind: "home" }
  | { kind: "all" }
  | { kind: "none" }
  | { kind: "book"; book: string }
  | { kind: "topic"; topic: string };

/** `?topic=` / `?book=LEV|all|none`; anything else is the index. */
export function parseListView(params: URLSearchParams): ListView {
  const topic = params.get("topic")?.trim();
  if (topic) return { kind: "topic", topic };
  const book = params.get("book")?.toUpperCase();
  if (book === "ALL") return { kind: "all" };
  if (book === "NONE") return { kind: "none" };
  if (book && bookIndex(book) >= 0) return { kind: "book", book };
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
    default:
      return `?book=${view.kind}`;
  }
}

/** The Notes page's URL for a view, with a note open or not. */
export function notesHref(view: ListView, id?: string): string {
  return `/notes${id ? `/${id}` : ""}${listQuery(view)}`;
}
