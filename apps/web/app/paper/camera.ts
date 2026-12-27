import { holdUpdates } from "~/lib/ota-hold";
import { isImage } from "../notes/image-files";
import { canScan } from "./open-paper";

/** Ends the choosing under way, with none. */
let giveUp: (() => void) | null = null;

/** Nobody waits for photos any more: some browsers never say that the person
 * changed their mind (iOS before 16.4), and app updates wait meanwhile. */
export function stopChoosing(): void {
  giveUp?.();
}

/** The camera, or the files, are open now. */
export function isChoosing(): boolean {
  return giveUp !== null;
}

/**
 * Photos through the browser's own file input: the camera at once on a phone
 * or tablet, the files elsewhere. Must be called in the tap itself. Resolves to none when the person changed
 * their mind, and always in an app build that may not open the camera. App
 * updates are held until then.
 */
export function choosePhotos({ several = true } = {}): Promise<File[]> {
  if (!canScan()) return Promise.resolve([]);
  stopChoosing();
  const release = holdUpdates();
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    if (hasHandCamera()) input.setAttribute("capture", "environment");
    else input.multiple = several;
    input.hidden = true;
    const settle = () => {
      if (giveUp === settle) giveUp = null;
      resolve([...(input.files ?? [])]);
      input.remove();
      release();
    };
    giveUp = settle;
    input.addEventListener("change", settle);
    input.addEventListener("cancel", settle);
    document.body.append(input); // some browsers forget a detached one
    input.click();
  });
}

/** The pictures in a drop or a paste; [] where photos can't be used. */
export function imageFiles(data: Pick<DataTransfer, "files"> | null): File[] {
  if (!data || !canScan()) return [];
  return [...data.files].filter(isImage);
}

/** This device has a camera to hold over a page (a phone or tablet). */
export function hasHandCamera(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
}
