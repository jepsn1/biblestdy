import type { Note, PaperCheck, PaperReading } from "@biblestdy/shared";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { CircleQuestionMark } from "lucide-react";
import { Button } from "~/components/ui/button";
import { ScrollArea } from "~/components/ui/scroll-area";
import { announce } from "~/lib/announce";
import { lightTap } from "~/lib/native-touch";
import { cn, focusRing } from "~/lib/utils";
import "../locales/paper";
import { useAllNotes, useNoteActions } from "../reader/use-notes";
import { isLanding, landed, noteOnScreen, onReplaced, replaceAnswered, replacedBy } from "./arrivals";
import { CheckQuestion } from "./check-strip";
import { asksThePhoto, firstOpen, hardToRead, remarksPlace } from "./checks";
import type { NotePaperProps } from "./contracts";
import { detailsKey } from "./note-cache";
import { resumePaper, useOpenReadings, usePaperOffered } from "./open-paper";
import { useScan } from "./scan";
import { noteDetails } from "./paper-api";
import { AddedPill, PhonePill } from "./phone-pill";
import { PhotoViewer } from "./photo-viewer";
import { Ask } from "./sheet-parts";
import { useChecks } from "./use-checks";
import { useInsert } from "./use-insert";
import { useScanRequest } from "./use-scan-request";
import { useThumb } from "./use-photo";
import "./paper.css";

const NO_PHOTOS: NonNullable<Note["paper"]>["photos"] = [];

/** Under the note's About row: its photos, "See the page" and the checks, and
 * a page on its way into it. Renders nothing for a note without paper. */
