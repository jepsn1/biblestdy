import type { Note } from "@biblestdy/shared";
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
