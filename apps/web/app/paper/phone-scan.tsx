import { TROUBLE } from "./sheet-state";
import { PAPER_MAX_PAGES } from "@biblestdy/shared";
import { useQueryClient } from "@tanstack/react-query";
import { Check, Plus, RotateCw, ScanText, Trash2 } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode, type Ref } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "~/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "~/components/ui/dialog";
import { ScrollArea } from "~/components/ui/scroll-area";
import { lightTap } from "~/lib/native-touch";
import { scrollWithin } from "~/lib/scroll-within";
import { cn, focusRing } from "~/lib/utils";
import { PaperDrawing } from "../notes/paper-drawing";
import { useHideTabBar } from "../tabs/bar-state";
import { usePaperStatus } from "./open-paper";
import { TurnOnPush } from "./phone-push";
import type { PhoneScan, PhoneScanSnapshot } from "./phone-scan-state";
import { Ask, NOTICE, PagePhoto, PageSheet, useProblemLine } from "./sheet-parts";
import { forgetPhoto } from "./use-photo";
import "../locales/paper";
import "../locales/phone-scan";
import "./paper.css";

/**
 * A computer asked for pages: one full-screen view that takes them and sends
 * them there. Scan, Send, Done stand in the same place at the foot; what is
 * above changes. It says nothing of the note: that is open on the computer.
 */
export function PhoneScanView({
  scan,
  open,
  onClose,
  onClosed,
}: {
  scan: PhoneScan;
  open: boolean;
  onClose: () => void;
  onClosed: () => void;
}) {
  const { t } = useTranslation();
  const state = useSyncExternalStore(scan.subscribe, scan.getState, scan.getState);
  const { view, count } = state;
  const box = useRef<HTMLDivElement>(null);
  const [asking, setAsking] = useState(false);
  useHideTabBar(open);

  // What the focus was on is gone when the view changes; its heading is read out.
  // "Sending…" is the button's own word: the page stays as it was
  const step = view === "sending" ? "pages" : view;
  const shown = useRef(step);
  useEffect(() => {
    if (shown.current === step) return;
    shown.current = step;
    box.current?.querySelector<HTMLElement>("[data-sheet-title]")?.focus({ preventScroll: true });
    if (step === "sent") lightTap();
  }, [step]);
  // Sent, or no longer wanted, from elsewhere: nothing left to ask about
  if (asking && view !== "pages") setAsking(false);

  const requestClose = () => (scan.unsent() ? setAsking(true) : onClose());
  return (
    <>
      <Dialog open={open} onOpenChange={(o) => !o && requestClose()} onOpenChangeComplete={(o) => !o && onClosed()}>
        <DialogContent
          ref={box}
          variant="screen"
          showCloseButton={false}
          aria-describedby={undefined}
          initialFocus={() => box.current?.querySelector<HTMLElement>("[data-sheet-title]") ?? true}
          data-phone-scan={view}
          className="flex flex-col overflow-hidden bg-page pt-(--safe-top) pr-(--safe-right) pl-(--safe-left)"
        >
          <header className="edge-above flex min-h-14 shrink-0 items-center justify-end py-1 pr-[8px]">
            {/* Where the one button at the foot closes it, that is enough */}
            {view !== "sent" && view !== "over" && !onlyClose(state) && (
              <Button variant="ghost" size="touch" className="px-[16px]" onClick={requestClose}>
                {t("phoneScan.close")}
              </Button>
            )}
          </header>
          {view === "start" ? (
            <Start scan={scan} />
          ) : view === "pages" || view === "sending" ? (
            <Pages scan={scan} state={state} />
          ) : view === "sent" ? (
            <Sent state={state} onClose={onClose} />
          ) : view === "retake" ? (
            <Retake scan={scan} state={state} onClose={onClose} />
          ) : (
            <Over onClose={onClose} />
          )}
        </DialogContent>
      </Dialog>
      <Ask
        open={open && asking}
        title={t("phoneScan.leave", { count })}
        onClose={() => setAsking(false)}
        choices={[
          {
            label: t("phoneScan.leaveSend"),
            variant: "paper",
            onChoose: () => {
              setAsking(false);
              void scan.send();
            },
          },
          {
            label: t("phoneScan.leaveDelete"),
            onChoose: () => {
              setAsking(false);
              void scan.deletePages().then((gone) => gone && onClose());
            },
          },
          { label: t("phoneScan.leaveBack"), variant: "ghost", onChoose: () => setAsking(false) },
        ]}
      />
    </>
  );
}

