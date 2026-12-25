import { Check } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "~/components/ui/button";
import { ScrollArea } from "~/components/ui/scroll-area";
import { PagePhoto, ProblemNote, SheetTitle } from "./sheet-parts";
import { canSkip, readingNow, type SheetPage, type SheetState } from "./sheet-state";

/** When "a little longer" is said: most pages are done by then. */
const SLOW_MS = 15_000;

/** The pages are being read: the photo, and which page it has come to. */
export function ReadingView({
  state,
  done = false,
  onMeanwhile,
  onCancel,
}: {
  state: SheetState;
  /** Read; the note is about to open. */
  done?: boolean;
  onMeanwhile: () => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const { page, n, total } = readingNow(state);
  const shape = page?.width && page.height ? page.width / page.height : 0.75;
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setSlow(true), SLOW_MS);
    return () => window.clearTimeout(timer);
  }, []);
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-[160px] flex-1 p-5">
        <div className="[container-type:size] flex size-full items-center justify-center">
          {page && (
            // Exactly the photo's own box, for the band to stay on it
            <div
              className="relative overflow-hidden rounded-md"
              style={{ aspectRatio: shape, width: `min(100cqw, calc(100cqh * ${shape}))` }}
            >
              <PagePhoto key={page.id} page={page} alt={t("paper.note.photo", { n, total })} />
              {!done && <span aria-hidden className="paper-band" />}
            </div>
          )}
        </div>
      </div>
      <ScrollArea className="shrink-0" viewportClassName="max-h-[45dvh]">
        <div className="mx-auto flex max-w-[34rem] flex-col gap-4 px-5 pb-[max(1.25rem,var(--corner-bottom))]">
          <div className="text-center">
            <SheetTitle>
              <span role="status">{done ? t("paper.reading.finishing") : t("paper.reading.now", { n, total })}</span>
            </SheetTitle>
            <p role="status" className="min-h-6 text-phone text-muted-foreground">
              {slow && !done ? t("paper.reading.slow") : ""}
            </p>
          </div>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,10rem),1fr))] gap-3">
            <Button variant="outline" size="xl" disabled={done} onClick={onMeanwhile}>
              {t("paper.reading.meanwhile")}
            </Button>
            <Button variant="ghost" size="xl" disabled={done || state.busy} onClick={onCancel}>
              {t("paper.reading.cancel")}
            </Button>
          </div>
        </div>
      </ScrollArea>
    </div>
  );
}

const TROUBLE = {
  unreadable: "unreadable",
  blank: "unreadable",
  too_long: "too_long",
  refused: "refused",
  not_notes: "not_notes",
  service: "service",
  interrupted: "service",
  unavailable: "wait",
  budget: "wait",
} as const;

/** Some pages couldn't be read: what is wrong with each, and the ways on. */
export function TroubleView({
  state,
  pagesLeft,
  canTake,
  onRetake,
  onRetryPage,
  onSkip,
  onWriteSelf,
  onRetry,
  onOthers,
}: {
  state: SheetState;
  pagesLeft: number;
  /** Photos can be taken or chosen here. */
  canTake: boolean;
  onRetake: (pageId: string) => void;
  onRetryPage: (pageId: string) => void;
  onSkip: (pageId: string) => void;
  onWriteSelf: (pageId: string) => void;
  /** Asks again for what the problem stopped. */
  onRetry: () => void;
  onOthers: () => void;
}) {
  const { t } = useTranslation();
  return (
    <ScrollArea className="min-h-0 flex-1">
      <div className="mx-auto flex max-w-[44rem] flex-col gap-5 px-5 pt-2 pb-[max(1.25rem,var(--corner-bottom))]">
        <SheetTitle>{t("paper.trouble.title")}</SheetTitle>
        <ProblemNote problem={state.problem} pagesLeft={pagesLeft} onRetry={onRetry} onOthers={onOthers} />
        <ul className="flex flex-col gap-4">
          {state.pages.map((page, i) => (
            <li key={page.id} className="flex flex-col gap-4 rounded-xl border border-border p-4 sm:flex-row">
              <TroublePage page={page} n={i + 1} total={state.pages.length} />
              {page.state === "failed" && (
                <div className="flex min-w-0 flex-1 flex-col gap-3">
                  <p className="text-reading text-pretty">{t(`paper.trouble.${TROUBLE[page.errorCode ?? "service"]}`, { n: i + 1 })}</p>
                  <div className="flex flex-wrap gap-2">
                    <Retakes code={page.errorCode} canTake={canTake} busy={state.busy} onRetake={() => onRetake(page.id)} onRetry={() => onRetryPage(page.id)} />
                    {canSkip(state, page.id) && (
                      <Button variant="outline" size="touch" disabled={state.busy} onClick={() => onSkip(page.id)}>
                        {t("paper.trouble.skip", { n: i + 1 })}
                      </Button>
                    )}
                    {page.errorCode !== "too_long" && (
                      <Button variant="ghost" size="touch" disabled={state.busy} onClick={() => onWriteSelf(page.id)}>
                        {t("paper.trouble.self")}
                      </Button>
                    )}
                  </div>
                </div>
              )}
              {page.state !== "failed" && (
                <p className="flex items-center gap-2 text-phone text-muted-foreground">
                  {page.state === "read" && <Check aria-hidden className="size-5 shrink-0" />}
                  {page.state === "read"
                    ? t("paper.trouble.done", { n: i + 1 })
                    : page.state === "skipped"
                      ? t("paper.trouble.skipped", { n: i + 1 })
                      : t("paper.tray.sending")}
                </p>
              )}
            </li>
          ))}
        </ul>
        {!canTake && <p className="text-phone text-pretty text-muted-foreground">{t("notesHome.elsewhere")}</p>}
      </div>
    </ScrollArea>
  );
}

function TroublePage({ page, n, total }: { page: SheetPage; n: number; total: number }) {
  const { t } = useTranslation();
  const small = page.state !== "failed";
  return (
    <div className={small ? "h-[72px] w-[56px] shrink-0" : "h-[220px] w-full shrink-0 sm:w-[165px]"}>
      <PagePhoto page={page} alt={t("paper.note.photo", { n, total })} />
    </div>
  );
}

/** What may help first: a better photo when the photo is the trouble, asking
 * again when it isn't. */
function Retakes({ code, canTake, busy, onRetake, onRetry }: { code: SheetPage["errorCode"]; canTake: boolean; busy: boolean; onRetake: () => void; onRetry: () => void }) {
  const { t } = useTranslation();
  const photo = canTake && (code === "unreadable" || code === "blank" || code === "too_long" || code === "not_notes");
  const again = code !== "too_long" && code !== "refused" && code !== "not_notes";
  return (
    <>
      {photo && (
        <Button variant="paper" size="touch" disabled={busy} onClick={onRetake}>
          {t("paper.tray.retake")}
        </Button>
      )}
      {again && (
        <Button variant={photo ? "outline" : "paper"} size="touch" disabled={busy} onClick={onRetry}>
          {t("paper.trouble.retry")}
        </Button>
      )}
    </>
  );
}
