import type { Note, PaperReading } from "@biblestdy/shared";
import { useQueryClient } from "@tanstack/react-query";
import { FileText } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { Button } from "~/components/ui/button";
import { announce } from "~/lib/announce";
import { notifyError } from "~/lib/notify";
import { cn } from "~/lib/utils";
import { deviceHeldPages } from "../paper/held-pages";
import { continueHeld, useHeldReadings, type HeldReading } from "../paper/held-readings";
import { PAPER_HELD_KEY, resumeHeld, resumePaper, useOpenReadings, usePaperRequest, usePaperStatus } from "../paper/open-paper";
import { paperApi } from "../paper/paper-api";
import "../locales/notes-home";
import { CARD } from "./note-rows";
import { daysUntil, leftList, pendingState } from "./pending-readings";

/**
 * Pages of paper on their way, on the Notes page: kept for later, being read,
 * ready, or in need of a hand. Nothing here takes focus; that a page is ready
 * is read out once.
 */
export function PendingReadings({
  notes,
  currentId,
  noteHref,
  onRestore,
}: {
  notes: readonly Note[];
  /** The note open now: it needs no telling that it is ready. */
  currentId: string | undefined;
  noteHref: (id: string) => string;
  /** Takes a note back out of Recently deleted. */
  onRestore: (id: string) => Promise<unknown>;
}) {
  const { t } = useTranslation();
  const id = useId();
  const navigate = useNavigate();
  const readings = useOpenReadings();
  const finished = useFinished(readings, notes, currentId);
  const rows = readings.flatMap((reading) => {
    const state = pendingState(reading);
    return state ? [{ reading, state }] : [];
  });
  const [busy, setBusy] = useState(false);
  // A reading listed already takes its unsent photos along; the open sheet is
  // sending its own
  const sheetOpen = usePaperRequest() !== null;
  const held = useHeldReadings().filter((h) => !sheetOpen && !rows.some((r) => r.reading.id === h.reading.id));

  const ready = rows.filter((r) => r.state === "ready" || r.state === "deleted").length + finished.length;
  const said = useRef(ready);
  useEffect(() => {
    if (ready > said.current) announce(t("notesHome.ready"));
    said.current = ready;
  }, [ready, t]);

  if (!rows.length && !finished.length && !held.length) return null;

  async function restore(noteId: string) {
    setBusy(true);
    try {
      await onRestore(noteId);
      navigate(noteHref(noteId));
    } catch (e) {
      notifyError(e, { message: t("notes.restoreFailed") });
    }
    setBusy(false);
  }

  return (
    <section aria-labelledby={id}>
      <h2 id={id} className="sr-only">
        {t("notesHome.fromPaper")}
      </h2>
      <ul className={cn("flex flex-col p-2", CARD.always)}>
        {finished.map((noteId) => (
          <Row key={noteId} text={t("notesHome.ready")}>
            <Button variant="soft" size="touch" onClick={() => navigate(noteHref(noteId))}>
              {t("notesHome.openNote")}
            </Button>
          </Row>
        ))}
        {held.map((h) => (
          <HeldRow key={h.reading.id} held={h} />
        ))}
        {rows.map(({ reading: r, state }) => {
          const expires = t("notesHome.expires", { count: daysUntil(r.expiresAt) });
          switch (state) {
            case "waiting":
              return (
                <Row key={r.id} text={t("notesHome.waiting", { count: r.pages.length })} detail={expires}>
                  <Button variant="soft" size="touch" onClick={() => resumePaper(r)}>
                    {t("notesHome.goOn")}
                  </Button>
                </Row>
              );
            case "reading":
              return (
                <Row key={r.id} text={t(r.pages.length > 1 ? "notesHome.readingMany" : "notesHome.reading")} working>
                  <Button variant="soft" size="touch" onClick={() => resumePaper(r)}>
                    {t("notesHome.look")}
                  </Button>
                </Row>
              );
            case "attention":
              return (
                <Row key={r.id} text={t("notesHome.attention")} detail={expires}>
                  <Button variant="soft" size="touch" onClick={() => resumePaper(r)}>
                    {t("notesHome.look")}
                  </Button>
                </Row>
              );
            case "ready":
              return (
                <Row key={r.id} text={t("notesHome.ready")} detail={expires}>
                  <Button variant="soft" size="touch" onClick={() => r.noteId && navigate(noteHref(r.noteId))}>
                    {t("notesHome.openNote")}
                  </Button>
                </Row>
              );
            case "deleted":
              return (
                <Row key={r.id} text={t("notesHome.inDeleted")} detail={expires}>
                  <Button variant="soft" size="touch" disabled={busy} onClick={() => r.noteId && void restore(r.noteId)}>
                    {t("notesHome.restoreNote")}
                  </Button>
                </Row>
              );
          }
        })}
      </ul>
    </section>
  );
}

