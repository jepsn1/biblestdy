import type { Note, PaperReading } from "@biblestdy/shared";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { FileText } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "~/components/ui/button";
import { lightTap } from "~/lib/native-touch";
import { postNotice } from "~/lib/notices";
import { cn, focusRing } from "~/lib/utils";
import "../locales/paper";
import { isLanding, landed, noteOnScreen } from "./arrivals";
import { CheckQuestion } from "./check-strip";
import { hardToRead } from "./checks";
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
export function NotePaper({ note, bridge, mobile, compare, onAsking }: NotePaperProps) {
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
    if (!landing && !fresh) return;
    setArrived(landing);
    const panel = root.current?.closest("aside");
    const timer = window.setTimeout(() => {
      if (fresh) postNotice("note", { kind: "info", message: t("paper.note.saved"), ms: 20_000 });
      if (!landing) return;
      landed(note.id);
      lightTap();
      panel?.querySelector<HTMLElement>("[data-note-heading]")?.focus({ preventScroll: true });
    }, 150); // once the sheet has let go of the focus
    if (landing) panel?.setAttribute("data-paper-arrived", "");
    return () => {
      window.clearTimeout(timer);
      panel?.removeAttribute("data-paper-arrived");
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per opened note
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
  function startChecks() {
    if (mobile) compare.hide(); // the question opens the photo itself
    checks.start();
  }
  const insert = useInsert(note, bridge, readings);

  /** The viewer: opened from a photo, or with a check's question under it. */
  const [viewing, setViewing] = useState<{ pageId: string; asking: boolean } | null>(null);
  const checkPhoto = checks.check && photos.find((p) => p.id === checks.check!.pageId);
  const seeCheck = checkPhoto && (() => (mobile ? setViewing({ pageId: checkPhoto.id, asking: true }) : compare.show(checkPhoto.id)));
  const viewed = viewing && photos.some((p) => p.id === viewing.pageId) ? viewing : null;

  const [seen, setSeen] = useState(false);
  const openChecks = details?.checks.filter((c) => !c.done).length ?? 0;
  const said = details && !seen && (openChecks > 0 || fresh || insert.inserted) ? details : null;
  const remarks = said ? [...said.leftOut.map((k) => t(`paper.leftOut.${k}`)), ...(said.renumbered ? [t("paper.renumbered")] : [])] : [];
  const hard = !!said && fresh && offered && hardToRead(said, note.body);
  const pending = readings.find((r) => r.target === "insert" && r.noteId === note.id && r.status !== "ready" && r.status !== "done" && r.pages.length > 0);

  const strips = checks.open || openChecks > 0 || remarks.length > 0 || hard || pending || insert.offered || insert.inserted;
  return (
    <div ref={root} data-note-paper="" className={cn("flex flex-col gap-2 px-3 pb-2", !photos.length && !strips && "hidden")}>
      {photos.length > 0 && !(mobile && asking) && (
        <div className="flex flex-wrap items-center gap-2">
          {photos.map((p, i) => (
            <Thumb
              key={p.id}
              photo={p}
              label={t("paper.note.openPhoto", { n: i + 1, total: photos.length })}
              settle={arrived}
              onOpen={() => setViewing({ pageId: p.id, asking: false })}
            />
          ))}
          <Button
            variant="outline"
            size="touch"
            aria-expanded={compare.open}
            className={cn(mobile && "min-w-[9rem] flex-1")}
            onClick={() => (compare.open ? compare.hide() : compare.show())}
          >
            <FileText aria-hidden />
            {t(compare.open ? "paper.note.hide" : "paper.note.see")}
          </Button>
        </div>
      )}

      {pending && <PendingPage reading={pending} />}
      {insert.offered && <InsertOffer failed={insert.offered.failed} ready={bridge !== null} onInsert={insert.insert} onDiscard={insert.discard} />}
      <div role="status">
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

      {(checks.open || openChecks > 0 || remarks.length > 0 || hard) && (
        <section aria-label={t("paper.check.label")} data-paper-checks="" className="flex flex-col gap-2 rounded-lg border border-paper-accent/45 bg-card px-3 py-2">
          {hard && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <p className="min-w-0 flex-1 basis-52 text-phone">{t("paper.hard")}</p>
              <Button variant="outline" size="touch" onClick={() => openPaper({ target: "insert", noteId: note.id })}>
                {t("paper.takeAgain")}
              </Button>
            </div>
          )}
          {checks.open && !viewed?.asking ? (
            <CheckQuestion checks={checks} mobile={mobile} onSeePage={seeCheck} onDone={checks.close} />
          ) : openChecks > 0 ? (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <p className="min-w-0 flex-1 basis-40 text-phone font-medium">{t("paper.check.count", { count: openChecks })}</p>
              <Button variant="outline" size="touch" onClick={startChecks}>
                {t("paper.check.start")}
              </Button>
            </div>
          ) : null}
          {remarks.length > 0 && !checks.open && (
            <div className="flex flex-wrap items-end gap-x-3 gap-y-2">
              <ul className="min-w-0 flex-1 basis-52 text-phone text-muted-foreground">
                {remarks.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
              {openChecks === 0 && (
                <Button variant="ghost" size="touch" onClick={() => setSeen(true)}>
                  {t("paper.ok")}
                </Button>
              )}
            </div>
          )}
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

function Thumb({ photo, label, settle, onOpen }: { photo: { id: string }; label: string; settle: boolean; onOpen: () => void }) {
  const { url } = usePhoto(photo.id);
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onOpen}
      className={cn("block size-[64px] shrink-0 overflow-hidden rounded-md border border-border bg-muted", settle && "paper-settle", focusRing)}
    >
      {url && <img src={url} alt="" draggable={false} className="size-full object-cover object-top" />}
    </button>
  );
}

/** A line about a page, with what can be done. */
function Strip({ text, children }: { text: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex min-h-[48px] flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-paper-accent/45 bg-card px-3 py-1.5">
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
