import { useCallback, useEffect, useRef } from "react";
import { useNavigate } from "react-router";
import { useNoteActions } from "../reader/use-notes";
import type { MarkedPlace } from "./contracts";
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

/** The open note's editor, asked in the click itself: where the text will go. */
const markers = new Map<string, () => MarkedPlace | null>();
export function marksPlaces(noteId: string, mark: () => MarkedPlace | null): () => void {
  markers.set(noteId, mark);
  return () => {
    if (markers.get(noteId) === mark) markers.delete(noteId);
  };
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

  /** Where they stand now, not once the code is here. */
  function askThePhone(request: PaperRequest) {
    const place = request.target === "insert" ? (markers.get(request.noteId)?.() ?? null) : null;
    void import("./ask-phone").then((m) => m.askPhone(request, place, { create, navigate, show }));
  }

  const start = (request: PaperRequest) => {
    if (request.files || !canScan()) return openPaper(request);
    if (!hasHandCamera()) {
      const go = () => askThePhone(request);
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