/** Photos that haven't left this device: no connection yet, or the server
 * wouldn't take them where they were going. */
function HeldRow({ held: { reading, pages, expiresAt } }: { held: HeldReading }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const available = usePaperStatus()?.available === true;
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    try {
      await work();
    } catch (e) {
      notifyError(e, { message: t("notesHome.heldFailed") });
    }
    setBusy(false);
    void qc.invalidateQueries({ queryKey: PAPER_HELD_KEY });
  };
  const goOn = () => run(async () => resumeHeld(await continueHeld(paperApi, deviceHeldPages, reading, () => crypto.randomUUID())));
  const remove = () => run(() => deviceHeldPages.releaseReading(reading.id));
  return (
    <Row
      text={asking ? t("notesHome.heldAsk", { count: pages }) : t("notesHome.held", { count: pages })}
      detail={t("notesHome.expires", { count: daysUntil(expiresAt) })}
    >
      {asking ? (
        <>
          <Button variant="soft" size="touch" disabled={busy} onClick={() => void remove()}>
            {t("notesHome.heldDelete")}
          </Button>
          <Button variant="ghost" size="touch" onClick={() => setAsking(false)}>
            {t("notesHome.heldKeep")}
          </Button>
        </>
      ) : (
        <>
          {available && (
            <Button variant="soft" size="touch" disabled={busy} onClick={() => void goOn()}>
              {t("notesHome.goOn")}
            </Button>
          )}
          <Button variant="ghost" size="touch" onClick={() => setAsking(true)}>
            {t("notesHome.heldDelete")}
          </Button>
        </>
      )}
    </Row>
  );
}

function Row({ text, detail, working = false, children }: { text: string; detail?: string; working?: boolean; children: ReactNode }) {
  return (
    <li className="relative flex min-h-16 flex-wrap items-center gap-x-3 gap-y-2 py-2 pr-1 pl-3 not-first:before:absolute not-first:before:inset-x-3 not-first:before:top-0 not-first:before:h-px not-first:before:bg-hair not-first:before:content-['']">
      <FileText aria-hidden className={working ? "size-5 shrink-0 animate-pulse text-paper-accent motion-reduce:animate-none" : "size-5 shrink-0 text-paper-accent"} />
      <span className="flex min-w-0 flex-1 basis-40 flex-col">
        <span className="text-phone font-medium">{text}</span>
        {detail && <span className="text-control text-muted-foreground">{detail}</span>}
      </span>
      {children}
    </li>
  );
}

/** New notes that came out of a reading while the list was there: "Your page
 * is ready", until opened. */
function useFinished(readings: readonly PaperReading[], notes: readonly Note[], currentId: string | undefined) {
  const qc = useQueryClient();
  const before = useRef(readings);
  const [left, setLeft] = useState<string[]>([]);
  useEffect(() => {
    const ids = leftList(before.current, readings);
    before.current = readings;
    if (!ids.length) return;
    setLeft((l) => [...new Set([...l, ...ids])]);
    void qc.invalidateQueries({ queryKey: ["notes"] });
  }, [readings, qc]);
  if (currentId && left.includes(currentId)) setLeft(left.filter((id) => id !== currentId));
  // A cancelled reading left no note
  return left.filter((id) => notes.some((n) => n.id === id));
}
