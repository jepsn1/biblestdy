import type { Note, NoteAbout, PaperCheck } from "@biblestdy/shared";

/**
 * What the note editor and its paper parts ask of each other. Types only, so
 * neither side pulls the other's chunk in.
 */

/** The open note's editor, as the paper parts use it (reader/paper-bridge). */
export interface PaperBridge {
  /** Puts blocks after the paragraph of the remembered caret, else at the end.
   * The full resulting markdown; null = not inserted. `title`: for a note
   * that is still completely blank, which takes the page's. */
  insert(markdown: string, title?: string): string | null;
  /** Takes the insertion back; false once the text was edited since. */
  undoInsert(): boolean;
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
  /** A check's question is on screen: the text it asks about needs room. */
  onAsking(asking: boolean): void;
}

/** `ComparePane` fills its parent, which the editor sizes: a pane beside the
 * text on desktop, about 45% of the height above it on a phone. */
export type ComparePaneProps = Omit<NotePaperProps, "onAsking" | "tight" | "undecided">;
