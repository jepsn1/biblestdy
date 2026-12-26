import type { Anchor, NewNote, Note, NoteAbout, NoteConflict } from "@biblestdy/shared";
import { useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { pruneDrafts } from "~/lib/note-drafts";
import i18n from "~/lib/i18n";
import { notifyError, removeWithUndo } from "~/lib/notify";
import { ApiError, api, updateList } from "~/lib/query";
import { noteTouchesChapter } from "./note-marks";
import { NoteChanged } from "./note-sync";

/** What a save may change; a field left out stays as it is. */
export type NoteEdit = {
  title?: string;
  body?: string;
  /** null = not chosen. */
  about?: NoteAbout | null;
  /** With title or body: the version they were written on (its updatedAt).
   * Rejects with NoteChanged if the note was saved elsewhere since. */
  baseUpdatedAt?: string;
};

export type EditOptions = {
  /** The page is being hidden (screen off, app switch, #261): the request
   * must outlive it. */
  keepalive?: boolean;
};

/** keepalive caps the body at 64 KB (fetch spec): a longer note goes as a
 * plain request — its words are on the device (note-drafts) meanwhile. */
export const KEEPALIVE_MAX = 60_000;

/** The PATCH request for a note save. */
export function patchInit(patch: NoteEdit, opts?: EditOptions): RequestInit {
  const body = JSON.stringify(patch);
  return { method: "PATCH", body, ...(opts?.keepalive && body.length < KEEPALIVE_MAX && { keepalive: true }) };
}

/** Sends a save. `heard` gets the note as the server has it, saved or not. */
export async function sendEdit(id: string, patch: NoteEdit, opts: EditOptions | undefined, heard: (note: Note) => void): Promise<Note> {
  try {
    const updated = await api<Note>(`/api/notes/${id}`, patchInit(patch, opts));
    heard(updated);
    return updated;
  } catch (e) {
    const now = e instanceof ApiError && e.status === 409 ? (e.body as Partial<NoteConflict> | null) : null;
    if (now?.reason !== "changed" || !now.note) throw e;
    heard(now.note);
    throw new NoteChanged(now.note);
  }
}

/** Notes begun here and not yet written in (#261), with the text they began
 * with (none, or the verse): one closed while still untouched was abandoned — a
 * "New note" tapped instead of "Add to note…" — and is discarded, never left
 * behind as an empty note. */
export const freshNotes = new Map<string, string>();

export const isUntouched = (n: { id: string; title: string; body: string }) => !n.title.trim() && n.body.trim() === freshNotes.get(n.id);
const VERSE_ONLY = /^(\[[^\]]*\]\(bible:[^)\s]*\))?$/;
/** Just made: untouched while it says no more than this. */
function begun({ id, title, body }: Note) {
  if (!title && VERSE_ONLY.test(body)) freshNotes.set(id, body);
}

export const ALL_NOTES = ["notes", "all"];
const ALL_KEY = ALL_NOTES;

/** The server's copy over the cached one. Only some responses carry the
 * topics and the paper summary: left out, what is known stays. */
export function mergeNote(known: Note | undefined, next: Note): Note {
  if (!known) return next;
  const tags = next.tags ?? known.tags;
  const paper = next.paper ?? known.paper;
  return { ...next, ...(tags && { tags }), ...(paper && { paper }) };
}

/** A list with the note in its place, or added at `end` if it isn't there. */
export function putNote(list: Note[], note: Note, end: "first" | "last"): Note[] {
  if (list.some((x) => x.id === note.id)) return list.map((x) => (x.id === note.id ? mergeNote(x, note) : x));
  return end === "first" ? [note, ...list] : [...list, note];
}

/** Writes a note through to the all-notes list: the Notes page and the
 * reader's panel show it at once. */
function putInAll(qc: QueryClient, note: Note) {
  updateList<Note>(qc, ALL_KEY, (n) => putNote(n, note, "first"));
}

/** A note as the server has it, heard outside a screen of its own. */
export function heardNote(qc: QueryClient, note: Note) {
  qc.setQueriesData<Note[]>({ queryKey: ["notes"] }, (list) => list?.map((n) => (n.id === note.id ? mergeNote(n, note) : n)));
  void qc.invalidateQueries({ queryKey: ["notes"] });
}

/** Silently removes an abandoned note (no Undo: nothing to lose). Soft delete,
 * never listed under Recently deleted: what it holds (the verse it began with)
 * is taken out first. */
export async function discardNote(qc: QueryClient, id: string, body = "") {
  if (!freshNotes.delete(id)) return;
  qc.setQueriesData<Note[]>({ queryKey: ["notes"] }, (list) => list?.filter((n) => n.id !== id));
  try {
    if (body.trim()) await api(`/api/notes/${id}`, patchInit({ body: "" }));
    await api(`/api/notes/${id}`, { method: "DELETE" });
  } catch (e) {
    console.error("[discard]", e); // an empty note stays: harmless
  }
  void qc.invalidateQueries({ queryKey: ["notes"] });
}

