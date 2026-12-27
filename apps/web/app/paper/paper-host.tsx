import type { PaperReading } from "@biblestdy/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router";
import { useIsMobile } from "~/hooks/use-mobile";
import { leaveOpen } from "~/lib/back-closes";
import { bookLocale } from "~/lib/book-name";
import i18n from "~/lib/i18n";
import { postNotice } from "~/lib/notices";
import { holdUpdates } from "~/lib/ota-hold";
import { onShellVersion } from "~/lib/shell-version";
import { useSignedInUser } from "~/lib/signed-in";
import { freshNotes } from "../reader/use-notes";
import { expectInsert, expectNote, insertExpected, isOnScreen, landOn, takesPlaceOf } from "./arrivals";
import { hasHandCamera, stopChoosing } from "./camera";
import { deviceHeldPages } from "./held-pages";
import "../locales/paper";
import {
  canScan,
  closePaper,
  heldReading,
  PAPER_HELD_KEY,
  PAPER_READINGS_KEY,
  PAPER_STATUS_KEY,
  resumedReading,
  resumePaper,
  useOpenReadings,
  usePaperRequest,
  type PaperRequest,
} from "./open-paper";
import { paperApi, problemOf } from "./paper-api";
import { PaperSheet } from "./paper-sheet";
import { paperSession, sendHeldPages, type PaperSession } from "./paper-session";
import { isPhoneScanOpen, PhoneScanHost } from "./phone-scan-host";
import { PhonePush } from "./phone-push";
import { prepareImage, type PreparedImage } from "./prepare-image";
import { finishedBetween } from "./sheet-state";

/** How long "Your page is ready" stays where the note isn't on screen. */
const READY_MS = 20_000;

type Sheet = { request: PaperRequest; session: PaperSession };

/** Shows the paper sheet for usePaperRequest(), and tells of readings that
 * finish in the background. Mounted once, at the app root, for one user. */
export function PaperHost() {
  const user = useSignedInUser();
  return user ? (
    <>
      <Host userId={user} />
      <PhonePush />
    </>
  ) : null;
}

