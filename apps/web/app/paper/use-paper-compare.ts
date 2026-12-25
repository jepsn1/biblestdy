import type { Note } from "@biblestdy/shared";
import { useCallback, useEffect, useMemo, useState } from "react";
import { isFreshNote, noteOpened } from "./arrivals";
import type { PaperCompare } from "./contracts";

/** The compare view's state for one open note; the editor owns the call and
 * renders `ComparePane` while `open`. Never open for a note without photos;
 * on desktop open from the start the first time a note from paper opens. */
export function usePaperCompare(note: Pick<Note, "id" | "paper">, mobile: boolean): PaperCompare {
  const { id } = note;
  const [first, setFirst] = useState(() => ({ id, fresh: isFreshNote(id) }));
  if (first.id !== id) setFirst({ id, fresh: isFreshNote(id) });
  useEffect(() => noteOpened(id), [id]);
  const fresh = first.id === id && first.fresh;

  // What the reader chose; until then, the first opening decides
  const [chosen, setChosen] = useState<{ noteId: string; open: boolean; pageId: string | null } | null>(null);
  const show = useCallback((pageId?: string) => setChosen({ noteId: id, open: true, pageId: pageId ?? null }), [id]);
  const hide = useCallback(() => setChosen({ noteId: id, open: false, pageId: null }), [id]);
  const mine = chosen?.noteId === id ? chosen : null;
  const open = !!note.paper?.photos.length && (mine ? mine.open : fresh && !mobile);
  const pageId = open && mine ? mine.pageId : null;
  return useMemo(() => ({ open, fresh, pageId, show, hide }), [open, fresh, pageId, show, hide]);
}
