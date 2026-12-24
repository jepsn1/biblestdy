import type { Note } from "@biblestdy/shared";
import { useCallback, useMemo, useState } from "react";
import type { PaperCompare } from "./contracts";

/** The compare view's state for one open note; the editor owns the call and
 * renders `ComparePane` while `open`. Never open for a note without photos. */
export function usePaperCompare(note: Pick<Note, "id" | "paper">, _mobile: boolean): PaperCompare {
  const [shown, setShown] = useState<{ noteId: string; pageId: string | null } | null>(null);
  const show = useCallback((pageId?: string) => setShown({ noteId: note.id, pageId: pageId ?? null }), [note.id]);
  const hide = useCallback(() => setShown(null), []);
  const open = shown?.noteId === note.id && !!note.paper?.photos.length;
  const pageId = open ? shown.pageId : null;
  return useMemo(() => ({ open, pageId, show, hide }), [open, pageId, show, hide]);
}
