import type { Note, PaperReading } from "@biblestdy/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { lightTap } from "~/lib/native-touch";
import { draftDecision, readDraft } from "~/lib/note-drafts";
import { insertExpected } from "./arrivals";
import type { PaperBridge } from "./contracts";
import { holdsPage, insertion } from "./insert-text";
import { checkDone, detailsKey } from "./note-cache";
import { PAPER_READINGS_KEY } from "./open-paper";
import { finishCheck, noteDetails, paperApi, problemOf } from "./paper-api";

/** Where a page's text is on its way into the open note. */
type Step =
  /** Waiting for the reader's word: [Insert] [Discard]. */
  | { at: "offered"; id: string; failed?: boolean }
  /** In the text; not yet known to be saved. */
  | { at: "inserted"; id: string; pages: string[]; undo: boolean };

/**
 * Puts a finished page into the open note, in the order that can't lose it:
 * into the text, onto this device, saved, and only when the saved note holds
 * it is the server told, which then lets go of its copy. A page asked for
 * while the note was open goes in by itself; any other is offered. Neither
 * while the reader is `undecided` between two texts of the note: the page
 * would be lost with the one they turn down.
 */
export function useInsert(note: Note, bridge: PaperBridge | null, readings: readonly PaperReading[], undecided: boolean) {
  const qc = useQueryClient();
  const noteId = note.id;
  const ready = readings.find((r) => r.target === "insert" && r.noteId === noteId && r.status === "ready" && r.result);
  const [step, setStep] = useState<Step | null>(null);
  const applied = useRef(new Set<string>());
  const telling = useRef(new Set<string>());
  const taken = useRef(new Set<string>());
  /** Taken out again: the saved note may say otherwise for a moment. */
  const undone = useRef(new Set<string>());

  /** The saved note holds the text: the server attaches the photos. */
  const tell = useCallback(
    async (id: string) => {
      if (applied.current.has(id) || telling.current.has(id)) return;
      telling.current.add(id);
      try {
        await paperApi.applied(id).catch((e: unknown) => {
          if (problemOf(e) !== "gone") throw e;
        });
        applied.current.add(id);
        await Promise.all([PAPER_READINGS_KEY, ["notes"], detailsKey(noteId)].map((queryKey) => qc.invalidateQueries({ queryKey })));
      } catch (e) {
        console.error("[paper applied]", e); // told with the next save, or when the note opens again
      } finally {
        telling.current.delete(id);
      }
    },
    [qc, noteId],
  );

  const insert = useCallback(
    async (reading: PaperReading) => {
      const result = reading.result;
      if (!bridge || !result) return;
      const { id } = reading;
      await Promise.resolve(); // out of the effect: the editor draws its chips at once
      const { markdown, title } = insertion(result, bridge.text());
      // It is on this device from here on: the panel keeps what isn't saved
      if (bridge.insert(markdown, title) === null) {
        setStep({ at: "offered", id, failed: true });
        return;
      }
      taken.current.add(id);
      undone.current.delete(id);
      setStep({ at: "inserted", id, pages: reading.pages.map((p) => p.id), undo: true });
      lightTap();
      try {
        const saved = await bridge.save();
        if (taken.current.has(id) && holdsPage(saved, result)) await tell(id);
      } catch {
        // The panel says it isn't saved, and tries again; so do we, below
      }
    },
    [bridge, tell],
  );

  // Unsaved words come first: whatever the reader decides about a draft may
  // be the very text that already holds the page. (One that says what the
  // note says was saved as the app closed.)
  const [settled, setSettled] = useState<string | null>(null);
  const clear = ready && settled !== ready.id && draftDecision(note, readDraft(noteId)) === "none" ? ready.id : null;
  useEffect(() => {
    if (clear) setSettled(clear);
  }, [clear]);

  /** They chose the text without the page that had gone in: offered again. */
  const wasUndecided = useRef(false);
  useEffect(() => {
    if (undecided) wasUndecided.current = true;
    if (undecided || !wasUndecided.current || !bridge) return;
    wasUndecided.current = false;
    // Once the panel has the chosen text
    const timer = window.setTimeout(() => {
      if (!ready?.result || !taken.current.has(ready.id) || holdsPage(bridge.text(), ready.result)) return;
      taken.current.delete(ready.id);
      setStep({ at: "offered", id: ready.id });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [undecided, bridge, ready]);

  const started = useRef<string | null>(null);
  useEffect(() => {
    if (!ready?.result || !bridge || undone.current.has(ready.id)) return;
    if (taken.current.has(ready.id)) {
      // Went in during this visit: told once a save holds it
      if (holdsPage(note, ready.result)) void tell(ready.id);
      return;
    }
    if (undecided) return;
    if (insertExpected(ready.id) && started.current !== ready.id) {
      started.current = ready.id;
      void insert(ready);
      return;
    }
    if (settled !== ready.id || started.current === ready.id) return;
    if (holdsPage(note, ready.result)) void tell(ready.id);
    else setStep((s) => (s?.id === ready.id ? s : { at: "offered", id: ready.id }));
  }, [ready, bridge, note, settled, undecided, insert, tell]);

  // "The page is added · Undo" goes with the first word typed
  const inserted = step?.at === "inserted";
  useEffect(() => {
    if (!inserted) return;
    const typed = (e: Event) => (e.target as HTMLElement | null)?.isContentEditable && setStep(null);
    document.addEventListener("beforeinput", typed, true);
    return () => document.removeEventListener("beforeinput", typed, true);
  }, [inserted]);

  /** Takes the text out again. The photo stays with the note once the server
   * has let go of the text; its questions go with the words. */
  async function undo() {
    if (step?.at !== "inserted" || !bridge) return;
    const { id, pages } = step;
    if (!bridge.undoInsert()) {
      setStep({ ...step, undo: false });
      return;
    }
    taken.current.delete(id);
    undone.current.add(id);
    if (!applied.current.has(id) && !telling.current.has(id)) {
      setStep({ at: "offered", id });
      return;
    }
    setStep(null);
    try {
      const { checks } = await qc.fetchQuery({ queryKey: detailsKey(noteId), queryFn: () => noteDetails(noteId), staleTime: 0 });
      for (const c of checks.filter((c) => !c.done && pages.includes(c.pageId))) {
        await finishCheck(noteId, c.id);
        checkDone(qc, noteId, c.id);
      }
    } catch (e) {
      console.error("[paper undo]", e); // the questions stay; each can be put aside
    }
  }

  async function discard(): Promise<boolean> {
    if (!step) return true;
    try {
      await paperApi.discard(step.id);
    } catch (e) {
      console.error("[paper discard]", e);
      return false;
    }
    taken.current.add(step.id); // not offered again by a list on its way
    setStep(null);
    void qc.invalidateQueries({ queryKey: PAPER_READINGS_KEY });
    return true;
  }

  return {
    /** Shown while its reading is still there to insert. */
    offered: !undecided && step?.at === "offered" && ready?.id === step.id ? { failed: step.failed === true } : null,
    inserted: step?.at === "inserted" ? { undo: step.undo } : null,
    insert: () => ready && void insert(ready),
    undo: () => void undo(),
    dismiss: () => setStep(null),
    discard,
  };
}
