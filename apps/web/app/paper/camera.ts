import { canPhotograph } from "./open-paper";

/**
 * Photos from the camera or the device, through the browser's own file input.
 * Must be called in the tap itself. Resolves to none when the person changed
 * their mind, and always in an app build that may not open the camera.
 */
export function choosePhotos(from: "camera" | "library", { several = true } = {}): Promise<File[]> {
  if (!canPhotograph()) return Promise.resolve([]);
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    if (from === "camera") input.setAttribute("capture", "environment");
    else input.multiple = several;
    input.hidden = true;
    const settle = () => {
      resolve([...(input.files ?? [])]);
      input.remove();
    };
    input.addEventListener("change", settle);
    input.addEventListener("cancel", settle);
    document.body.append(input); // some browsers forget a detached one
    input.click();
  });
}

/** The pictures in a drop or a paste; [] where photos can't be used. */
export function imageFiles(data: Pick<DataTransfer, "files"> | null): File[] {
  if (!data || !canPhotograph()) return [];
  return [...data.files].filter((f) => f.type.startsWith("image/"));
}

/** This device has a camera to hold over a page (a phone or tablet). */
export function hasHandCamera(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
}
