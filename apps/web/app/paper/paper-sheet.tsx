import type { NoteAbout } from "@biblestdy/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "~/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "~/components/ui/dialog";
import { useIsMobile } from "~/hooks/use-mobile";
import { holdUpdates } from "~/lib/ota-hold";
import { cn } from "~/lib/utils";
import { useNoteActions } from "../reader/use-notes";
import { choosePhotos, hasHandCamera, imageFiles } from "./camera";
import { Consent } from "./consent";
import { PAPER_STATUS_KEY, usePaperStatus, type PaperRequest } from "./open-paper";
import { PageTray } from "./page-tray";
import { giveConsent } from "./paper-api";
import type { PaperSession } from "./paper-session";
import { ReadingView, TroubleView } from "./reading-view";
import { Ask } from "./sheet-parts";
import { hasUnread, screenOf } from "./sheet-state";
import { forgetPhoto } from "./use-photo";
import "./paper.css";

export interface PaperSheetProps {
  open: boolean;
  request: PaperRequest;
  session: PaperSession;
  /** Where the new note will stand, if that was chosen. */
  place: NoteAbout | null;
  onClose: () => void;
  onClosed: () => void;
  /** The reading was asked for. */
  onStart: () => void;
  /** Deleted: it is on no list any more. */
  onGone: () => void;
  /** A stopped reading's photos, to go on with. */
  onRestart: (photos: NonNullable<Awaited<ReturnType<PaperSession["cancel"]>>>) => void;
  /** Leaves for a note, in place of the sheet. */
  onOpenNote: (noteId: string) => void;
  /** The sheet gives the focus to what comes after it. */
  keepsFocus: () => boolean;
}

/**
 * From paper to note: may we read it, the pages, the reading. One sheet whose
 * contents change in place: the whole screen on a phone, a dialog on desktop.
 */
