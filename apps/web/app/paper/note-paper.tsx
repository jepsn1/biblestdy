import type { Note, PaperReading } from "@biblestdy/shared";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "~/components/ui/button";
import { ScrollArea } from "~/components/ui/scroll-area";
import { lightTap } from "~/lib/native-touch";
import { cn, focusRing } from "~/lib/utils";
import "../locales/paper";
import { isLanding, landed, noteOnScreen } from "./arrivals";
import { CheckQuestion } from "./check-strip";
import { hardToRead, remarksPlace } from "./checks";
import type { NotePaperProps } from "./contracts";
import { detailsKey } from "./note-cache";
import { openPaper, resumePaper, useOpenReadings, usePaperOffered } from "./open-paper";
import { noteDetails } from "./paper-api";
import { PhotoViewer } from "./photo-viewer";
import { Ask } from "./sheet-parts";
import { useChecks } from "./use-checks";
import { useInsert } from "./use-insert";
import { usePhoto } from "./use-photo";
import "./paper.css";

const NO_PHOTOS: NonNullable<Note["paper"]>["photos"] = [];

/** Under the note's About row: its photos, "See the page" and the checks, and
 * a page on its way into it. Renders nothing for a note without paper. */
export function NotePaper({ note, bridge, mobile, tight = false, compare, undecided, onAsking }: NotePaperProps) {
  const { t } = useTranslation();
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
  function startChecks() {
    if (mobile) compare.hide(); // the question opens the photo itself
    checks.start();
  }
  const insert = useInsert(note, bridge, readings, undecided);

  /** The viewer: opened from a photo, or with a check's question under it. */
  const [viewing, setViewing] = useState<{ pageId: string; asking: boolean } | null>(null);
  const checkPhoto = checks.check && photos.find((p) => p.id === checks.check!.pageId);
  const seeCheck = checkPhoto && (() => (mobile ? setViewing({ pageId: checkPhoto.id, asking: true }) : compare.show(checkPhoto.id)));
  const viewed = viewing && photos.some((p) => p.id === viewing.pageId) ? viewing : null;

  const [seen, setSeen] = useState(false);
  const openChecks = details?.checks.filter((c) => !c.done).length ?? 0;
  const place = remarksPlace({ asking, first: fresh || !!insert.inserted, seen });
  const remarks = details && place ? [...details.leftOut.map((k) => t(`paper.leftOut.${k}`)), ...(details.renumbered ? [t("paper.renumbered")] : [])] : [];
  const hard = !!details && fresh && !seen && offered && hardToRead(details, note.body);
  const pending = readings.find((r) => r.target === "insert" && r.noteId === note.id && r.status !== "ready" && r.status !== "done" && r.pages.length > 0);

  const strips = checks.open || openChecks > 0 || remarks.length > 0 || hard || pending || insert.offered || insert.inserted;

  // A phone's photo takes this row's place: the focus comes back with it
  const see = useRef<HTMLButtonElement>(null);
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
      {!(mobile && asking) && (
        <Row sideways={tight}>
          {photos.length > 0 && (
            <>
              <Thumb
                photo={photos[0]!}
                count={photos.length}
                label={t("paper.note.openPhoto", { n: 1, total: photos.length })}
                settle={arrived}
                onOpen={() => setViewing({ pageId: photos[0]!.id, asking: false })}
              />
              <Button ref={see} variant="outline" size="touch" aria-expanded={compare.open} onClick={() => (compare.open ? compare.hide() : compare.show())}>
                {t(compare.open ? "paper.note.hide" : "paper.note.see")}
              </Button>
            </>
          )}
          {openChecks > 0 && !checks.open && (
            <Button variant="outline" size="touch" className="border-paper-accent/60 dark:border-paper-accent/60" onClick={startChecks}>
              {t("paper.check.start", { count: openChecks })}
            </Button>
          )}
          {lines && place === "row" && (
            <div className="flex min-w-0 flex-1 basis-72 items-center in-data-sideways:basis-auto in-data-sideways:shrink-0 gap-x-2">
              {lines}
              <Button variant="ghost" size="touch" className="px-3" onClick={() => setSeen(true)}>
                {t("paper.ok")}
              </Button>
            </div>
          )}
        </Row>
      )}

      {pending && <PendingPage reading={pending} />}
      {insert.offered && <InsertOffer failed={insert.offered.failed} ready={bridge !== null} onInsert={insert.insert} onDiscard={insert.discard} />}
      <div role="status" className="empty:hidden @min-[42rem]:basis-full">
        {insert.inserted && (
          <Strip text={t("paper.note.inserted")}>
            {insert.inserted.undo && (
              <Button variant="outline" size="touch" onClick={insert.undo}>
                {t("paper.note.undo")}
              </Button>
            )}
            <Button variant="ghost" size="touch" onClick={insert.dismiss}>
              {t("paper.note.dismiss")}
            </Button>
          </Strip>
        )}
      </div>
      {hard && (
        <Strip text={t("paper.hard")}>
          <Button variant="outline" size="touch" onClick={() => openPaper({ target: "insert", noteId: note.id })}>
            {t("paper.takeAgain")}
          </Button>
        </Strip>
      )}

      {checks.open && !viewed?.asking && (
        <section aria-label={t("paper.check.label")} data-paper-checks="" className="mb-0.5 rounded-lg border border-paper-accent/45 bg-card @min-[42rem]:basis-full">
          {/* Never more than the text it asks about can spare (large text) */}
          <ScrollArea viewportRef={card} viewportClassName="max-h-[45dvh]">
            <div className="flex flex-col gap-1 px-3 pt-2 pb-1">
              <CheckQuestion checks={checks} mobile={mobile} onSeePage={seeCheck} onDone={checks.close} />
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
        onClose={() => setViewing(null)}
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
              go: (to) => {
                checks.go(to);
                const next = checks.checks[to]?.pageId;
                if (next && photos.some((p) => p.id === next)) setViewing({ pageId: next, asking: true });
              },
            }}
            mobile={mobile}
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

/** The photo's row; `sideways` keeps it one line, scrolled across. */
function Row({ sideways, children }: { sideways: boolean; children: ReactNode }) {
  if (!sideways) return <div className="flex flex-auto flex-wrap items-center gap-2 empty:hidden">{children}</div>;
  return (
    <ScrollArea orientation="horizontal" className="-mx-3" viewportClassName="overscroll-x-contain">
      <div data-sideways="" className="flex w-max items-center gap-2 px-3 py-0.5">
        {children}
      </div>
    </ScrollArea>
  );
}

/** The first photo, and how many there are; the viewer has them all. */
function Thumb({ photo, count, label, settle, onOpen }: { photo: { id: string }; count: number; label: string; settle: boolean; onOpen: () => void }) {
  const { url } = usePhoto(photo.id);
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onOpen}
      className={cn("relative block size-[48px] shrink-0 overflow-hidden rounded-md border border-border bg-muted", settle && "paper-settle", focusRing)}
    >
      {url && <img src={url} alt="" draggable={false} className="size-full object-cover object-top" />}
      {count > 1 && (
        <span aria-hidden className="absolute right-0 bottom-0 rounded-tl-md bg-background/90 px-1.5 text-control leading-tight font-medium tabular-nums">
          {count}
        </span>
      )}
    </button>
  );
}

/** A line about a page, with what can be done. */
function Strip({ text, children }: { text: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex min-h-[48px] flex-wrap items-center gap-x-3 gap-y-2 @min-[42rem]:basis-full rounded-lg border border-paper-accent/45 bg-card px-3 py-1.5">
      <p className="min-w-0 flex-1 basis-28 text-phone font-medium">{text}</p>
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
      <Button variant="outline" size="touch" onClick={() => resumePaper(reading)}>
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
