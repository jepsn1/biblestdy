import { draftUser } from "~/lib/note-drafts";

/**
 * Where the writer stopped in a note: the caret's last place, kept on this
 * device per person and note. A verse marked in the text goes in there, also
 * when the note isn't on screen (add-verse.ts). By the words around it, not by
 * a position in the editor: the note is another one in memory by then.
 */
export type NotePlace = {
  /** The block it is in, empty lines not counted. */
  block: number;
  /** On an empty line of its own, before that block. */
  line?: true;
  /** How far into the block, and the words it stands after. */
  at: number;
  after: string;
};

const PREFIX = "notePlace:";
/** Notes remembered; the oldest goes. */
const MAX = 30;

type Kept = [id: string, place: NotePlace][];
const key = () => {
  const user = draftUser();
  return user && PREFIX + user;
};

function all(): Kept {
  const k = key();
  try {
    const kept: unknown = k && JSON.parse(localStorage.getItem(k) ?? "[]");
    return Array.isArray(kept) ? (kept as Kept) : [];
  } catch {
    return [];
  }
}

export function readPlace(id: string): NotePlace | null {
  return all().find(([kept]) => kept === id)?.[1] ?? null;
}

/** null: forget it (the end of the note then). */
export function keepPlace(id: string, place: NotePlace | null): void {
  const k = key();
  if (!k) return;
  const rest = all().filter(([kept]) => kept !== id);
  try {
    localStorage.setItem(k, JSON.stringify(place ? [...rest, [id, place]].slice(-MAX) : rest));
  } catch {
    // Blocked or full: then it is the end of the note
  }
}