export function NotePaper({ note, bridge, mobile, tight = false, compare, undecided, pillAt, onAsking }: NotePaperProps) {
  const { t } = useTranslation();
  const scan = useScan();
  const photos = note.paper?.photos ?? NO_PHOTOS;
  const readings = useOpenReadings();
  const offered = usePaperOffered() === true;
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => noteOnScreen(note.id), [note.id]);

  // Straight from the paper sheet: said, and the focus on its title (the
  // heading, not the field: a phone's keyboard stays down)
  const { fresh } = compare;
  const [arrived, setArrived] = useState(false);
  useEffect(() => {
    const landing = isLanding(note.id);
    if (!landing) return;
    setArrived(true);
    const panel = root.current?.closest("aside");
    const timer = window.setTimeout(() => {
      landed(note.id);
      lightTap();
      panel?.querySelector<HTMLElement>("[data-note-heading]")?.focus({ preventScroll: true });
    }, 150); // once the sheet has let go of the focus
    panel?.setAttribute("data-paper-arrived", "");
    return () => {
      window.clearTimeout(timer);
      panel?.removeAttribute("data-paper-arrived");
    };
  }, [note.id]);

  const { data: details } = useQuery({
    queryKey: detailsKey(note.id),
    queryFn: () => noteDetails(note.id),
    enabled: photos.length > 0 || (note.paper?.openChecks ?? 0) > 0,
  });
  const checks = useChecks(note, details, bridge);
  const asking = checks.open;
  useEffect(() => {
    onAsking(asking);
    return () => onAsking(false);
  }, [asking, onAsking]);
  // The next question starts at its top
  const card = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // (Braces: newer Chromium's scrollTo returns a promise, no cleanup)
    card.current?.scrollTo(0, 0);
  }, [checks.check?.id]);
  const insert = useInsert(note, bridge, readings, undecided);

  /** The viewer: opened from a photo, or with a check's question under it. */
  const [viewing, setViewing] = useState<{ pageId: string; asking: boolean } | null>(null);
  /** No room for the photo, the text and a question at once. */
  const small = mobile || tight;
  const photoOf = (check: PaperCheck | undefined) => photos.find((p) => p.id === check?.pageId);
  const checkPhoto = photoOf(checks.check);
  /** Beside the text already: nothing to open. */
  const inPane = !small && compare.open && checkPhoto?.id === (compare.pageId ?? photos[0]?.id);
  const seeCheck = checkPhoto && !inPane ? () => (small ? setViewing({ pageId: checkPhoto.id, asking: true }) : compare.show(checkPhoto.id)) : undefined;
  /** It was opened for a question: that is where the focus goes back to. */
  const asked = useRef(false);
  if (viewing) asked.current = viewing.asking;
  const viewed = viewing && photos.some((p) => p.id === viewing.pageId) ? viewing : null;
  /** Little room: a word is asked about under its photo; there already, it
   * stays while the questions have photos. */
  function showFor(check: PaperCheck | undefined, under = false) {
    const photo = small && (under || asksThePhoto(check)) ? photoOf(check) : undefined;
    setViewing(photo ? { pageId: photo.id, asking: true } : null);
  }
  const openChecked = details?.checks.filter((c) => !c.done) ?? [];
  function startChecks() {
    if (small) compare.hide(); // the question opens the photo itself
    checks.start();
    showFor(openChecked[firstOpen(openChecked)]);
  }
  const go = (to: number, under = false) => {
    checks.go(to);
    if (small) showFor(checks.checks[to], under);
  };

  const [seen, setSeen] = useState(false);
  const openChecks = openChecked.length;
  const place = remarksPlace({ asking, first: fresh || !!insert.inserted, seen, waits: tight && openChecks > 0 });
  const remarks = details && place ? [...details.leftOut.map((k) => t(`paper.leftOut.${k}`)), ...(details.renumbered ? [t("paper.renumbered")] : [])] : [];
  const [kept, setKept] = useState(false);
  const hard = !!details && fresh && !kept && offered && hardToRead(details, note.body);
  const first = useReplaced(note.id);
  const phone = useScanRequest(note.id, readings);
  const pending = readings.find((r) => r.id !== phone?.ask.id && r.target === "insert" && r.noteId === note.id && r.status !== "ready" && r.status !== "done" && r.pages.length > 0);

  const strips = checks.open || openChecks > 0 || remarks.length > 0 || hard || first.note || pending || insert.offered || (insert.inserted && !insert.inserted.phone);

  // A phone's photo takes this row's place: the focus comes back with it
  const see = useRef<HTMLButtonElement>(null);
  const start = useRef<HTMLButtonElement>(null);
  const toRow = () => start.current ?? see.current;
  const toRowSoon = () => void window.setTimeout(() => toRow()?.focus({ preventScroll: true }), 0);
  // The questions put away: back to what asks them, or else shows the page
  const wasAsking = useRef(asking);
  useEffect(() => {
    if (wasAsking.current && !asking) toRowSoon();
    wasAsking.current = asking;
  });
  // Said, not made a live region: its buttons would be read out with it
  const inserted = insert.inserted?.undo;
  useEffect(() => {
    if (inserted !== undefined) announce([t("paper.note.inserted"), ...(inserted ? [t("paper.note.insertedUndo")] : [])].join(". "));
  }, [inserted, t]);
  const wasOpen = useRef(compare.open);
  useEffect(() => {
    const closed = wasOpen.current && !compare.open;
    wasOpen.current = compare.open;
    if (closed && mobile && (!document.activeElement || document.activeElement === document.body)) see.current?.focus({ preventScroll: true });
  }, [compare.open, mobile]);

  const lines = remarks.length > 0 && (
    <ul className="min-w-0 grow text-phone text-muted-foreground">
      {remarks.map((r) => (
        <li key={r}>{r}</li>
      ))}
    </ul>
  );
  return (
    <div ref={root} data-note-paper="" className={cn(photos.length || strips ? "flex flex-col gap-2 pb-1.5 @min-[42rem]:contents" : "hidden")}>
      {/* One row: the photos, the way to see them, and what to check */}
      {!(small && asking) && (
        <div className="flex flex-auto flex-wrap items-center gap-2 empty:hidden">
          {photos.length > 0 && (
            <>
              {/* Large text: the words have the row; "See the page" shows it */}
              {!tight && (
                <Thumb
                  photo={photos[0]!}
                  count={photos.length}
                  label={t("paper.note.openPhoto", { n: 1, total: photos.length })}
                  settle={arrived}
                  onOpen={() => setViewing({ pageId: photos[0]!.id, asking: false })}
                />
              )}
              <Button ref={see} variant="soft" size="touch" className={cn(tight && "px-3")} aria-expanded={compare.open} onClick={() => (compare.open ? compare.hide() : compare.show())}>
                {t(compare.open ? "paper.note.hide" : "paper.note.see")}
              </Button>
            </>
          )}
          {openChecks > 0 && !checks.open && (
            <Button
              ref={start}
              variant="soft"
              size="touch"
              data-check-start=""
              className={cn(tight && "px-3")}
              aria-label={tight ? t("paper.check.start", { count: openChecks }) : undefined}
              onClick={startChecks}
            >
              {!tight && <CircleQuestionMark aria-hidden className="text-paper-accent" />}
              {tight ? t("paper.check.startShort", { count: openChecks }) : t("paper.check.start", { count: openChecks })}
            </Button>
          )}
          {lines && place === "row" && (
            <div className="flex min-w-0 flex-1 basis-72 items-center gap-x-2">
              {lines}
              <Button variant="ghost" size="touch" className="px-3" onClick={() => setSeen(true)}>
                {t("paper.ok")}
              </Button>
            </div>
          )}
        </div>
      )}

      {pending && <PendingPage reading={pending} />}
      {insert.offered && <InsertOffer failed={insert.offered.failed} ready={bridge !== null} onInsert={insert.insert} onDiscard={insert.discard} />}
      {pillAt && phone && <PhonePill at={pillAt} ask={phone.ask} pill={phone.pill} blank={!note.title?.trim() && !note.body.trim()} />}
      {pillAt && !phone && insert.inserted?.phone && <AddedPill at={pillAt} undo={insert.inserted.undo} onUndo={insert.undo} onClose={insert.dismiss} />}
      {insert.inserted && !insert.inserted.phone && (
        <Strip text={t("paper.note.inserted")}>
          {insert.inserted.undo && (
            <Button variant="soft" size="touch" onClick={insert.undo}>
              {t("paper.note.undo")}
            </Button>
          )}
          <Button variant="ghost" size="touch" onClick={insert.dismiss}>
            {t("paper.note.dismiss")}
          </Button>
        </Strip>
      )}
      {hard && (
        <Strip text={t("paper.hard")}>
          {/* A note of its own: this one, and what was written in it, stays
              until the person says otherwise there */}
          <Button variant="soft" size="touch" onClick={() => scan({ target: "new", replaces: note.id, ...(note.about && { place: note.about }) })}>
            {t("paper.takeAgain")}
          </Button>
          <Button
            variant="ghost"
            size="touch"
            onClick={() => {
              setKept(true);
              toRowSoon();
            }}
          >
            {t("paper.keepIt")}
          </Button>
        </Strip>
      )}
      {first.note && (
        <Strip text={t("paper.replaces.said")}>
          <Button
            variant="soft"
            size="touch"
            onClick={() => {
              first.remove();
              toRowSoon();
            }}
          >
            {t("paper.replaces.remove")}
          </Button>
          <Button
            variant="ghost"
            size="touch"
            onClick={() => {
              first.keep();
              toRowSoon();
            }}
          >
            {t("paper.replaces.keep")}
          </Button>
        </Strip>
      )}

      {checks.open && !viewed?.asking && (
        <section aria-label={t("paper.check.label")} data-paper-checks="" className="mt-1 mb-0.5 surface-card @min-[42rem]:basis-full">
          {/* Never more than the text it asks about can spare (large text) */}
          <ScrollArea viewportRef={card} viewportClassName="max-h-[45dvh]">
            <div className="flex flex-col gap-1 px-[20px] pt-3 pb-2">
              <CheckQuestion checks={{ ...checks, go }} mobile={mobile} onSeePage={seeCheck} onDone={checks.close} />
              {lines}
            </div>
          </ScrollArea>
        </section>
      )}

      <PhotoViewer
        noteId={note.id}
        photos={photos}
        pageId={viewed?.pageId ?? null}
        mobile={mobile}
        onShow={(pageId) => setViewing((v) => ({ pageId, asking: v?.asking ?? false }))}
        onClose={() => {
          if (checks.asking === "word") checks.giveWord(); // not asked again beside the text
          setViewing(null);
        }}
        returnFocus={() => (asked.current ? (root.current?.querySelector<HTMLElement>("[data-check-question]") ?? toRow()) : null)}
      >
        {viewed?.asking && checks.open && (
          <CheckQuestion
            checks={{
              ...checks,
              // The note's own picker opens beside the note, not over the photo
              answer: (a) => {
                if (a.kind === "otherBook" || a.kind === "pickBook") setViewing(null);
                checks.answer(a);
              },
              go: (to) => go(to, true),
            }}
            mobile={mobile}
            underPhoto
            onDone={() => {
              setViewing(null);
              checks.close();
            }}
          />
        )}
      </PhotoViewer>
    </div>
  );
}