function Host({ userId }: { userId: string }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const mobile = useIsMobile();
  const request = usePaperRequest();
  const readings = useOpenReadings();
  const listKey = useMemo(() => [...PAPER_READINGS_KEY, userId], [userId]);

  /** The list shows a reading as just heard, without waiting for the poll
   * (which it starts). */
  const put = useCallback(
    (reading: PaperReading) => {
      void qc.cancelQueries({ queryKey: listKey });
      qc.setQueryData<PaperReading[]>(listKey, (list = []) => {
        const rest = list.filter((r) => r.id !== reading.id);
        return reading.status === "done" ? rest : [...rest, reading];
      });
    },
    [qc, listKey],
  );

  const open = useCallback(
    (r: PaperRequest, photos?: PreparedImage[]): PaperSession => {
      const resume = photos ? undefined : resumedReading(r);
      const unsent = photos ? undefined : heldReading(r);
      const noteId = r.target === "insert" ? r.noteId : null;
      const place = (r.target === "new" && r.place) || null;
      const session = paperSession(
        { api: paperApi, held: deviceHeldPages, userId, prepare: prepareImage, uuid: () => crypto.randomUUID(), holdUpdates, onReading: put },
        {
          target: r.target,
          noteId,
          describe: async () => unsent ?? ({
            target: r.target,
            ...(noteId && { noteId }),
            ...(place && { place }),
            translationId: await import("../notes/add-reference").then((m) => m.readingTranslationId()),
            locale: bookLocale(i18n.language),
          }),
          resume,
          unsent,
        },
      );
      if (photos) session.add(photos);
      if (r.target === "new" && r.replaces) takesPlaceOf(session.getState().readingId, r.replaces);
      return session;
    },
    [userId, put],
  );

  // One session per request, however often React renders or re-runs this
  const sessions = useRef(new WeakMap<PaperRequest, PaperSession>());
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const live = useRef<Sheet | null>(null);
  /** A blank note just made isn't thrown away while its page is on the way. */
  const spared = useRef<string | null>(null);
  useEffect(() => {
    if (!request) return;
    const session = sessions.current.get(request) ?? open(request);
    sessions.current.set(request, session);
    live.current = { request, session };
    setSheet(live.current);
    if (request.target === "insert" && freshNotes.delete(request.noteId)) spared.current = request.noteId;
  }, [request, open]);

  const leaving = useRef(false);
  const close = useCallback(() => {
    const s = live.current;
    if (s && spared.current && !s.session.getState().pages.length) freshNotes.set(spared.current, "");
    spared.current = null;
    live.current = null;
    closePaper();
    stopChoosing();
    s?.session.leave();
    // What was sent since the list was asked for, and what still is
    const relist = () => {
      void qc.invalidateQueries({ queryKey: PAPER_READINGS_KEY });
      void qc.invalidateQueries({ queryKey: PAPER_HELD_KEY });
    };
    relist();
    const sent = () => s?.session.getState().pages.every((p) => p.upload === "sent") ?? true;
    if (sent()) return;
    const stop = s?.session.subscribe(() => {
      if (!sent()) return;
      stop?.();
      relist();
    });
  }, [qc]);

  const openNote = useCallback(
    (noteId: string) => {
      const list = window.location.pathname.startsWith("/notes") ? window.location.search : "";
      void navigate(`/notes/${noteId}${list}`);
    },
    [navigate],
  );
  /** The sheet gives way to a note. */
  const landAt = useCallback(
    (noteId: string) => {
      leaving.current = true;
      landOn(noteId);
      close();
      leaveOpen(() => openNote(noteId)); // Back from the note: where the sheet was opened
    },
    [close, openNote],
  );

  const toOthers = useCallback(() => {
    close();
    leaveOpen(() => void navigate("/notes"));
  }, [close, navigate]);

  const refreshNotes = useCallback(() => {
    void qc.invalidateQueries({ queryKey: PAPER_STATUS_KEY });
    return Promise.all([
      qc.invalidateQueries({ queryKey: ["notes"] }),
    ]);
  }, [qc]);

  // The open sheet's reading: on to its note
  const session = sheet?.session;
  useEffect(() => {
    if (!session) return;
    let told = false;
    const check = () => {
      const { status, noteId } = session.getState();
      if (told || live.current?.session !== session || !noteId) return;
      if (status === "done") {
        told = true;
        void refreshNotes().finally(() => live.current?.session === session && landAt(noteId));
      } else if (status === "ready") {
        told = true;
        if (isOnScreen(noteId)) close(); // the note puts it in (note-paper)
        else landAt(noteId);
      }
    };
    check();
    return session.subscribe(check);
  }, [session, refreshNotes, landAt, close]);

  // Everything that finishes: the open sheet hears of its own, the rest is
  // said quietly and takes no focus
  const before = useRef(readings);
  useEffect(() => {
    const finished = finishedBetween(before.current, readings);
    before.current = readings;
    const mine = live.current?.session;
    const own = readings.find((r) => r.id === mine?.getState().readingId);
    if (mine && own) mine.sync(own);
    for (const { id, was, now } of finished) {
      if (id === mine?.getState().readingId) {
        // Off the list: its last word is asked for by itself
        if (now === "done")
          void paperApi.reading(id).then(mine.sync, (e: unknown) => {
            if (problemOf(e) === "gone") close(); // deleted on another device
            else put(was); // asked again with the next poll
          });
        continue;
      }
      void tell(id, was, now);
    }
    async function tell(id: string, was: PaperReading, now: "done" | "ready" | "attention") {
      // Pages a computer asked a phone for: told only there, and only when
      // its note isn't open to say it itself
      if (was.asked && (!insertExpected(id) || (was.noteId && isOnScreen(was.noteId)))) return;
      let noteId = was.noteId;
      if (now === "done") {
        const last = await paperApi.reading(id).catch(() => null); // cancelled: gone
        if (last?.status !== "done" || !last.noteId || was.target !== "new") return;
        noteId = last.noteId;
      }
      await refreshNotes();
      // The Notes list has a row that says it; an open note takes its text
      if (onList.current || (now === "ready" && !was.asked && insertExpected(id))) return;
      if (now === "attention") {
        const reading = await paperApi.reading(id).catch(() => null);
        if (reading?.status === "attention")
          postNotice("page", { kind: "info", message: t("paper.help"), ms: READY_MS, action: { label: t("paper.see"), run: () => resumePaper(reading) } });
      } else if (noteId) {
        const to = noteId;
        postNotice("page", { kind: "info", message: t("paper.ready"), ms: READY_MS, action: { label: t("paper.open"), run: () => openNote(to) } });
      }
    }
  }, [readings, t, refreshNotes, openNote, close, put]);
  const onList = useRef(false);
  useEffect(() => {
    onList.current = location.pathname === "/notes" || (location.pathname.startsWith("/notes/") && !mobile);
  }, [location.pathname, mobile]);

  // Photos an earlier visit couldn't send: now, when the network is back, and
  // when a reading made room for another (three may wait at a time)
  const sendHeld = useRef(() => {});
  const onListNow = readings.map((r) => r.id).join();
  const waited = useRef(onListNow);
  useEffect(() => {
    const left = waited.current.split(",").some((id) => id && !onListNow.includes(id));
    waited.current = onListNow;
    if (left) sendHeld.current();
  }, [onListNow]);
  useEffect(() => {
    const send = () =>
      void sendHeldPages({ api: paperApi, held: deviceHeldPages, userId }, (id) => id === live.current?.session.getState().readingId || isPhoneScanOpen(id)).then(
        (sent) => {
          if (sent) void qc.invalidateQueries({ queryKey: PAPER_READINGS_KEY });
          void qc.invalidateQueries({ queryKey: PAPER_HELD_KEY });
        },
      );
    sendHeld.current = send;
    send();
    window.addEventListener("online", send);
    return () => window.removeEventListener("online", send);
  }, [userId, qc]);

  /** A computer may ask this device for pages. */
  const phone = useSyncExternalStore(onShellVersion, canScan, () => false) && hasHandCamera();
  const forComputer = phone && <PhoneScanHost userId={userId} readings={readings} onReading={put} />;
  const own = sheet?.session.getState();
  return (
    <>
      {forComputer}
      {sheet && own && (
        <PaperSheet
          open={request === sheet.request}
          request={sheet.request}
          session={sheet.session}
          place={(sheet.request.target === "new" && sheet.request.place) || null}
          onClose={close}
          onClosed={() => {
            leaving.current = false;
            setSheet((s) => (s === sheet ? null : s));
          }}
          onStart={() => {
            if (sheet.request.target === "new") expectNote(own.readingId);
            else if (own.noteId) expectInsert(own.readingId, own.noteId);
          }}
          onGone={() => {
            qc.setQueryData<PaperReading[]>(listKey, (list) => list?.filter((r) => r.id !== own.readingId));
          }}
          onRestart={(photos) => {
            // The same sheet goes on; its files and camera were used already
            const session = open(sheet.request, photos);
            sessions.current.set(sheet.request, session);
            live.current = { request: sheet.request, session };
            setSheet(live.current);
          }}
          onOpenNote={landAt}
          onOthers={toOthers}
          keepsFocus={() => leaving.current}
        />
      )}
    </>
  );
}
