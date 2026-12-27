import type { NoteAbout } from "@biblestdy/shared";
import { useScan } from "../paper/scan";

/** From paper to a new note, about `place`; `files`: photos already here.
 * `show`: opens the note a computer writes in while it waits (scan.ts). */
export function useStartPaper(show?: (noteId: string) => void): (place: NoteAbout | null | undefined, files?: File[]) => void {
  const scan = useScan(show);
  return (place, files) => scan({ target: "new", ...(place && { place }), ...(files && { files }) });
}