/** The note whose page this one is a better photo of, while it still exists
 * and nobody has said what becomes of it. */
function useReplaced(noteId: string) {
  const first = useSyncExternalStore(onReplaced, () => replacedBy(noteId), () => null);
  const note = useAllNotes(first !== null).find((n) => n.id === first);
  const actions = useNoteActions();
  const answer = () => replaceAnswered(noteId);
  return {
    note,
    keep: answer,
    /** With Undo, and kept in Recently deleted like any other. */
    remove: () => {
      answer();
      if (note) void actions.remove(note.id);
    },
  };
}

/** The first photo, and how many there are; the viewer has them all. */
function Thumb({ photo, count, label, settle, onOpen }: { photo: { id: string }; count: number; label: string; settle: boolean; onOpen: () => void }) {
  const url = useThumb(photo.id);
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onOpen}
      className={cn("relative block size-[48px] shrink-0 overflow-hidden rounded-chip bg-wash-fill shadow-rest answers-depth hover:shadow-lift active:shadow-press", settle && "paper-settle", focusRing)}
    >
      {url && <img src={url} alt="" draggable={false} className="size-full object-cover object-top" />}
      {count > 1 && (
        <span aria-hidden className="absolute right-0 bottom-0 rounded-tl-chip bg-raised px-1.5 text-control leading-tight font-medium tabular-nums">
          {count}
        </span>
      )}
    </button>
  );
}

