import type { NoteAbout } from "@biblestdy/shared";

export interface PaperSlabProps {
  /** What the new note will be about. */
  place?: NoteAbout;
  /** slab: the big one on Notes. empty: Notes with no notes yet, about 40% of
   * the viewport. button: 56px, on a book's page and in the reader's empty
   * panel. */
  variant: "slab" | "empty" | "button";
  className?: string;
}

/** "Photograph a page": opens the paper sheet. A skeleton of the same size
 * while it isn't known whether paper is offered; nothing where it isn't. */
export function PaperSlab(_props: PaperSlabProps) {
  return null;
}
