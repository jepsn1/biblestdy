import type { Note, PaperReading } from "@biblestdy/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { lightTap } from "~/lib/native-touch";
import { draftDecision, readDraft } from "~/lib/note-drafts";
import { insertExpected, takesPlaceOf } from "./arrivals";
import { asks } from "./ask-phone";
import { askedById, askedFor, claimOf, patchAsked } from "./asked";
import type { MarkedPlace, PaperBridge } from "./contracts";
import { holdsPage, insertion } from "./insert-text";
import { landPage, leftToAsker, tabLock, watchTyping, type Landing } from "./land-page";
import { checkDone, detailsKey } from "./note-cache";
import { PAPER_READINGS_KEY } from "./open-paper";
import { finishCheck, noteDetails, paperApi, problemOf } from "./paper-api";
import { marksPlaces } from "./scan";

/** Where a page's text is on its way into the open note. */
type Step =
  /** Waiting for the reader's word: [Insert] [Discard]. */
  | { at: "offered"; id: string; failed?: boolean }
  /** In the text; not yet known to be saved. `phone`: it came while they were
   * writing, and is said beside the text, not over it. */
  | { at: "inserted"; id: string; pages: string[]; undo: boolean; phone?: true };

/** "The page is added" for one that came by itself. */
const SAID_MS = 20_000;
/** No answer about a page that is ready: asked again. */
const AGAIN_MS = 3000;

