import type { NoteAbout } from "@biblestdy/shared";
import { isNativeShell } from "~/lib/api-base";
import { choosePhotos } from "../paper/camera";
import { openPaper, usePaperStatus } from "../paper/open-paper";

/** Opens the paper sheet for a new note, about `place`. `camera`: with the
 * camera over it. That opens here, in the tap itself: iOS opens none later. */
export function startPaper(place: NoteAbout | null | undefined, { files, camera = false }: { files?: File[]; camera?: boolean } = {}): void {
  openPaper({
    target: "new",
    ...(place && { place }),
    ...(files && { files }),
    ...(!files && camera && { photos: choosePhotos("camera") }),
  });
}

/** Opens the paper sheet for a new note. In the app, someone who has said yes
 * gets the camera at once, with the sheet behind it; everyone else gets the
 * sheet (a browser opens a camera only from a tap in it). */
export function useStartPaper(): (place: NoteAbout | null | undefined, files?: File[]) => void {
  const consented = usePaperStatus()?.consented === true;
  return (place, files) => startPaper(place, { files, camera: consented && isNativeShell() });
}
