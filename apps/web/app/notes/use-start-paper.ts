import type { NoteAbout } from "@biblestdy/shared";
import { useScan } from "../paper/scan";

/** From paper to a new note, about `place`; `files`: photos already here. */
export function useStartPaper(): (place: NoteAbout | null | undefined, files?: File[]) => void {
  const scan = useScan();
  return (place, files) => scan({ target: "new", ...(place && { place }), ...(files && { files }) });
}
