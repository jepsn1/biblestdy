import type { Note, NoteAbout, PaperCheck } from "@biblestdy/shared";

/**
 * What the note editor and its paper parts ask of each other. Types only, so
 * neither side pulls the other's chunk in.
 */

/** The paragraph a page from the phone goes after, known again by a number for
 * its words and where it stood. Never its text: it is kept in the browser. */
export interface MarkedPlace {
  hash: string;
  /** Among the blocks with something in them. */
  index: number;
}

/** The open note's editor, as the paper parts use it (reader/paper-bridge). */
export interface PaperBridge {
  /** Puts blocks after the paragraph of the remembered caret, else at the end.
   * The full resulting markdown; null = not inserted. `title`: for a note
   * that is still completely blank, which takes the page's. `quiet`: someone is
   * writing: after the place at `at`, the caret and what is on screen stay. */
  insert(markdown: string, title?: string, how?: { at: MarkedPlace | null; quiet: true }): string | null;
  /** Keeps the paragraph the caret is in (or `at`) in mind as the place for a
   * page to come, however the text changes meanwhile; `told` its new place. */
  mark(told: (place: MarkedPlace | null) => void, at?: MarkedPlace | null): MarkedPlace | null;
  /** Takes the insertion back; false once the text was edited since (after a
   * `quiet` one: once the page itself was). */
  undoInsert(): boolean;
  /** What became of a page put in `quiet`. */
  inserted(): "whole" | "edited" | "gone";
  /** Selects and shows a check's words; false = no longer there. */
  select(check: PaperCheck): boolean;
  /** Replaces a check's words; false = no longer there, nothing changed. */
  replace(check: PaperCheck, markdown: string): boolean;
  /** What the open note says now, saved or not. */
  text(): { title: string; body: string };
  /** Saves now; rejects when it can't. */
  save(): Promise<Note>;
  /** Saves what the note is about (the `book` check's answer). */
  setAbout(about: NoteAbout | null): Promise<Note>;
  /** Opens the About picker ("Another book…"); it saves the choice itself.
   * Resolves to the choice (null = no particular book), undefined = closed
   * without one. */
  pickAbout(): Promise<NoteAbout | null | undefined>;
}

/** The compare view: the photo beside the text (desktop) or above it (phone).
 * The editor gives it room, the paper parts fill it. */
export interface PaperCompare {
  open: boolean;
  /** The note was made from paper and is open for the first time. */
  fresh: boolean;
  /** The photo shown; null = the note's first. */
  pageId: string | null;
  show(pageId?: string): void;
  hide(): void;
}

export interface NotePaperProps {
  note: Note;
  /** null until the editor is ready: nothing in the text can be shown or
   * changed yet. */
  bridge: PaperBridge | null;
  mobile: boolean;
  /** Little room (large text): the photo's row is words only, and few. */
  tight?: boolean;
  compare: PaperCompare;
  /** The person is asked which of two texts to go on with: nothing goes into
   * either until they have said. */
  undecided: boolean;
  /** At the foot of the note, over its text: where what the phone is doing is
   * said. */
  pillAt: HTMLElement | null;
  /** A check's question is on screen: the text it asks about needs room. */
  onAsking(asking: boolean): void;
}

/** `ComparePane` fills its parent, which the editor sizes: a pane beside the
 * text on desktop, about 45% of the height above it on a phone. */
export type ComparePaneProps = Omit<NotePaperProps, "onAsking" | "pillAt" | "tight" | "undecided">;
