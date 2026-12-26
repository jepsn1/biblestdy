import type { Anchor, WordPos } from "@biblestdy/shared";

/**
 * What a click (or tap) on a word does (#212, the panel's click map C3):
 * the reader's own ink owns the word: a mark opens its menu, with an
 * "Open note: X" row per note linked there on top. Words with only a note
 * link are plain text: the icon after the verse number opens the note.
 * The eraser takes the reader's ink, never a link. Pure; word-click.test.ts.
 */

/** A note linked at the word: one entry per note, most specific link first. */
export type NoteAtWord = { noteId: string; title: string };

/** A note mark as the rule sees it (note-marks.ts' NoteMark). */
type NoteLink = Anchor & { noteId: string; title: string };

const at = (v: number, w: number) => v * 100000 + w;
const covers = (a: Anchor, pos: WordPos) =>
  at(a.startVerse, a.startWord) <= at(pos.verse, pos.word) && at(pos.verse, pos.word) <= at(a.endVerse, a.endWord);
const size = (a: Anchor) => at(a.endVerse, a.endWord) - at(a.startVerse, a.startWord);

/** The notes linked at `pos` (word-precise or whole-verse links), smallest
 * link first, one per note. */
export function notesAtWord(marks: NoteLink[], pos: WordPos): NoteAtWord[] {
  const seen = new Set<string>();
  return marks
    .filter((m) => covers(m, pos))
    .sort((a, b) => size(a) - size(b))
    .flatMap((m) => {
      if (seen.has(m.noteId)) return [];
      seen.add(m.noteId);
      return [{ noteId: m.noteId, title: m.title }];
    });
}

/** Everything at one word: the most specific annotation and highlight, and
 * every note linked there. */
export type WordLayers<H, A extends { text?: string | null }> = {
  annotation: A | null;
  highlight: H | null;
  notes: NoteAtWord[];
};

export type WordClick<H, A> =
  /** A pen mark (no text): its menu, note rows on top. */
  | { kind: "markMenu"; annotation: A; notes: NoteAtWord[] }
  /** A highlight: its menu, note rows on top. */
  | { kind: "highlightMenu"; highlight: H; notes: NoteAtWord[] }
  /** A margin note with text: always its own sheet (on desktop its editor),
   * whatever else is on the word: its notes and highlight are rows there. */
  | { kind: "margin"; annotation: A; highlight: H | null; notes: NoteAtWord[] }
  /** Nothing here: plain text (desktop: close; phone: tap-select). */
  | { kind: "none" };

/** No tool. */
export function wordClick<H, A extends { text?: string | null }>({ annotation, highlight, notes }: WordLayers<H, A>): WordClick<H, A> {
  if (annotation && !annotation.text) return { kind: "markMenu", annotation, notes };
  if (annotation) return { kind: "margin", annotation, highlight, notes };
  if (highlight) return { kind: "highlightMenu", highlight, notes };
  return { kind: "none" };
}

export type EraseClick<H, A> =
  | { kind: "annotation"; annotation: A }
  | { kind: "highlight"; highlight: H }
  | { kind: "none" };

/** The eraser on one word: the reader's ink, never a link. */
export function eraseClick<H, A extends { text?: string | null }>({ annotation, highlight }: WordLayers<H, A>): EraseClick<H, A> {
  if (annotation) return { kind: "annotation", annotation };
  if (highlight) return { kind: "highlight", highlight };
  return { kind: "none" };
}

/** The notes linked to words of `stroke` (one per note, in order). */
export function notesInStroke(marks: NoteLink[], stroke: Anchor): NoteAtWord[] {
  const seen = new Set<string>();
  return marks
    .filter(
      (m) =>
        at(m.startVerse, m.startWord) <= at(stroke.endVerse, stroke.endWord) &&
        at(stroke.startVerse, stroke.startWord) <= at(m.endVerse, m.endWord),
    )
    .sort((a, b) => size(a) - size(b))
    .flatMap((m) => (seen.has(m.noteId) ? [] : (seen.add(m.noteId), [{ noteId: m.noteId, title: m.title }])));
}

/** A mark's words as a bare anchor (what the API takes for a new link). */
export function anchorOf(a: Anchor): Anchor {
  const { translationId, book, chapter, startVerse, startWord, endVerse, endWord } = a;
  return { translationId, book, chapter, startVerse, startWord, endVerse, endWord };
}
