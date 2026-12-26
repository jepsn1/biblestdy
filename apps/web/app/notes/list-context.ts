import type { Anchor, Annotation, AnnotationMark, Chapter, Note, ScriptureRef } from "@biblestdy/shared";
import { createContext, useContext } from "react";
import type { ListView } from "./list-view";
import type { NoteVerse } from "./note-row";
import type { Shelves } from "./use-shelves";

/** A note just deleted, still in its place: "Deleted · Undo". */
export interface Ghost {
  note: Note;
  /** The open note had focus: the Undo takes it. */
  focus: boolean;
  undo: () => void;
  gone: (hadFocus: boolean) => void;
}

/** phone: a screen of its own. wide: a desktop with no note open. pane:
 * beside the open note. */
export type ListLayout = "phone" | "wide" | "pane";

/** What is done to a margin note from the lists. */
export interface MarginActions {
  /** Phones: the margin sheet. */
  open: (id: string) => void;
  /** Written: saved if it changed; emptied, the mark stays. */
  finish: (margin: Annotation, text: string) => void;
  mark: (id: string, mark: AnnotationMark) => void;
  remove: (id: string) => void;
  /** A new one on these words of `chapter`. */
  add: (anchor: Anchor, words: string, chapter: Chapter) => void;
  /** A note that starts with a place as a chip (`label`): from now the one you
   * are working in. `left`: the page was left with its words, so only if none
   * is. False: it couldn't. */
  addNote: (place: ScriptureRef, label: string, words: string, left: boolean) => Promise<boolean>;
  /** Says that it couldn't be saved. */
  failed: (retry?: () => unknown) => void;
  /** "Continue as a note": the note's address once it is there. */
  asNote: (margin: Anchor, text: string) => Promise<string | null>;
  go: (to: string) => void;
}

/** What every page of the Notes list needs, from the route. */
export interface NoteListValue {
  layout: ListLayout;
  shelves: Shelves;
  /** The note open beside the list. */
  currentId: string | undefined;
  noteHref: (id: string) => string;
  viewHref: (view: ListView) => string;
  onVerse: (note: Note, verse: NoteVerse) => void;
  ghost: Ghost | null;
  margins: MarginActions;
  /** The margin notes didn't load: nothing here says "nothing written". */
  partial: boolean;
}

const Context = createContext<NoteListValue | null>(null);
export const NoteListProvider = Context.Provider;

export function useNoteList(): NoteListValue {
  const value = useContext(Context);
  if (!value) throw new Error("useNoteList outside NoteListProvider");
  return value;
}
