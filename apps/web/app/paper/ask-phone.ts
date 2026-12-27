import type { NewScanRequest, PaperReading, ScanRequest } from "@biblestdy/shared";
import { bookLocale } from "~/lib/book-name";
import i18n from "~/lib/i18n";
import { onDraftUser } from "~/lib/note-drafts";
import { api, queryClient } from "~/lib/query";
import { dropUntouched, liveNote, peekOpenNote } from "../reader/open-note";
import { PAPER_READINGS_KEY, PAPER_STATUS_KEY } from "./open-paper";
import { paperApi } from "./paper-api";
import { phoneAsks } from "./phone-asks";
import { askConsent } from "./scan";

/** phone-asks.ts with the real server, clock and lists. One for the tab. */
const listOf = () => queryClient.getQueriesData<PaperReading[]>({ queryKey: PAPER_READINGS_KEY });
const setList = (change: (list: PaperReading[]) => PaperReading[]) => {
  void queryClient.cancelQueries({ queryKey: PAPER_READINGS_KEY });
  queryClient.setQueriesData<PaperReading[]>({ queryKey: PAPER_READINGS_KEY }, (list) => list && change(list));
};

export const asks = phoneAsks({
  api: {
    ask: async (to) => {
      const { readingTranslationId } = await import("../notes/add-reference");
      const body: NewScanRequest = { ...to, translationId: await readingTranslationId(), locale: bookLocale(i18n.language) };
      return api<ScanRequest>("/api/paper/requests", { method: "POST", body: JSON.stringify(body) });
    },
    get: (id) => api<ScanRequest>(`/api/paper/requests/${id}`),
    cancel: async (id) => void (await api(`/api/paper/requests/${id}`, { method: "DELETE" })),
  },
  now: Date.now,
  uuid: () => crypto.randomUUID(),
  visible: () => document.visibilityState === "visible",
  later: (fn, ms) => void window.setTimeout(fn, ms),
  readings: {
    all: () => listOf().flatMap(([, list]) => list ?? []),
    put: (reading) => setList((list) => [...list.filter((r) => r.id !== reading.id), ...(reading.status === "done" ? [] : [reading])]),
    drop: (id) => setList((list) => list.filter((r) => r.id !== id)),
    refetch: () => void queryClient.invalidateQueries({ queryKey: PAPER_READINGS_KEY }),
  },
  // Blank and closed: it only stayed for the page
  ended: (noteId) => void (peekOpenNote()?.id !== noteId && !liveNote(noteId) && dropUntouched(noteId)),
  consent: (noteId, go) => {
    queryClient.setQueriesData({ queryKey: PAPER_STATUS_KEY }, (s: object | undefined) => s && { ...s, consented: false });
    askConsent({ target: "insert", noteId }, go);
  },
});
onDraftUser(asks.reset);
document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && asks.seen());
window.addEventListener("focus", asks.seen);

/** Reads again a page that failed for no fault of the photo. */
export const readAgain = (id: string, pageId: string) => asks.act(id, () => paperApi.retryPage(id, pageId));
export const goOnWithout = (id: string, pageId: string) => asks.act(id, () => paperApi.skipPage(id, pageId));
