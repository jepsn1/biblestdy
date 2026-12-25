/**
 * Pictures dropped or pasted on the Notes page. Pure over the browser's lists,
 * so Vitest covers it; use-image-drop.ts listens.
 */

/** iPhone photos dragged from a folder often come without a type. */
const HEIC = /\.hei[cf]$/i;

export function isImage(file: Pick<File, "type" | "name">): boolean {
  return file.type.startsWith("image/") || (file.type === "" && HEIC.test(file.name));
}

/** What is being dragged is files (not words or a link from the page). */
export function carriesFiles(data: Pick<DataTransfer, "types"> | null): boolean {
  return !!data && [...data.types].includes("Files");
}

/** The pictures in a paste, or none when it has text too: copied words from a
 * document often carry a picture of themselves, and the words are meant. */
export function pastedImages(data: { types: readonly string[]; files: Iterable<File> } | null): File[] {
  if (!data || data.types.includes("text/plain")) return [];
  return [...data.files].filter(isImage);
}