export function PaperSheet({
  open,
  request,
  session,
  place,
  onClose,
  onClosed,
  onStart,
  onGone,
  onRestart,
  onOpenNote,
  keepsFocus,
}: PaperSheetProps) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const mobile = useIsMobile();
  const status = usePaperStatus();
  const state = useSyncExternalStore(session.subscribe, session.getState, session.getState);
  const actions = useNoteActions();
  const box = useRef<HTMLDivElement>(null);
  const [asking, setAsking] = useState(false);
  const [said, setSaid] = useState("");
  /** A page with too much on it is taken as two: back to the pages. */
  const [fixing, setFixing] = useState(false);
  const consented = status?.consented === true && state.problem !== "consent_required";
  const screen = !consented ? "consent" : fixing && state.status === "attention" ? "pages" : screenOf(state);
  const pagesLeft = status?.pagesLeft ?? 0;

  // The server no longer has the yes (taken back in Settings, on another
  // device), or the day's pages changed: ask it
  useEffect(() => {
    if (state.problem === "consent_required" || state.problem === "user") void qc.invalidateQueries({ queryKey: PAPER_STATUS_KEY });
  }, [state.problem, qc]);

  /** Photos given with the request wait for the yes: nothing is sent before. */
  const waiting = useRef<File[]>([]);
  const taken = useRef<PaperRequest | null>(null);
  const pick = useCallback(async (from: "camera" | "library", several = true) => {
    const release = holdUpdates();
    try {
      return await choosePhotos(from, { several });
    } finally {
      release();
    }
  }, []);
  useEffect(() => {
    if (taken.current === request) return;
    taken.current = request;
    waiting.current = [...(request.files ?? [])];
    if (!consented) return;
    if (waiting.current.length) session.add(waiting.current.splice(0));
    // In the tap that opened the sheet, while the browser still allows it
    else if (request.camera) void pick("camera").then((files) => files.length && session.add(files));
  }, [request, session, consented, pick]);

  async function agree() {
    await giveConsent(status?.consentVersion ?? 0);
    qc.setQueriesData({ queryKey: PAPER_STATUS_KEY }, (s: typeof status) => s && { ...s, consented: true });
    void qc.invalidateQueries({ queryKey: PAPER_STATUS_KEY });
    session.resend();
    if (waiting.current.length) session.add(waiting.current.splice(0));
  }

  // Photos that couldn't be sent go once the network is back
  useEffect(() => {
    const onOnline = () => session.getState().pages.some((p) => p.upload === "unsent") && session.resend();
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [session]);

  // What the focus was on is gone when the contents change
  const view = `${screen}:${screen === "pages" && !state.pages.length ? "empty" : ""}`;
  const shownView = useRef(view);
  useEffect(() => {
    if (shownView.current === view) return;
    shownView.current = view;
    box.current?.querySelector<HTMLElement>("[data-sheet-title]")?.focus({ preventScroll: true });
  }, [view]);

  const add = (files: File[]) => {
    if (!files.length) return;
    if (!consented) {
      waiting.current.push(...files);
      return;
    }
    const n = state.pages.length + 1;
    session.add(files);
    setSaid(t("paper.tray.added", { n }));
  };
  const remove = (pageId: string) => {
    session.remove(pageId);
    setSaid(t("paper.tray.removed"));
  };
  const read = () => {
    onStart();
    void session.start().then((started) => started && setFixing(false));
  };
  const retry = () => {
    if (state.pages.some((p) => p.upload === "unsent")) session.resend();
    else if (state.pages.length) read();
    else session.clearProblem();
  };
  async function retake(pageId: string) {
    const [file] = await pick(hasHandCamera() ? "camera" : "library", false);
    if (!file) return;
    const failed = state.status === "attention" ? state.pages.find((p) => p.id === pageId) : undefined;
    forgetPhoto(qc, pageId);
    session.show(pageId);
    session.retake(pageId, file);
    if (!failed || fixing) return;
    if (failed.errorCode === "too_long") setFixing(true);
    else read();
  }
  async function write() {
    const note = await actions.create({ about: place });
    if (note) onOpenNote(note.id);
  }
  const writeSelf = () => (request.target === "new" ? void write() : onClose());

  function requestClose() {
    if (screen === "consent" || state.busy) return onClose();
    if (hasUnread(state)) return setAsking(true);
    if (!state.pages.length) void session.discard().then((gone) => gone && onGone());
    onClose();
  }
  async function deletePages() {
    setAsking(false);
    if (!(await session.discard())) return;
    onGone();
    onClose();
  }
  async function cancelReading() {
    const photos = await session.cancel();
    if (!photos) return;
    onGone();
    onRestart(photos);
  }

  // Dropped or pasted into the open sheet
  const [over, setOver] = useState(false);
  const takesFiles = screen === "pages" || screen === "consent";

  return (
    <>
      <Dialog open={open} onOpenChange={(o) => !o && requestClose()} onOpenChangeComplete={(o) => !o && onClosed()}>
        <DialogContent
          ref={box}
          variant={mobile ? "screen" : "card"}
          showCloseButton={false}
          aria-describedby={undefined}
          initialFocus={() => box.current?.querySelector<HTMLElement>("[data-sheet-title]") ?? true}
          finalFocus={() => !keepsFocus()}
          data-paper-sheet={screen}
          className={cn(
            "flex flex-col gap-0 overflow-hidden",
            mobile
              ? "pt-(--safe-top) pr-(--safe-right) pl-(--safe-left)"
              : "h-[min(46rem,calc(100dvh-3rem))] rounded-2xl bg-background p-0 text-foreground sm:max-w-[min(60rem,calc(100%-3rem))]",
            over && "ring-4 ring-paper-accent",
          )}
          onDragOver={(e) => {
            e.preventDefault();
            setOver(takesFiles);
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false);
          }}
          onDrop={(e) => {
            e.preventDefault();
            setOver(false);
            if (takesFiles) add(imageFiles(e.dataTransfer));
          }}
          onPaste={(e) => {
            const files = takesFiles ? imageFiles(e.clipboardData) : [];
            if (!files.length) return;
            e.preventDefault();
            add(files);
          }}
        >
          <header className="flex min-h-14 shrink-0 items-center gap-3 py-1 pr-2 pl-5">
            <DialogTitle className="font-sans text-phone leading-normal font-medium text-muted-foreground">{t("paper.title")}</DialogTitle>
            {status?.sample && (
              <span className="rounded-full border border-border px-2.5 py-0.5 text-control text-muted-foreground">{t("paper.sample")}</span>
            )}
            <Button variant="ghost" size="touch" className="ml-auto" onClick={requestClose}>
              {t("paper.close")}
            </Button>
          </header>
          <p role="status" className="sr-only">
            {said}
          </p>
          {screen === "consent" ? (
            <Consent onYes={agree} onNo={requestClose} />
          ) : screen === "pages" ? (
            <PageTray
              state={state}
              pagesLeft={pagesLeft}
              onPick={(from) => void pick(from).then(add)}
              onRetake={(id) => void retake(id)}
              onTurn={(id) => {
                session.turn(id);
                forgetPhoto(qc, id);
              }}
              onRemove={remove}
              onShow={session.show}
              onRead={read}
              onRetry={retry}
              onWrite={request.target === "new" ? () => void write() : undefined}
            />
          ) : screen === "attention" ? (
            <TroubleView
              state={state}
              pagesLeft={pagesLeft}
              onRetake={(id) => void retake(id)}
              onRetryPage={(id) => {
                onStart();
                void session.retryPage(id);
              }}
              onSkip={(id) => void session.skipPage(id)}
              onWriteSelf={writeSelf}
              onRetry={read}
            />
          ) : (
            <ReadingView state={state} done={screen === "finished"} onMeanwhile={onClose} onCancel={() => void cancelReading()} />
          )}
        </DialogContent>
      </Dialog>
      <Ask
        open={open && asking}
        title={t("paper.leave.title")}
        body={t("paper.leave.body")}
        onClose={() => setAsking(false)}
        choices={[
          {
            label: t("paper.leave.keep"),
            variant: "paper",
            onChoose: () => {
              setAsking(false);
              onClose();
            },
          },
          { label: t("paper.leave.delete"), onChoose: () => void deletePages() },
          { label: t("paper.leave.back"), variant: "ghost", onChoose: () => setAsking(false) },
        ]}
      />
    </>
  );
}
