import type { Note, NotePaperSummary, PaperDetails } from "@biblestdy/shared";
import type { QueryClient } from "@tanstack/react-query";

export const detailsKey = (noteId: string) => ["paper", "note", noteId];

/** Every cached copy of the note says the same about its paper at once. */
function patchNote(qc: QueryClient, noteId: string, change: (paper: NotePaperSummary) => NotePaperSummary) {
  qc.setQueriesData<Note[]>({ queryKey: ["notes"] }, (list) =>
    Array.isArray(list) ? list.map((n) => (n.id === noteId && n.paper ? { ...n, paper: change(n.paper) } : n)) : list,
  );
}

/** A check was answered. */
export function checkDone(qc: QueryClient, noteId: string, checkId: string) {
  const known = qc.getQueryData<PaperDetails>(detailsKey(noteId));
  if (!known?.checks.some((c) => c.id === checkId && !c.done)) return;
  const checks = known.checks.map((c) => (c.id === checkId ? { ...c, done: true } : c));
  qc.setQueryData<PaperDetails>(detailsKey(noteId), { ...known, checks });
  patchNote(qc, noteId, (p) => ({ ...p, openChecks: checks.filter((c) => !c.done).length }));
}

export function photoRemoved(qc: QueryClient, noteId: string, photoId: string) {
  const without = <T extends { id: string }>(photos: T[]) => photos.filter((p) => p.id !== photoId);
  qc.setQueryData<PaperDetails>(detailsKey(noteId), (d) => d && { ...d, photos: without(d.photos) });
  patchNote(qc, noteId, (p) => ({ ...p, photos: without(p.photos) }));
}