/** A page the reader wouldn't take: nothing to scan again. */
const onlyClose = ({ failed }: PhoneScanSnapshot) => failed?.errorCode === "refused";

function Title({ children, ref }: { children: ReactNode; ref?: Ref<HTMLHeadingElement> }) {
  return (
    <DialogTitle ref={ref} tabIndex={-1} data-sheet-title="" className="outline-none">
      {children}
    </DialogTitle>
  );
}

/** What it says and shows; as tall as the room there is, scrolling when that is less. */
function Body({ children }: { children: ReactNode }) {
  return (
    <ScrollArea className="min-h-0 flex-1">
      <div className="@container mx-auto flex min-h-full max-w-[34rem] flex-col px-[20px] pt-2 pb-3">{children}</div>
    </ScrollArea>
  );
}

/** The buttons, where the thumb is, on every step. */
function Foot({ children }: { children: ReactNode }) {
  return (
    <div className="edge-below relative z-10 shrink-0 pt-3 pb-[max(1.25rem,var(--corner-bottom))]">
      <div className="@container mx-auto flex max-w-[34rem] flex-col gap-3 px-[20px]">{children}</div>
    </div>
  );
}

function Start({ scan }: { scan: PhoneScan }) {
  const { t } = useTranslation();
  const { sheet } = scan.getState();
  const heading = useRef<HTMLHeadingElement>(null);
  return (
    <>
      <ScrollArea className="min-h-0 flex-1">
        <div className="mx-auto flex min-h-full max-w-[34rem] flex-col gap-6 pt-2">
          <div className="flex flex-col gap-1 px-[20px]">
            <Title ref={heading}>{t("phoneScan.title")}</Title>
            <p className="text-reading text-pretty text-muted-foreground">{t("phoneScan.goes", { max: PAPER_MAX_PAGES })}</p>
          </div>
          <TurnOnPush card className="mx-[20px]" onAnswered={() => heading.current?.focus({ preventScroll: true })} />
          {/* What is to be scanned, cut off by the foot. Without room for it
              (large text): none, it is pushed out */}
          <div aria-hidden className="pointer-events-none relative min-h-0 flex-1 overflow-hidden">
            <PaperDrawing className="absolute top-[max(16px,100%-19rem,(180px-100%)*99)] left-1/2 -translate-x-1/2 [--w:min(22rem,88vw)]" />
          </div>
        </div>
      </ScrollArea>
      <Foot>
        <Problem scan={scan} problem={sheet.problem} />
        <Button variant="paper" size="xl" onClick={scan.scan}>
          <ScanText aria-hidden />
          {t("phoneScan.scan")}
        </Button>
      </Foot>
    </>
  );
}

