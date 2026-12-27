import { useCallback, useEffect, useRef } from "react";
import { useNavigate } from "react-router";
import { notifyError } from "~/lib/notify";
import { useNoteActions } from "../reader/use-notes";
import { markPlace } from "./asked";
import { choosePhotos, hasHandCamera } from "./camera";
import { canScan, openPaper, usePaperStatus, type PaperRequest } from "./open-paper";

/** What follows the yes, where the sheet was only opened to ask for it. */
const afterYes = new WeakMap<PaperRequest, () => void>();
export const wentOnAfterYes = (request: PaperRequest) => afterYes.get(request);

/** The sheet asks whether pages may be read; `go` once they may. */
export function askConsent(request: PaperRequest, go: () => void) {
  const asked = { ...request };
  afterYes.set(asked, go);
  openPaper(asked);
}

/**
 * "Scan paper note", from anywhere. With a camera in the hand it opens in the
 * tap itself (a browser opens none later), and the sheet once there is a
 * photo; closing the camera leaves you where you were. A computer never asks
 * for a file: it asks the phone (ask-phone.ts), and a new note is opened first
 * to write in meanwhile (`show`: where; else beside the text or on Notes, as
 * the page is). Someone who hasn't said yes yet is asked first, in the sheet.
 */
export function useScan(show?: (noteId: string) => void): (request: PaperRequest) => void {
  const consented = usePaperStatus()?.consented === true;
  const { create } = useNoteActions();
  const navigate = useNavigate();

  async function askThePhone(request: PaperRequest) {
    // Where they stand now, not once the code is here
    const place = request.target === "insert" ? markPlace(request.noteId) : null;
    const { asks } = await import("./ask-phone");
    if (request.target === "insert") return asks.ask({ noteId: request.noteId, place });
    const note = await create(request.place ? { about: request.place } : {});
    if (!note) return;
    const wish = { noteId: note.id, place: null, ...(request.replaces && { replaces: request.replaces }) };
    void asks.ask(wish); // before it is opened: a blank note that waits stays
    if (show) return show(note.id);
    const { pathname, search } = window.location;
    if (pathname.startsWith("/read")) {
      const params = new URLSearchParams(search);
      params.set("note", note.id);
      void navigate({ pathname, search: `?${params}` }, { replace: true, state: (window.history.state as { usr?: unknown } | null)?.usr });
    } else void navigate(`/notes/${note.id}${pathname.startsWith("/notes") ? search : ""}`);
  }

  const start = (request: PaperRequest) => {
    if (request.files || !canScan()) return openPaper(request);
    if (!hasHandCamera()) {
      const go = () => void askThePhone(request).catch((e: unknown) => void notifyError(e));
      return consented ? go() : askConsent(request, go);
    }
    if (!consented) return openPaper(request);
    void choosePhotos().then((files) => files.length && openPaper({ ...request, files }));
  };
  const latest = useRef(start);
  useEffect(() => {
    latest.current = start;
  });
  return useCallback((request) => latest.current(request), []);
}
