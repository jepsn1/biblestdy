import type { PaperResult } from "@biblestdy/shared";

/** The words and numbers of a markdown text, in order: what stays the same
 * however an editor spells its lists, escapes and links. */
function wordsOf(markdown: string): string {
  return markdown
    .replace(/\[((?:\\.|[^\]\\])*)\]\((?:\\.|[^)\\])*\)/g, "$1")
    .replace(/<\/?[a-z][^>]*>/gi, "")
    .replace(/&(?:#x?[\da-f]+|[a-z]+);/gi, "")
    .replace(/[^\p{L}\p{N}]+/gu, "")
    .toLowerCase();
}

/** Whether a note's text already holds the page's. */
export function holdsText(body: string, page: string): boolean {
  return wordsOf(body).includes(wordsOf(page));
}

/** What goes into the note. A blank note takes the page's heading as its
 * title, so the heading isn't said twice. */
export function insertion(result: PaperResult, note: { title: string; body: string }): { markdown: string; title?: string } {
  const blank = !note.title.trim() && !note.body.trim();
  if (!blank || !result.title) return { markdown: result.markdown };
  const [first, ...rest] = result.markdown.split("\n");
  const repeated = /^#{1,6} /.test(first!) && wordsOf(first!) === wordsOf(result.title);
  return { markdown: repeated ? rest.join("\n").replace(/^\n+/, "") : result.markdown, title: result.title };
}

/** Typed words as markdown that shows just them. */
export function plainMarkdown(text: string): string {
  return text.replace(/\s+/g, " ").trim().replace(/[\\`*_[\]<>{}~#|]/g, "\\$&");
}
