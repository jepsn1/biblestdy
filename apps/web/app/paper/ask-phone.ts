import type { NewScanRequest, PaperReading, ScanRequest } from "@biblestdy/shared";
import type { NavigateFunction } from "react-router";
import { bookLocale } from "~/lib/book-name";
import i18n from "~/lib/i18n";
import { onDraftUser } from "~/lib/note-drafts";
import { api, queryClient } from "~/lib/query";
import { dropUntouched, liveNote, peekOpenNote } from "../reader/open-note";
import type { useNoteActions } from "../reader/use-notes";
import type { MarkedPlace } from "./contracts";
import { PAPER_READINGS_KEY, PAPER_STATUS_KEY, type PaperRequest } from "./open-paper";
import { paperApi } from "./paper-api";
import { phoneAsks } from "./phone-asks";
import { askConsent } from "./scan";

/** phone-asks.ts with the real server, clock and lists. One for the tab. */
const listOf = () => queryClient.getQueriesData<PaperReading[]>({ queryKey: PAPER_READINGS_KEY });
const setList = (change: (list: PaperReading[]) => PaperReading[]) => {
  void queryClient.cancelQueries({ queryKey: PAPER_READINGS_KEY });
  queryClient.setQueriesData<PaperReading[]>({ queryKey: PAPER_READINGS_KEY }, (list) => list && change(list));
};

/** Made to be scanned into, and on its way to the screen: the server's "no" can
 * be quicker, and it is said there. */
let opening: string | null = null;
const OPENS_MS = 5000;
/** Blank and closed: it only stayed for the page. */
const ended = (noteId: string) => void (opening !== noteId && peekOpenNote()?.id !== noteId && !liveNote(noteId) && dropUntouched(noteId));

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
  ended,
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

let making = false;

/** From the button on: into the open note, or a new one, opened first to
 * write in meanwhile (`show`: where; else beside the text or on Notes, as the
 * page is). */
export async function askPhone(
  request: PaperRequest,
  place: MarkedPlace | null,
  { create, navigate, show }: { create: ReturnType<typeof useNoteActions>["create"]; navigate: NavigateFunction; show?: (noteId: string) => void },
): Promise<void> {
  if (request.target === "insert") return asks.ask({ noteId: request.noteId, place });
  if (making) return; // pressed twice
  making = true;
  // (It says itself when it can't)
  const note = await create(request.place ? { about: request.place } : {}).finally(() => (making = false));
  if (!note) return;
  opening = note.id;
  window.setTimeout(() => {
    if (opening === note.id) opening = null;
    ended(note.id); // (not while it waits)
  }, OPENS_MS);
  // Before it is opened: a blank note that waits stays
  void asks.ask({ noteId: note.id, place: null, ...(request.replaces && { replaces: request.replaces }) });
  if (show) return show(note.id);
  const { pathname, search } = window.location;
  if (!pathname.startsWith("/read")) return void navigate(`/notes/${note.id}${pathname.startsWith("/notes") ? search : ""}`);
  const params = new URLSearchParams(search);
  params.set("note", note.id);
  void navigate({ pathname, search: `?${params}` }, { replace: true, state: (window.history.state as { usr?: unknown } | null)?.usr });
}
