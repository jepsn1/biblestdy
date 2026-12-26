import type { Anchor, Annotation, AnnotationMark, Chapter } from "@biblestdy/shared";
import { useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import i18n from "~/lib/i18n";
import { announce } from "~/lib/announce";
import { dropMarginDraft, keepMarginDraft, marginDraft, newId, sendMarginDraft, useMarginDrafts, withMarginDrafts } from "~/lib/margin-drafts";
import { marksRemoved, notifyError, notifyInfo, notifyUndo, removeWithUndo } from "~/lib/notify";
import { api, updateList } from "~/lib/query";
import { isTabPhone } from "~/tabs/bar-state";
import { anchorQuote } from "./copy-attribution";
import { useQuoteBackfill } from "./quote-backfill";

/** All the user's annotations (Notes, search). Writes only touch chapter caches,
 * so it refetches each time it's enabled. `failed`: there is nothing to show
 * for it, and the page says so. */
export function useAllAnnotationsQuery(enabled: boolean) {
  const { data: annotations = NONE_AT_ALL, isFetched, isLoadingError, refetch } = useQuery({
    queryKey: ["annotations", "all"],
    queryFn: () => api<Annotation[]>("/api/annotations"),
    enabled,
    staleTime: 0,
  });
  return { annotations, loaded: isFetched, failed: isLoadingError, retry: refetch };
}
const NONE_AT_ALL: Annotation[] = [];

/** One chapter's annotations — shared with the neighbour prefetch. A failed
 * load stays an error (never "no annotations"): the reader says so. */
export function annotationsQuery(translationId: string, book: string, chapter: number) {
  const params = new URLSearchParams({ translation: translationId, book, chapter: String(chapter) });
  return {
    queryKey: ["annotations", translationId, book, chapter],
    queryFn: () => api<Annotation[]>(`/api/annotations?${params}`),
  };
}

const NONE: Annotation[] = [];

/** Loads + mutates the current chapter's inline annotations for the signed-in
 * user. Failed writes say so inline, with Retry; removal offers Undo (#64).
 * With the loaded `text`, new annotations carry their marked words (`quote`)
 * and older ones without get them backfilled. A failed load is `failed`,
 * `retry` loads again. */
export function useAnnotations(translationId: string, book: string, chapter: number, text?: Chapter) {
  const qc = useQueryClient();
  const query = annotationsQuery(translationId, book, chapter);
  const key = query.queryKey;

  const { data: saved = NONE, isFetched, isError, refetch } = useQuery(query);
  useQuoteBackfill("annotations", saved, text, key);
  // What isn't saved yet stands where it was written
  const unsaved = useMarginDrafts();
  const annotations = useMemo(() => withMarginDrafts(saved, unsaved, { translationId, book, chapter }), [saved, unsaved, translationId, book, chapter]);

  /** Put a (re)created annotation into the cache, replacing any same-id copy. */
  const put = (a: Annotation) => updateList<Annotation>(qc, key, (n) => [...n.filter((x) => x.id !== a.id), a]);

  /** Margin text: on the device first, then to the server (lib/margin-drafts). */
  async function save(row: Annotation, known?: boolean) {
    const kept = keepMarginDraft(row, known);
    const send = async () => {
      try {
        await sendMarginDraft(row.id);
        if (isTabPhone()) notifyInfo(i18n.t("margin.saved"));
        else announce(i18n.t("margin.saved"));
      } catch (e) {
        notifyError(e, {
          message: kept ? i18n.t(isTabPhone() ? "margin.unsavedPhone" : "margin.unsaved") : undefined,
          retry: send,
        });
      }
    };
    await send();
  }

  /** body null = a plain pen mark in `mark` style. */
  async function add(anchor: Anchor, body: string | null, mark?: AnnotationMark, id = newId()): Promise<void> {
    const row = { ...anchor, id, text: body, mark: mark ?? null, quote: (text && anchorQuote(text, anchor)) || "" };
    if (body) return save({ ...row, offsetX: null, offsetY: null, width: null });
    try {
      put(await api<Annotation>("/api/annotations", { method: "POST", body: JSON.stringify(row) }));
    } catch (e) {
      notifyError(e, { retry: () => add(anchor, body, mark, id) });
    }
  }

  /** text null removes the margin text: the mark stays, plain, with Undo. */
  async function edit(id: string, text: string | null) {
    const row = annotations.find((x) => x.id === id);
    if (!row) return;
    const unsaved = marginDraft(id);
    if (text) return save({ ...row, text }, unsaved ? unsaved.known : true);
    dropMarginDraft(id);
    if (unsaved && !unsaved.known) return save({ ...row, text }); // still on its way: as a plain mark
    try {
      put(await api<Annotation>(`/api/annotations/${id}`, { method: "PATCH", body: JSON.stringify({ text }) }));
      notifyUndo(i18n.t("margin.textRemoved"), () => save(row, true));
    } catch (e) {
      notifyError(e, { retry: () => edit(id, text) });
    }
  }

  /** Brings a removed annotation back (Undo). Throws if the server can't. */
  async function restore(id: string) {
    put(await api<Annotation>(`/api/annotations/${id}/restore`, { method: "POST" }));
  }

  /** Removes at once (optimistic), then "Margin note deleted … · Undo". */
  async function remove(id: string) {
    const removed = annotations.find((x) => x.id === id);
    const unsaved = marginDraft(id);
    if (unsaved) dropMarginDraft(id);
    await removeWithUndo({
      hide: () => updateList<Annotation>(qc, key, (n) => n.filter((x) => x.id !== id)),
      unhide: () => {
        if (removed) put(removed);
        if (unsaved) keepMarginDraft(unsaved, unsaved.known);
      },
      // Never saved: there may be nothing there to delete
      remove: () =>
        unsaved && !unsaved.known
          ? api(`/api/annotations/${id}`, { method: "DELETE" }).catch(() => {})
          : api(`/api/annotations/${id}`, { method: "DELETE" }),
      restore: async () => {
        if (!unsaved?.known && unsaved) return save(unsaved);
        await restore(id);
        if (unsaved) await save(unsaved, true);
      },
      message: i18n.t(removed?.text ? "margin.deleted" : "notice.annotationRemoved"),
      retry: () => remove(id),
      // An eraser sweep: one "3 highlights removed · Undo" for all (#257)
      group: "mark",
      item: "annotation",
      many: marksRemoved,
    });
  }

  /** Persist a dragged position (offset from the anchor's center) and/or a
   * resized width. Optimistic: the annotation was just placed there, so update
   * the cache immediately; a failed save says so (the box stays put locally). */
  async function place(
    id: string,
    patch: { offsetX?: number; offsetY?: number; width?: number; mark?: AnnotationMark | null },
  ) {
    const unsaved = marginDraft(id);
    if (unsaved && !unsaved.known) return save({ ...unsaved, ...patch });
    if (unsaved && "mark" in patch) keepMarginDraft({ ...unsaved, mark: patch.mark ?? null }, true);
    updateList<Annotation>(qc, key, (n) =>
      n.map((x) => (x.id === id ? { ...x, ...patch } : x)),
    );
    await api(`/api/annotations/${id}`, { method: "PATCH", body: JSON.stringify(patch) }).catch(
      (e: unknown) => notifyError(e, { retry: () => place(id, patch) }),
    );
  }

  return { annotations, loaded: isFetched, failed: isError, retry: refetch, add, edit, remove, place, restore };
}
