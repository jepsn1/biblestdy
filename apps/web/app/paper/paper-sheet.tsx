import type { NoteAbout } from "@biblestdy/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "~/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "~/components/ui/dialog";
import { useIsMobile } from "~/hooks/use-mobile";
import { useBackCloses } from "~/lib/back-closes";
import { useHideTabBar } from "../tabs/bar-state";
import { holdUpdates } from "~/lib/ota-hold";
import { onShellVersion } from "~/lib/shell-version";
import { cn } from "~/lib/utils";
import { useNoteActions } from "../reader/use-notes";
import { PAPER_CONSENT_WORDING } from "../locales/paper";
import "../locales/notes-home";
import { choosePhotos, imageFiles, waysToMore, type PhotoSource } from "./camera";
import { Consent } from "./consent";
import { canPhotograph, PAPER_STATUS_KEY, usePaperStatus, type PaperRequest } from "./open-paper";
import { PageTray } from "./page-tray";
import { giveConsent } from "./paper-api";
import type { PaperSession } from "./paper-session";
import { ReadingView, TroubleView } from "./reading-view";
import { Ask, NOTICE } from "./sheet-parts";
import { hasUnread, screenOf, writeInstead } from "./sheet-state";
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
  /** Keeps the pages and goes to the unfinished ones, on Notes. */
  onOthers: () => void;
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
  onOthers,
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
  /** What was dropped can't be opened as a photo. */
  const [notPhoto, setNotPhoto] = useState(false);
  /** A page with too much on it is taken as two: back to the pages. */
  const [fixing, setFixing] = useState(false);
  /** …and the next photo is its other half: it goes right behind it. */
  const [halved, setHalved] = useState<string | null>(null);
  /** How each page's photo came, and the last one's: the next comes the same way. */
  const sources = useRef(new Map<string, PhotoSource>());
  const [source, setSource] = useState<PhotoSource | null>(null);
  const consented = status?.consented === true && state.problem !== "consent_required";
  const screen = !consented ? "consent" : fixing && state.status === "attention" ? "pages" : screenOf(state);
  const pagesLeft = status?.pagesLeft ?? 0;

  // The server no longer has the yes (taken back in Settings, on another
  // device), or the day's pages changed: ask it
  useEffect(() => {
    if (state.problem === "consent_required" || state.problem === "user") void qc.invalidateQueries({ queryKey: PAPER_STATUS_KEY });
  }, [state.problem, qc]);

  function send(files: File[], from: PhotoSource, after?: string | null): string[] {
    const ids = session.add(files, after);
    for (const id of ids) sources.current.set(id, from);
    if (ids.length) setSource(from);
    return ids;
  }
  /** Photos given with the request wait for the yes: nothing is sent before. */
  const waiting = useRef<File[]>([]);
  const taken = useRef<PaperRequest | null>(null);
  /** An installed app from before the camera: its pages came from the web. */
  const canTake = useSyncExternalStore(onShellVersion, canPhotograph, () => true);

  // An app update reloads the page: not under someone looking at their photo
  useEffect(() => (open ? holdUpdates() : undefined), [open]);

  useEffect(() => {
    if (taken.current === request) return;
    taken.current = request;
    waiting.current = [...(request.files ?? [])];
    if (!consented) return;
    if (waiting.current.length) send(waiting.current.splice(0), "library");
    else if (request.target === "new" && request.photos) void request.photos.then((files) => latestAdd.current(files, "camera"));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `send` as of this request
  }, [request, session, consented]);

  async function agree() {
    await giveConsent(PAPER_CONSENT_WORDING);
    qc.setQueriesData({ queryKey: PAPER_STATUS_KEY }, (s: typeof status) => s && { ...s, consented: true });
    void qc.invalidateQueries({ queryKey: PAPER_STATUS_KEY });
    session.resend();
    if (waiting.current.length) send(waiting.current.splice(0), "library");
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

  const add = (files: File[], from: PhotoSource) => {
    if (!files.length) return;
    if (!consented) {
      waiting.current.push(...files);
      return;
    }
    const [first] = send(files, from, halved);
    setHalved(null);
    if (first) setSaid(t("paper.tray.added", { n: session.getState().pages.findIndex((p) => p.id === first) + 1 }));
    setNotPhoto(false);
  };
  const latestAdd = useRef(add);
  useEffect(() => {
    latestAdd.current = add;
  });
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
    const [from] = waysToMore(sources.current.get(pageId) ?? source);
    const [file] = await choosePhotos(from, { several: false });
    if (!file) return;
    sources.current.set(pageId, from);
    const failed = state.status === "attention" ? state.pages.find((p) => p.id === pageId) : undefined;
    forgetPhoto(qc, pageId);
    session.show(pageId);
    session.retake(pageId, file);
    if (failed?.errorCode === "too_long") {
      setFixing(true);
      setHalved(pageId);
    } else if (failed && !fixing) read();
  }
  async function write() {
    const note = await actions.create({ about: place });
    if (note) onOpenNote(note.id);
  }
  /** A page that couldn't be read, written by hand: beside the pages that
   * were, or in a blank note (into a note: in that one). */
  async function writeSelf(pageId: string) {
    const how = writeInstead(state, pageId);
    if (how === "skip") return session.skipPage(pageId);
    const note = request.target === "new" ? await actions.create({ about: place }) : null;
    if (request.target === "new" && !note) return;
    if (how === "discard" && (await session.discard())) onGone();
    if (note) onOpenNote(note.id);
    else onClose();
  }

  function requestClose() {
    if (screen === "consent" || state.busy) return onClose();
    if (hasUnread(state)) return setAsking(true);
    if (!state.pages.length) void session.discard().then((gone) => gone && onGone());
    onClose();
  }
  useBackCloses(open && mobile, requestClose);
  useHideTabBar(open && mobile);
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
  /** A step that says something and asks: no larger than that takes. */
  const small = screen === "consent" || (screen === "pages" && !state.pages.length);
  const takesFiles = screen === "pages" || screen === "consent";

  /** Anywhere on the screen: the sheet itself may be small. */
  const drop = (files: DataTransfer | null) => {
    setOver(false);
    if (!takesFiles || !canTake || !files) return;
    const images = imageFiles(files);
    add(images, "library");
    setNotPhoto(!images.length && files.files.length > 0);
  };
  const latestDrop = useRef({ drop, takesFiles });
  useEffect(() => {
    latestDrop.current = { drop, takesFiles };
  });
  useEffect(() => {
    if (!open) return;
    const onOver = (e: DragEvent) => {
      e.preventDefault();
      setOver(latestDrop.current.takesFiles);
    };
    const onLeave = (e: DragEvent) => {
      if (!e.relatedTarget) setOver(false);
    };
    const onDrop = (e: DragEvent) => {
      e.preventDefault();
      latestDrop.current.drop(e.dataTransfer);
    };
    window.addEventListener("dragover", onOver);
    window.addEventListener("dragleave", onLeave);
    window.addEventListener("drop", onDrop);
    return () => {
      window.removeEventListener("dragover", onOver);
      window.removeEventListener("dragleave", onLeave);
      window.removeEventListener("drop", onDrop);
    };
  }, [open]);

  return (
    <>
      <Dialog open={open} onOpenChange={(o) => !o && requestClose()} onOpenChangeComplete={(o) => !o && onClosed()}>
        <DialogContent
          ref={box}
          variant={mobile ? "screen" : "frame"}
          showCloseButton={false}
          aria-describedby={undefined}
          initialFocus={() => box.current?.querySelector<HTMLElement>("[data-sheet-title]") ?? true}
          finalFocus={() => !keepsFocus()}
          data-paper-sheet={screen}
          data-paper-over={over || undefined}
          className={cn(
            "flex flex-col gap-0 overflow-hidden",
            mobile
              ? "bg-page pt-(--safe-top) pr-(--safe-right) pl-(--safe-left)"
              : small
                ? "max-h-[calc(100dvh-3rem)] sm:max-w-[min(34rem,calc(100%-3rem))]"
                : "h-[min(46rem,calc(100dvh-3rem))] sm:max-w-[min(60rem,calc(100%-3rem))]",
            over && "bg-over ring-2 ring-paper-accent",
          )}
          onPaste={(e) => {
            const files = takesFiles ? imageFiles(e.clipboardData) : [];
            if (!files.length) return;
            e.preventDefault();
            add(files, "library");
          }}
        >
          <header className="flex min-h-14 shrink-0 items-center gap-[12px] py-1 pr-[8px] pl-[20px] md:pl-[24px]">
            <DialogTitle className="font-sans text-phone leading-normal font-medium text-muted-foreground">{t("paper.title")}</DialogTitle>
            {status?.sample && (
              <span className="min-w-0 truncate rounded-chip bg-wash-fill px-[8px] py-0.5 text-control text-muted-foreground">{t("paper.sample")}</span>
            )}
            <Button variant="ghost" size="touch" className="ml-auto shrink-0 px-[16px]" onClick={requestClose}>
              {t("paper.close")}
            </Button>
          </header>
          <p role="status" className="sr-only">
            {said}
          </p>
          <div role="alert">{notPhoto && takesFiles && <p className={cn("mx-[20px] mb-3 md:mx-[24px]", NOTICE)}>{t("notesHome.notPhoto")}</p>}</div>
          {screen === "consent" ? (
            <Consent
              old={!!status && status.consentVersion !== PAPER_CONSENT_WORDING}
              onYes={agree}
              onNo={requestClose}
            />
          ) : screen === "pages" ? (
            <PageTray
              state={state}
              pagesLeft={pagesLeft}
              canTake={canTake}
              source={source}
              halved={halved !== null && state.pages.some((p) => p.id === halved)}
              onPick={(from) => void choosePhotos(from).then((files) => latestAdd.current(files, from))}
              onRetake={(id) => void retake(id)}
              onTurn={(id) => {
                session.turn(id);
                forgetPhoto(qc, id);
                setSaid(t("paper.tray.turned"));
              }}
              onRemove={remove}
              onShow={session.show}
              onRead={read}
              onRetry={retry}
              onWrite={request.target === "new" ? () => void write() : undefined}
              onOthers={onOthers}
            />
          ) : screen === "attention" ? (
            <TroubleView
              state={state}
              canTake={canTake}
              pagesLeft={pagesLeft}
              onRetake={(id) => void retake(id)}
              onRetryPage={(id) => {
                onStart();
                void session.retryPage(id);
              }}
              onSkip={(id) => void session.skipPage(id)}
              onWriteSelf={(id) => void writeSelf(id)}
              onRetry={read}
              onOthers={onOthers}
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
          { label: t("paper.leave.delete"), variant: "soft", onChoose: () => void deletePages() },
          { label: t("paper.leave.back"), variant: "ghost", onChoose: () => setAsking(false) },
        ]}
      />
    </>
  );
}
