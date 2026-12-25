import type { NoteAbout } from "@biblestdy/shared";
import { isNativeShell } from "~/lib/api-base";
import { openPaper, usePaperStatus } from "../paper/open-paper";

/** Opens the paper sheet for a new note, about `place`. In the app, someone
 * who has said yes gets the camera at once, with the sheet behind it; everyone
 * else gets the sheet (a browser opens a camera only from a tap in it). */
export function useStartPaper(): (place: NoteAbout | null | undefined, files?: File[]) => void {
  const consented = usePaperStatus()?.consented === true;
  return (place, files) =>
    openPaper({
      target: "new",
      ...(place && { place }),
      ...(files && { files }),
      ...(!files && consented && isNativeShell() && { camera: true }),
    });
}
