import type { Note } from "@biblestdy/shared";
import { plainText } from "~/lib/plain-text";

/* Their own module: the reader (first load) needs these and nothing else of the notes list. */

/** A note's name: its title, else its first line, else `untitled`. */
export function noteTitle(note: Pick<Note, "title" | "body">, untitled: string): string {
  const title = note.title.trim();
  if (title) return title;
  const first = note.body.split("\n").map(plainText).find((l) => l !== "");
  if (!first) return untitled;
  return first.length > 60 ? `${first.slice(0, 60).trimEnd()}…` : first;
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

const wordsOf = (s: string): string[] => s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
