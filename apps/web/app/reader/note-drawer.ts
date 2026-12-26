/**
 * An open note's drawer over the text. It is full height, one step, so one
 * swipe closes it. While "Show in Bible" shows one of its verses there is a
 * second step under that: a bar with the verse, "Back to note" and "Close"
 * over the text, which is the reader's to scroll and tap.
 */
export const NOTE_FULL = 1;

/** Where the reader was before a verse was shown (`from`; null: in another
 * chapter, there is no going back), and where that scrolled the text (`to`). */
export type NoteReturn = { from: number | null; to: number };

const near = (a: number, b: number) => Math.abs(a - b) <= 2;

/** A verse was just shown: the text went `from` → `to`. The first place counts
 * through several verses, unless the reader scrolled between them. `arrived`:
 * in another chapter, where the reader then stays. */
export function returnAfterJump(back: NoteReturn | null, from: number, to: number, arrived: boolean): NoteReturn {
  if (arrived) return { from: null, to };
  return back && near(from, back.to) ? { ...back, to } : { from, to };
}

/** Closing a note goes back to where the reader was only if the text is still
 * where the note put it: the reader didn't scroll meanwhile (a pixel or two of
 * rounding aside). */
export function returnsTo(scrollTop: number, back: NoteReturn): boolean {
  return back.from !== null && near(scrollTop, back.to) && !near(back.from, back.to);
}