/** Mutations must not fail silently (#64) — inline notice, return null, let callers
 * no-op. */
function failed(e: unknown): null {
  notifyError(e);
  return null;
}

/** ALL the user's notes — the attach-an-existing-note picker. */
export function useAllNotes(enabled: boolean) {
  return useAllNotesQuery(enabled).notes;
}

/** All notes + whether they have loaded (first-use hint, #63) or failed
 * (the Notes page says so rather than showing an empty library). */
export function useAllNotesQuery(enabled: boolean) {
  const { data: notes = [], isFetched, isFetching, isError, isSuccess, refetch } = useQuery({
    queryKey: ALL_KEY,
    queryFn: () => api<Note[]>("/api/notes"),
    enabled,
  });
  // Every note there is: drafts of any other are orphans (deleted elsewhere)
  useEffect(() => {
    if (isSuccess) pruneDrafts(new Set(notes.map((n) => n.id)));
  }, [isSuccess, notes]);
  return { notes, loaded: isFetched, fetching: isFetching, failed: isError, retry: refetch };
}

/** One chapter's notes — shared with the neighbour prefetch. A failed load
 * stays an error (never "no notes"): the reader says so. */
export function notesQuery(translationId: string, book: string, chapter: number) {
  const params = new URLSearchParams({ translation: translationId, book, chapter: String(chapter) });
  return {
    queryKey: ["notes", translationId, book, chapter],
    queryFn: () => api<Note[]>(`/api/notes?${params}`),
  };
}

/** Loads + mutates the current chapter's notes (markdown documents) for the
 * signed-in user. A failed load is `failed`, `retry` loads again. */
export function useNotes(translationId: string, book: string, chapter: number) {
  const qc = useQueryClient();
  const query = notesQuery(translationId, book, chapter);
  const key = query.queryKey;

  // Listed here in every translation: an anchor here or an inline ref (#159)
  const inChapter = (n: Note) => noteTouchesChapter(n, book, chapter);

  const { data: notes = [], isError, refetch } = useQuery(query);

  /** A note reaches into every chapter it anchors in — after any mutation,
   * refetch all note queries (the setQueryData above keeps this chapter
   * instant; other chapters and the all-notes picker catch up here). */
  function invalidateAll() {
    void qc.invalidateQueries({ queryKey: ["notes"] });
    // The connections panel is a view over the same graph
    void qc.invalidateQueries({ queryKey: ["trash"] }); // Recently deleted (#261)
  }

  /** Creates an empty document on the anchor, or one that is only about the
   * place read; returns it so the caller can open the editor. */
  async function add(content: NewNote): Promise<Note | null> {
    const created = await api<Note>("/api/notes", {
      method: "POST",
      body: JSON.stringify(content),
    }).catch(failed);
    if (created) {
      begun(created);
      if (inChapter(created)) updateList<Note>(qc, key, (n) => putNote(n, created, "last"));
      putInAll(qc, { ...created, tags: created.tags ?? [] });
      invalidateAll();
    }
    return created;
  }

  /** Saves title, body or About. Resolves to the server's copy — the note panel's
   * save state comes from this — and REJECTS on failure, so the panel can
   * show "Not saved · Retry" (#64). */
  async function edit(id: string, patch: NoteEdit, opts?: EditOptions): Promise<Note> {
    return sendEdit(id, patch, opts, (note) => {
      updateList<Note>(qc, key, (n) => n.map((x) => (x.id === note.id ? mergeNote(x, note) : x)));
      putInAll(qc, note);
      invalidateAll();
    });
  }

  /** Brings a deleted note back with its anchors and tags (Undo). Throws if
   * the server can't. */
  async function restore(id: string): Promise<Note> {
    const note = await api<Note>(`/api/notes/${id}/restore`, { method: "POST" });
    if (inChapter(note)) {
      updateList<Note>(qc, key, (n) => [...n.filter((x) => x.id !== id), note]);
    }
    invalidateAll();
    return note;
  }

  /** Deletes at once (optimistic), then "Note deleted · Undo" (#64: the API
   * soft-deletes). A failed delete puts the note back and says so. */
  async function remove(id: string) {
    const removed = qc.getQueryData<Note[]>(key)?.find((x) => x.id === id);
    const listed = qc.getQueryData<Note[]>(ALL_KEY)?.find((x) => x.id === id);
    const deleted = await removeWithUndo({
      hide: () => {
        for (const k of [key, ALL_KEY]) updateList<Note>(qc, k, (n) => n.filter((x) => x.id !== id));
      },
      unhide: () => {
        if (removed) updateList<Note>(qc, key, (n) => putNote(n, removed, "last"));
        if (listed) putInAll(qc, listed);
      },
      remove: () => api(`/api/notes/${id}`, { method: "DELETE" }),
      restore: () => restore(id),
      message: i18n.t("notice.noteDeleted"),
      retry: () => remove(id),
    });
    if (deleted) invalidateAll();
  }

  /** Anchors an existing note (possibly from another chapter) to a span here. */
  async function attach(noteId: string, anchor: Anchor): Promise<Note | null> {
    const updated = await api<Note>(`/api/notes/${noteId}/anchors`, {
      method: "POST",
      body: JSON.stringify(anchor),
    }).catch(failed);
    if (updated) {
      updateList<Note>(qc, key, (n) => putNote(n, updated, "last"));
      putInAll(qc, updated);
      invalidateAll();
    }
    return updated;
  }

  /** Removes one anchor; the note leaves this chapter's list when nothing
   * else ties it here (an anchor in any translation, or an inline ref). The
   * API refuses to remove a note's last anchor. Resolves to the updated
   * note, null when it failed. */
  async function detach(noteId: string, anchorId: string): Promise<Note | null> {
    const updated = await api<Note>(`/api/notes/${noteId}/anchors/${anchorId}`, {
      method: "DELETE",
    }).catch(failed);
    if (updated) {
      updateList<Note>(qc, key, (n) =>
        n
          .map((x) => (x.id === updated.id ? mergeNote(x, updated) : x))
          .filter((x) => x.id !== updated.id || inChapter(updated)),
      );
      putInAll(qc, updated);
      invalidateAll();
    }
    return updated;
  }

  return { notes, failed: isError, retry: refetch, add, edit, remove, restore, attach, detach };
}

