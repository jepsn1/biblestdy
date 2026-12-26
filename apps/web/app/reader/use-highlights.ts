import type { Anchor, Chapter, Highlight, HighlightColor } from "@biblestdy/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import i18n from "~/lib/i18n";
import { marksRemoved, notifyError, removeWithUndo } from "~/lib/notify";
import { api, updateList } from "~/lib/query";
import { anchorQuote } from "./copy-attribution";
import { useQuoteBackfill } from "./quote-backfill";

/** All the user's highlights (Notes, search). Writes only touch chapter caches,
 * so it refetches each time it's enabled. `failed`: there is nothing to show
 * for it, and the page says so. */
export function useAllHighlightsQuery(enabled: boolean) {
  const { data: highlights = NONE_AT_ALL, isFetched, isLoadingError, refetch } = useQuery({
    queryKey: ["highlights", "all"],
    queryFn: () => api<Highlight[]>("/api/highlights"),
    enabled,
    staleTime: 0,
  });
  return { highlights, loaded: isFetched, failed: isLoadingError, retry: refetch };
}
const NONE_AT_ALL: Highlight[] = [];

/** One chapter's highlights — shared with the neighbour prefetch. A failed
 * load stays an error (never "no highlights"): the reader says so. */
export function highlightsQuery(translationId: string, book: string, chapter: number) {
  const params = new URLSearchParams({ translation: translationId, book, chapter: String(chapter) });
  return {
    queryKey: ["highlights", translationId, book, chapter],
    queryFn: () => api<Highlight[]>(`/api/highlights?${params}`),
  };
}

/** Loads + mutates the current chapter's highlights for the signed-in user.
 * With the loaded `text`, new highlights carry their marked words (`quote`)
 * and older ones without get them backfilled.
 * Failed writes say so inline, with Retry; removal offers Undo (#64 — the
 * API soft-deletes, `restore` brings the row back). A failed load is
 * `failed` (MarksLoadError says so), `retry` loads again. */
export function useHighlights(translationId: string, book: string, chapter: number, text?: Chapter) {
  const qc = useQueryClient();
  const query = highlightsQuery(translationId, book, chapter);
  const key = query.queryKey;

  const { data: highlights = [], isFetched, isError, refetch } = useQuery(query);
  useQuoteBackfill("highlights", highlights, text, key);

  /** Put a (re)created highlight into the cache, replacing any same-id copy. */
  function put(h: Highlight) {
    updateList<Highlight>(qc, key, (list) => [...list.filter((x) => x.id !== h.id), h]);
  }

  async function add(anchor: Anchor, color: HighlightColor) {
    try {
      const h = await api<Highlight>("/api/highlights", {
        method: "POST",
        body: JSON.stringify({ ...anchor, color, quote: (text && anchorQuote(text, anchor)) || undefined }),
      });
      put(h);
      return h;
    } catch (e) {
      notifyError(e, { retry: () => add(anchor, color) });
    }
  }

  /** Brings a removed highlight back (Undo). Throws if the server can't. */
  async function restore(id: string) {
    put(await api<Highlight>(`/api/highlights/${id}/restore`, { method: "POST" }));
  }

  /** Removes at once (optimistic), then "Highlight removed · Undo". A failed
   * delete puts it back and says so. */
  async function remove(id: string) {
    const removed = qc.getQueryData<Highlight[]>(key)?.find((x) => x.id === id);
    await removeWithUndo({
      hide: () => updateList<Highlight>(qc, key, (h) => h.filter((x) => x.id !== id)),
      unhide: () => removed && put(removed),
      remove: () => api(`/api/highlights/${id}`, { method: "DELETE" }),
      restore: () => restore(id),
      message: i18n.t("notice.highlightRemoved"),
      retry: () => remove(id),
      // An eraser sweep: one "3 highlights removed · Undo" for all (#257)
      group: "mark",
      item: "highlight",
      many: marksRemoved,
    });
  }

  /** New colour, same span. Optimistic; a failed save restores the old one. */
  async function recolor(id: string, color: HighlightColor) {
    const before = qc.getQueryData<Highlight[]>(key);
    updateList<Highlight>(qc, key, (h) => h.map((x) => (x.id === id ? { ...x, color } : x)));
    try {
      await api<Highlight>(`/api/highlights/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ color }),
      });
    } catch (e) {
      qc.setQueryData(key, before);
      notifyError(e, { retry: () => recolor(id, color) });
    }
  }

  return { highlights, loaded: isFetched, failed: isError, retry: refetch, add, remove, restore, recolor };
}