/** A line about a page, with what can be done. */
function Strip({ text, children }: { text: ReactNode; children?: ReactNode }) {
  return (
    <div className="note-strip @min-[42rem]:basis-full">
      <p className="min-w-0 flex-1 basis-28 text-phone font-medium text-foreground">{text}</p>
      {children}
    </div>
  );
}

/** Pages for this note that aren't read yet; the sheet knows more. */
function PendingPage({ reading }: { reading: PaperReading }) {
  const { t } = useTranslation();
  const text = reading.status === "reading" ? "paper.note.adding" : reading.status === "attention" ? "paper.help" : "paper.note.waiting";
  return (
    <Strip text={t(text)}>
      <Button variant="soft" size="touch" onClick={() => resumePaper(reading)}>
        {t("paper.see")}
      </Button>
    </Strip>
  );
}

/** A page that got ready while the note was closed. */
function InsertOffer({ failed, ready, onInsert, onDiscard }: { failed: boolean; ready: boolean; onInsert: () => void; onDiscard: () => Promise<boolean> }) {
  const { t } = useTranslation();
  const id = useId();
  const [asking, setAsking] = useState(false);
  const [stuck, setStuck] = useState(false);
  return (
    <>
      <Strip text={<span id={id}>{t("paper.ready")}</span>}>
        <Button variant="paper" size="touch" disabled={!ready} aria-describedby={id} onClick={onInsert}>
          {t("paper.note.insert")}
        </Button>
        <Button variant="ghost" size="touch" aria-describedby={id} onClick={() => setAsking(true)}>
          {t("paper.note.discard")}
        </Button>
        <p role="alert" className="w-full text-phone text-destructive empty:hidden">
          {failed ? t("paper.note.insertFailed") : stuck ? t("paper.check.failed") : ""}
        </p>
      </Strip>
      <Ask
        open={asking}
        title={t("paper.note.discardAsk")}
        body={t("paper.note.discardBody")}
        onClose={() => setAsking(false)}
        choices={[
          {
            label: t("paper.note.discard"),
            variant: "destructive",
            onChoose: () => {
              setAsking(false);
              void onDiscard().then((gone) => setStuck(!gone));
            },
          },
          { label: t("paper.note.keep"), onChoose: () => setAsking(false) },
        ]}
      />
    </>
  );
}
