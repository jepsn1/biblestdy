import type { NoteAbout } from "@biblestdy/shared";
import { usePhotograph } from "../paper/photograph";

/** From paper to a new note, about `place`; `files`: photos already here. */
export function useStartPaper(): (place: NoteAbout | null | undefined, files?: File[]) => void {
  const photograph = usePhotograph();
  return (place, files) => photograph({ target: "new", ...(place && { place }), ...(files && { files }) });
}
