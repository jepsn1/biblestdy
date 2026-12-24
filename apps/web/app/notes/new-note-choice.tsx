import type { NoteAbout } from "@biblestdy/shared";

export interface NewNoteChoiceProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** What the note will be about, named above the two doors; null = nothing. */
  about: NoteAbout | null;
  /** "Write a note": the caller creates it with `about` and opens it. "From
   * paper" opens the paper sheet itself. */
  onWrite: () => void;
}

/** From paper, or write? A drawer on phones, a dialog on desktop. Only where
 * paper is offered (usePaperOffered); elsewhere callers go straight to
 * writing. */
export function NewNoteChoice(_props: NewNoteChoiceProps) {
  return null;
}
