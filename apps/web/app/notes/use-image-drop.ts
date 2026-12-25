import { useEffect, useRef, useState } from "react";
import { usePaperRequest } from "../paper/open-paper";
import { carriesFiles, isImage, pastedImages } from "./image-files";

/**
 * Pictures dropped or pasted anywhere on the page. A dropped file never
 * navigates the browser away from the notes, whether it can be used or not.
 * Listens before everything else (capture): the note's editor would take the
 * drop for its own. While the paper sheet is open it takes them itself.
 * `null` = pages can't be read here: drops are only kept from navigating.
 * Returns whether files are over the page now.
 */
export function useImageDrop(take: { images: (files: File[]) => void; other: () => void } | null): boolean {
  const [over, setOver] = useState(false);
  const sheetOpen = usePaperRequest() !== null;
  const active = take !== null && !sheetOpen;
  const latest = useRef({ take, sheetOpen, active });
  latest.current = { take, sheetOpen, active };

  useEffect(() => {
    const onOver = (e: DragEvent) => {
      if (!carriesFiles(e.dataTransfer)) return;
      e.preventDefault();
      if (latest.current.sheetOpen) return;
      if (e.dataTransfer) e.dataTransfer.dropEffect = latest.current.active ? "copy" : "none";
      setOver(latest.current.active);
    };
    // Out of the window (moving between elements names the next one)
    const onLeave = (e: DragEvent) => {
      if (!e.relatedTarget) setOver(false);
    };
    const onDrop = (e: DragEvent) => {
      setOver(false);
      if (!carriesFiles(e.dataTransfer)) return;
      e.preventDefault();
      const { take, active } = latest.current;
      if (!take || !active) return;
      e.stopPropagation();
      const files = [...(e.dataTransfer?.files ?? [])];
      const images = files.filter(isImage);
      if (images.length) take.images(images);
      else if (files.length) take.other();
    };
    const onPaste = (e: ClipboardEvent) => {
      const { take, active } = latest.current;
      if (!take || !active) return;
      const images = pastedImages(e.clipboardData);
      if (!images.length) return;
      e.preventDefault();
      e.stopPropagation();
      take.images(images);
    };
    window.addEventListener("dragover", onOver, true);
    window.addEventListener("dragleave", onLeave, true);
    window.addEventListener("drop", onDrop, true);
    window.addEventListener("paste", onPaste, true);
    return () => {
      window.removeEventListener("dragover", onOver, true);
      window.removeEventListener("dragleave", onLeave, true);
      window.removeEventListener("drop", onDrop, true);
      window.removeEventListener("paste", onPaste, true);
    };
  }, []);

  return over && active;
}