/**
 * Note mutations outside one chapter — the Notes page and its editor. Write
 * through to the all-notes list (instant), then refetch every note view
 * (chapters, connections) since a note reaches into each chapter it cites.
 */
export function useNoteActions() {
  const qc = useQueryClient();
  const put = (note: Note) => putInAll(qc, note);
  function invalidateAll() {
    void qc.invalidateQueries({ queryKey: ["notes"] });
    void qc.invalidateQueries({ queryKey: ["trash"] }); // Recently deleted (#261)
  }

  /** A note with no passage yet (or on an anchor, or about a place); null
   * after a notice. */
  async function create(content: NewNote = {}): Promise<Note | null> {
    const created = await api<Note>("/api/notes", {
      method: "POST",
      body: JSON.stringify(content),
    }).catch(failed);
    if (created) {
      begun(created);
      put({ ...created, tags: [] });
      invalidateAll();
    }
    return created;
  }

  /** Saves title, body or About; rejects on failure (the editor's save state). */
  async function edit(id: string, patch: NoteEdit, opts?: EditOptions): Promise<Note> {
    return sendEdit(id, patch, opts, (note) => {
      put(note);
      invalidateAll();
    });
  }

  async function restore(id: string): Promise<Note> {
    const note = await api<Note>(`/api/notes/${id}/restore`, { method: "POST" });
    invalidateAll();
    return note;
  }

  /** Deletes at once, then "Note deleted · Undo" (soft delete, #64) — in
   * the list row's place when `inPlace` takes the undo (#257). */
  async function remove(id: string, inPlace?: (undo: () => Promise<unknown>) => void) {
    const removed = qc.getQueryData<Note[]>(ALL_KEY)?.find((x) => x.id === id);
    const deleted = await removeWithUndo({
      hide: () => updateList<Note>(qc, ALL_KEY, (n) => n.filter((x) => x.id !== id)),
      unhide: () => removed && updateList<Note>(qc, ALL_KEY, (n) => [removed, ...n]),
      remove: () => api(`/api/notes/${id}`, { method: "DELETE" }),
      restore: () => restore(id),
      message: i18n.t("notice.noteDeleted"),
      retry: () => remove(id, inPlace),
      inPlace,
    });
    if (deleted) invalidateAll();
  }

  /** References the note to one more passage. */
  async function attach(noteId: string, anchor: Anchor): Promise<Note | null> {
    const updated = await api<Note>(`/api/notes/${noteId}/anchors`, {
      method: "POST",
      body: JSON.stringify(anchor),
    }).catch(failed);
    if (updated) {
      put(updated);
      invalidateAll();
    }
    return updated;
  }

  /** Drops one reference — the last one too (the note stays, unlinked).
   * Resolves to the updated note, null when it failed (its notice said so). */
  async function detach(noteId: string, anchorId: string): Promise<Note | null> {
    const updated = await api<Note>(`/api/notes/${noteId}/anchors/${anchorId}`, {
      method: "DELETE",
    }).catch(failed);
    if (updated) {
      put(updated);
      invalidateAll();
    }
    return updated;
  }

  return { create, edit, remove, restore, attach, detach };
}