/**
 * Puts a finished page into the open note, in the order that can't lose it:
 * into the text, onto this device, saved, and only when the saved note holds
 * it is the server told, which then lets go of its copy. A page asked for
 * while the note was open goes in by itself; any other is offered. Neither
 * while the reader is `undecided` between two texts of the note: the page
 * would be lost with the one they turn down.
 *
 * A page this tab asked the phone for comes under someone who is writing: it
 * waits for a pause and takes care of other tabs first (land-page.ts), goes
 * after the paragraph they asked from, and the caret and the lines on screen
 * stay.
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

  /** Lets other tabs at a page, once the server knows where it went. */
  const settle = useRef(new Map<string, { free: () => void; settled: () => void }>());

  /** As it is now, for what goes on meanwhile; null: closed. */
  const here = useRef<{ bridge: PaperBridge | null; undecided: boolean } | null>(null);
  useEffect(() => {
    here.current = { bridge, undecided };
  });
  useEffect(() => {
    const waiting = settle.current;
    return () => {
      here.current = null;
      for (const { free } of waiting.values()) free();
      waiting.clear();
    };
  }, []);
  const typing = useRef<ReturnType<typeof watchTyping> | null>(null);
  useEffect(() => {
    const watch = (typing.current = watchTyping());
    return watch.stop;
  }, []);

  // Where the next page goes: kept in mind from the click on, also when the
  // editor starts again
  useEffect(() => {
    if (!bridge) return;
    const told = (place: MarkedPlace | null) => {
      const asked = askedFor(noteId);
      if (asked) patchAsked(asked.id, { place });
    };
    const asked = askedFor(noteId);
    if (asked) bridge.mark(told, asked.place);
    return marksPlaces(noteId, () => bridge.mark(told));
  }, [bridge, noteId]);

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
        settle.current.get(id)?.settled();
        settle.current.delete(id);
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

  /** The same, with other tabs and a writer to mind. `pressed`: they asked for
   * it now, where the caret is. */
  const [round, again] = useState(0);
  const land = useCallback(
    async (id: string, pressed: boolean) => {
      const asked = askedById(id);
      const landing: Landing = {
        open: () => here.current,
        wanted: () => pressed || askedById(id) !== undefined,
        typing: typing.current!,
        lock: () => tabLock(`paper:${id}`),
        claim: claimOf(id),
        reading: () =>
          paperApi.reading(id).catch((e: unknown) => {
            if (problemOf(e) === "gone") return null;
            throw e;
          }),
        insert(to, result) {
          const { markdown, title } = insertion(result, to.text());
          return to.insert(markdown, title, pressed ? undefined : { at: askedById(id)?.place ?? null, quiet: true }) !== null;
        },
        wait: (ms) => new Promise((go) => window.setTimeout(go, ms)),
        pressed,
      };
      const landed = await landPage(landing);
      if (landed.at === "closed") return;
      if (landed.at === "offer" || landed.at === "failed") {
        if (landed.at === "offer") asks.settled(id);
        setStep({ at: "offered", id, failed: landed.at === "failed" });
        return;
      }
      if (landed.at === "over") {
        asks.settled(id);
        setStep((s) => (s?.id === id ? null : s));
        void qc.invalidateQueries({ queryKey: PAPER_READINGS_KEY });
        return;
      }
      if (landed.at === "later") {
        if (pressed) return setStep({ at: "offered", id, failed: true });
        window.setTimeout(() => {
          started.current = null;
          again((n) => n + 1);
        }, AGAIN_MS);
        return;
      }
      settle.current.set(id, landed);
      taken.current.add(id);
      undone.current.delete(id);
      if (landed.at === "in") {
        setStep({ at: "inserted", id, pages: landed.reading.pages.map((p) => p.id), undo: true, ...(!pressed && { phone: true }) });
        lightTap();
      }
      asks.settled(id);
      try {
        const saved = await here.current?.bridge?.save();
        if (!saved || !taken.current.has(id) || !holdsPage(saved, landed.reading.result!)) return;
        // Now there is something to have instead of the one hard to read
        if (asked?.replaces) takesPlaceOf(noteId, asked.replaces);
        await tell(id);
      } catch {
        // As above: told once a save holds it
      }
    },
    [noteId, qc, tell],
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
      if (askedById(ready.id)) void land(ready.id, false);
      else void insert(ready);
      return;
    }
    if (settled !== ready.id || started.current === ready.id) return;
    if (holdsPage(note, ready.result)) return void tell(ready.id);
    const offer = () => setStep((s) => (s?.id === ready.id ? s : { at: "offered", id: ready.id }));
    // The computer that asked puts it in by itself, if it is there
    const wait = leftToAsker(ready);
    if (!wait) return offer();
    const timer = window.setTimeout(offer, wait);
    return () => window.clearTimeout(timer);
  }, [ready, bridge, note, settled, undecided, insert, land, tell, round]);

  // "The page is added · Undo" goes with the first word typed; one that came
  // while they were typing stays a while, and can be undone while it is as it came
  const inserted = step?.at === "inserted";
  const phone = step?.at === "inserted" && step.phone === true;
  const stepId = step?.id;
  useEffect(() => {
    if (!phone) return;
    const timer = window.setTimeout(() => setStep((s) => (s?.id === stepId && s?.at === "inserted" ? null : s)), SAID_MS);
    return () => window.clearTimeout(timer);
  }, [phone, stepId]);
  // (The panel draws again with every word typed)
  const became = phone ? bridge?.inserted() : undefined;
  useEffect(() => {
    if (became === "gone") setStep(null);
    else if (became) setStep((s) => (s?.at === "inserted" && s.undo !== (became === "whole") ? { ...s, undo: became === "whole" } : s));
  }, [became]);
  useEffect(() => {
    if (!inserted || phone) return;
    const typed = (e: Event) => (e.target as HTMLElement | null)?.isContentEditable && setStep(null);
    document.addEventListener("beforeinput", typed, true);
    return () => document.removeEventListener("beforeinput", typed, true);
  }, [inserted, phone]);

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
    settle.current.get(id)?.settled();
    settle.current.delete(id);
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
    inserted: step?.at === "inserted" ? { undo: step.undo, phone: step.phone === true } : null,
    insert: () => ready && void (ready.asked ? land(ready.id, true) : insert(ready)),
    undo: () => void undo(),
    dismiss: () => setStep(null),
    discard,
  };
}