function Pages({ scan, state }: { scan: PhoneScan; state: PhoneScanSnapshot }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const { sheet, count, halved } = state;
  const { pages } = sheet;
  const at = Math.max(0, pages.findIndex((p) => p.id === sheet.shown));
  const page = pages[at]!;
  const total = pages.length;
  const sending = state.view === "sending";
  const working = page.upload === "preparing";
  // At large text the tools are scrolled to: a new page is what to look at
  const picture = useRef<HTMLDivElement>(null);
  const shown = useRef(page.id);
  useEffect(() => {
    if (shown.current === page.id) return;
    shown.current = page.id;
    scrollWithin(picture.current, "nearest");
  }, [page.id]);
  const [removing, setRemoving] = useState(false);
  const tool = "min-w-0 flex-auto px-2 @max-[20rem]:[&_svg]:hidden";
  /** At large text it is among the tools: two at the foot leave no page to see. */
  const next = (className: string, variant: "raised" | "soft", size: "xl" | "touch") =>
    total < PAPER_MAX_PAGES && (
      <Button variant={variant} size={size} className={className} aria-disabled={sending} onClick={() => !sending && scan.scan()}>
        <Plus aria-hidden />
        {t(halved ? "paper.tray.half" : "paper.tray.next")}
      </Button>
    );
  return (
    <>
      <Body>
        <div className="flex flex-1 flex-col gap-4">
          <Title>{t("paper.tray.check")}</Title>
          <div ref={picture} className="relative min-h-[max(200px,30dvh)] flex-1">
            <div key={page.id} className="paper-laid absolute inset-0">
              <PageSheet page={page} alt={t("paper.note.photo", { n: at + 1, total })}>
                {sending && <span aria-hidden className="paper-band" />}
              </PageSheet>
            </div>
          </div>
          {total > 1 && (
            <ul aria-label={t("paper.tray.pages")} className="flex flex-wrap justify-center gap-2">
              {pages.map((p, i) => (
                <li key={p.id}>
                  <button
                    type="button"
                    aria-current={p.id === page.id ? "true" : undefined}
                    onClick={() => scan.show(p.id)}
                    className={cn(
                      "relative block h-[64px] w-[48px] overflow-hidden rounded-chip shadow-rest answers-depth active:shadow-press aria-[current]:ring-2 aria-[current]:ring-paper-accent",
                      focusRing,
                      "focus-visible:ring-offset-2 focus-visible:ring-offset-page",
                    )}
                  >
                    <PagePhoto page={p} alt={t("paper.tray.page", { n: i + 1, total })} className="object-cover" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="flex flex-wrap gap-2">
            {next(cn(tool, "@min-[14rem]:hidden"), "soft", "touch")}
            <Button
              variant="soft"
              size="touch"
              className={tool}
              aria-disabled={working || sending}
              onClick={() => {
                if (working || sending) return;
                scan.turn(page.id);
                forgetPhoto(qc, page.id);
              }}
            >
              <RotateCw aria-hidden />
              {t("paper.tray.turn")}
            </Button>
            <Button variant="soft" size="touch" className={tool} aria-disabled={working || sending} onClick={() => !working && !sending && scan.retake(page.id)}>
              <ScanText aria-hidden />
              {t("paper.tray.retake")}
            </Button>
            <Button variant="soft" size="touch" className={tool} aria-disabled={sending} onClick={() => !sending && setRemoving(true)}>
              <Trash2 aria-hidden />
              {t("paper.tray.remove")}
            </Button>
          </div>
        </div>
      </Body>
      <Foot>
        <Problem scan={scan} problem={sending ? null : sheet.problem} />
        {/* Send at the thumb's side, Next page before it */}
        <div className="flex flex-row-reverse gap-3">
          <Button variant="paper" size="xl" className="flex-[1_1_0] px-3" aria-disabled={sending} onClick={() => !sending && void scan.send()}>
            {sending ? t("phoneScan.sending") : t("phoneScan.send", { count: Math.max(1, count) })}
          </Button>
          {!sending && next("flex-[1_1_0] px-3 @max-[14rem]:hidden @max-[20rem]:[&_svg]:hidden", "raised", "xl")}
        </div>
      </Foot>
      <Ask
        open={removing && !sending}
        title={t("paper.tray.removeAsk")}
        onClose={() => setRemoving(false)}
        choices={[
          {
            label: t("paper.tray.remove"),
            variant: "destructive",
            onChoose: () => {
              setRemoving(false);
              scan.remove(page.id);
            },
          },
          { label: t("paper.tray.keep"), onChoose: () => setRemoving(false) },
        ]}
      />
    </>
  );
}

function Sent({ state, onClose }: { state: PhoneScanSnapshot; onClose: () => void }) {
  const { t } = useTranslation();
  const heading = useRef<HTMLHeadingElement>(null);
  const focusHeading = () => heading.current?.focus({ preventScroll: true });
  const { pages, shown } = state.sheet;
  const page = pages.find((p) => p.id === shown) ?? pages[0];
  return (
    <>
      <Body>
        <Title ref={heading}>{t("phoneScan.sent")}</Title>
        {page && (
          <div aria-hidden className="relative my-6 min-h-[160px] flex-1">
            <div className="absolute inset-0 m-auto max-h-[22rem]">
              <PageSheet page={page} alt="">
                <span className="absolute inset-0 flex items-center justify-center bg-page/60">
                  <span className="flex size-[64px] items-center justify-center rounded-full bg-paper-accent text-paper-accent-foreground shadow-accent forced-colors:border">
                    <Check className="size-8" />
                  </span>
                </span>
              </PageSheet>
            </div>
          </div>
        )}
        {/* The question about notifications; nothing when it needn't be asked */}
        <TurnOnPush className="pb-2" onAnswered={focusHeading} />
      </Body>
      <Foot>
        <Button variant="paper" size="xl" onClick={onClose}>
          {t("phoneScan.done")}
        </Button>
      </Foot>
    </>
  );
}

function Retake({ scan, state, onClose }: { scan: PhoneScan; state: PhoneScanSnapshot; onClose: () => void }) {
  const { t } = useTranslation();
  const { sheet } = state;
  const page = state.failed!;
  const total = sheet.pages.length;
  const n = sheet.pages.indexOf(page) + 1;
  const trouble = TROUBLE[page.errorCode ?? "service"];
  /** The reader was the trouble, not the page. */
  const same = trouble === "service" || trouble === "wait";
  // The server kept no picture of these
  const seen = page.jpeg || (trouble !== "refused" && trouble !== "not_notes");
  return (
    <>
      <Body>
        <div className="flex flex-col gap-1">
          <Title>{t("phoneScan.failed")}</Title>
          <p className="text-reading text-pretty text-muted-foreground">{t(`paper.trouble.${trouble}`, { n })}</p>
        </div>
        {seen && (
          <div className="relative mt-6 mb-3 min-h-[160px] flex-1">
            <div className="absolute inset-0">
              <PageSheet page={page} alt={t("paper.note.photo", { n, total })} />
            </div>
          </div>
        )}
      </Body>
      <Foot>
        <Problem scan={scan} problem={sheet.problem} retry={false} />
        {onlyClose(state) ? (
          <Button variant="paper" size="xl" onClick={onClose}>
            {t("phoneScan.close")}
          </Button>
        ) : same ? (
          <Button variant="paper" size="xl" aria-disabled={sheet.busy} onClick={() => !sheet.busy && scan.readAgain(page.id)}>
            {t(sheet.busy ? "phoneScan.sending" : "paper.trouble.retry")}
          </Button>
        ) : (
          <Button variant="paper" size="xl" className="@max-[14rem]:[&_svg]:hidden" onClick={() => scan.retake(page.id)}>
            <ScanText aria-hidden />
            {t("paper.tray.retake")}
          </Button>
        )}
      </Foot>
    </>
  );
}

function Over({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <>
      <Body>
        <Title>{t("phoneScan.over")}</Title>
      </Body>
      <Foot>
        <Button variant="paper" size="xl" onClick={onClose}>
          {t("phoneScan.close")}
        </Button>
      </Foot>
    </>
  );
}

/** What went wrong, over the button it kept from working. */
function Problem({ scan, problem, retry = true }: { scan: PhoneScan; problem: PhoneScanSnapshot["sheet"]["problem"]; retry?: boolean }) {
  const { t } = useTranslation();
  const line = useProblemLine();
  const pagesLeft = usePaperStatus()?.pagesLeft ?? 0;
  const said = problem && problem !== "gone" && line(problem === "consent_required" ? "service" : problem, pagesLeft);
  return (
    // Always there, so what comes into it is read out
    <div role="alert" className="-mb-3 has-[p]:mb-0">
      {said && (
        <div className={cn("flex flex-wrap items-center gap-x-4 gap-y-2", NOTICE)}>
          <p className="min-w-0 flex-1 basis-44 py-1 text-pretty">{problem === "busy" ? t("phoneScan.busy") : said.text}</p>
          {said.retry && retry && (
            <Button variant="soft" size="touch" onClick={scan.tryAgain}>
              {t("paper.problem.retry")}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
