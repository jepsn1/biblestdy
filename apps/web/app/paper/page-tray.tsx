import { PAPER_MAX_PAGES } from "@biblestdy/shared";
import { Camera, ImagePlus, Plus, RotateCw, Trash2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { modKey } from "~/components/hint";
import { Button } from "~/components/ui/button";
import { ScrollArea } from "~/components/ui/scroll-area";
import { cn, focusRing } from "~/lib/utils";
import { hasHandCamera, waysToMore, type PhotoSource } from "./camera";
import { PaperDrawing } from "../notes/paper-drawing";
import { Ask, FORM, PagePhoto, PageSheet, ProblemNote, SheetTitle } from "./sheet-parts";
import { toRead, type SheetState } from "./sheet-state";

export interface PageTrayProps {
  state: SheetState;
  pagesLeft: number;
  /** Photos can be taken or chosen here. */
  canTake: boolean;
  /** How the last photo came; null = not known. */
  source: PhotoSource | null;
  /** A page is being taken as two: the next photo is its other half. */
  halved: boolean;
  onPick: (from: PhotoSource) => void;
  onRetake: (pageId: string) => void;
  onTurn: (pageId: string) => void;
  onRemove: (pageId: string) => void;
  onShow: (pageId: string) => void;
  onRead: () => void;
  onRetry: () => void;
  onWrite?: () => void;
  onOthers: () => void;
}

/** The pages taken so far: is the text readable, one more, read them. */
export function PageTray(props: PageTrayProps) {
  return props.state.pages.length ? <Pages {...props} /> : <Empty {...props} />;
}

function Empty({ state, pagesLeft, canTake, onPick, onRetry, onWrite, onOthers }: PageTrayProps) {
  const { t } = useTranslation();
  const hand = hasHandCamera();
  return (
    <ScrollArea {...FORM}>
      <div className="relative flex min-h-full flex-col md:min-h-[20rem]">
        <div className="relative z-10 flex flex-col gap-6 px-[20px] pt-2 pb-6 md:px-[24px] md:pb-[24px]">
          <div className="flex flex-col gap-1 md:max-w-[19rem]">
            <SheetTitle>{t("paper.tray.ask")}</SheetTitle>
            <p className="text-phone text-pretty text-muted-foreground">{t(canTake ? "paper.tray.tip" : "notesHome.elsewhere")}</p>
          </div>
          {canTake && <Ways hand={hand} onPick={onPick} />}
          <ProblemNote className="-mb-6 has-[p]:mb-0" problem={state.problem} pagesLeft={pagesLeft} onRetry={onRetry} onWrite={onWrite} onOthers={onOthers} />
        </div>
        {/* What is to be photographed, cut off by the sheet's foot: in the room
            the words leave on a phone, beside them in the dialog */}
        <div aria-hidden className="pointer-events-none relative min-h-0 flex-1 overflow-hidden [container-type:size] md:absolute md:inset-0">
          <PaperDrawing className="absolute [@container(max-height:150px)]:hidden top-[max(16px,100%-16rem)] left-1/2 -translate-x-1/2 [--w:min(19rem,84vw)] md:top-[5.5rem] md:right-[8px] md:left-auto md:translate-x-0 md:[--w:15rem]" />
        </div>
      </div>
    </ScrollArea>
  );
}

function Ways({ hand, onPick }: { hand: boolean; onPick: PageTrayProps["onPick"] }) {
  const { t } = useTranslation();
  return (
    <>
        {/* As many beside each other as their words have room for, at any text size */}
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,9.5rem),1fr))] gap-x-[8px] gap-y-3 md:w-[13rem]">
          {hand && (
            <Button variant="paper" size="xl" className="gap-1.5 px-1.5" onClick={() => onPick("camera")}>
              <Camera aria-hidden className="size-5" />
              {t("paper.tray.take")}
            </Button>
          )}
          <Button variant="paper" size="xl" className="gap-1.5 px-1.5 md:gap-2.5" onClick={() => onPick("library")}>
            <ImagePlus aria-hidden className="size-5" />
            {t("paper.tray.choose")}
          </Button>
        </div>
        {!hand && <p className="text-phone text-pretty text-muted-foreground md:max-w-[17rem]">{t("paper.tray.drop", { keys: `${modKey()}V` })}</p>}
    </>
  );
}

function Pages({ state, pagesLeft, canTake, source, halved, onPick, onRetake, onTurn, onRemove, onShow, onRead, onRetry, onWrite, onOthers }: PageTrayProps) {
  const { t } = useTranslation();
  const { pages, busy } = state;
  const [removing, setRemoving] = useState<string | null>(null);
  const at = Math.max(0, pages.findIndex((p) => p.id === state.shown));
  const page = pages[at]!;
  const total = pages.length;
  const [more, other] = waysToMore(source);
  const working = page.upload === "preparing";
  const sending = pages.some((p) => p.upload === "preparing" || p.upload === "sending");

  return (
    <>
      <ScrollArea className="min-h-0 flex-1" viewportClassName="*:md:h-full">
        <div className="flex flex-col gap-4 px-[20px] pt-2 pb-5 md:grid md:h-full md:grid-cols-[minmax(0,1fr)_21rem] md:grid-rows-[auto_minmax(0,1fr)] md:gap-x-6 md:px-[24px]">
          <SheetTitle className="md:col-span-2">{t("paper.tray.check")}</SheetTitle>
          <div className="relative h-[clamp(200px,48dvh,640px)] md:h-full md:min-h-[240px] md:rounded-field md:bg-track md:p-[16px]">
            <div key={page.id} className="paper-laid size-full">
              <PageSheet page={page} alt={t("paper.note.photo", { n: at + 1, total })} />
            </div>
          </div>
          <div className="flex min-w-0 flex-col gap-4 md:self-start">
            <div className="grid grid-cols-[repeat(auto-fit,minmax(6rem,1fr))] gap-2">
              <Button variant="soft" size="touch" className="px-2 whitespace-nowrap" aria-disabled={working} onClick={() => !working && onTurn(page.id)}>
                <RotateCw aria-hidden />
                {t("paper.tray.turn")}
              </Button>
              {canTake && (
                <Button variant="soft" size="touch" className="px-2 whitespace-nowrap" aria-disabled={working} onClick={() => !working && onRetake(page.id)}>
                  <Camera aria-hidden />
                  {t("paper.tray.retake")}
                </Button>
              )}
              <Button variant="soft" size="touch" className="px-2 whitespace-nowrap" aria-disabled={busy} onClick={() => !busy && setRemoving(page.id)}>
                <Trash2 aria-hidden />
                {t("paper.tray.remove")}
              </Button>
            </div>
            <ul aria-label={t("paper.tray.pages")} className="flex flex-wrap items-stretch gap-2">
              {pages.map((p, i) => (
                <li key={p.id}>
                  <button
                    type="button"
                    aria-current={p.id === page.id ? "true" : undefined}
                    onClick={() => onShow(p.id)}
                    className={cn(
                      "relative block h-[72px] w-[56px] overflow-hidden rounded-chip shadow-rest answers-depth hover:shadow-lift active:shadow-press aria-[current]:ring-2 aria-[current]:ring-paper-accent",
                      focusRing,
                      "focus-visible:ring-offset-2 focus-visible:ring-offset-(--surface-float)",
                    )}
                  >
                    <PagePhoto page={p} alt={t("paper.tray.page", { n: i + 1, total })} className="object-cover" />
                  </button>
                </li>
              ))}
              {canTake && total < PAPER_MAX_PAGES && (
                <li className="flex min-w-[9rem] flex-1 flex-col gap-1">
                  <Button variant="raised" size="touch" className="w-full px-3" onClick={() => onPick(more)}>
                    <Plus aria-hidden />
                    {t(halved ? "paper.tray.half" : "paper.tray.next")}
                  </Button>
                  {other && (
                    <Button variant="ghost" size="touch" className="w-full" onClick={() => onPick(other)}>
                      {other === "camera" ? <Camera aria-hidden /> : <ImagePlus aria-hidden />}
                      {t(other === "camera" ? "paper.tray.take" : "paper.tray.choose")}
                    </Button>
                  )}
                </li>
              )}
            </ul>
            {!canTake && <p className="text-phone text-pretty text-muted-foreground">{t("notesHome.elsewhere")}</p>}
          </div>
        </div>
      </ScrollArea>
      {/* The foot: on a phone the pages scroll under it */}
      <div className="relative z-10 flex shrink-0 flex-col gap-3 px-[20px] pt-3 pb-[max(0.75rem,var(--corner-bottom))] max-md:shadow-dock forced-colors:border-t md:px-[24px] md:pt-0 md:pb-[20px]">
        {/* Outside the scroll: on a phone it would start below the fold */}
        <ProblemNote className="-mb-3 has-[p]:mb-0" problem={state.problem} pagesLeft={pagesLeft} onRetry={onRetry} onWrite={onWrite} onOthers={onOthers} />
        <div className="flex flex-col gap-1 md:flex-row-reverse md:items-center md:gap-4">
          <Button variant="paper" size="xl" className="md:min-w-[16rem]" aria-disabled={busy} onClick={() => !busy && onRead()}>
            {state.target === "insert" ? t("paper.tray.add") : t("paper.tray.read", { count: toRead(state) })}
          </Button>
          {/* Never blocks: reading waits for them itself */}
          <p className="min-h-5 text-center text-control text-muted-foreground">{sending ? t("paper.tray.sending") : ""}</p>
        </div>
      </div>
      <Ask
        open={removing !== null}
        title={t("paper.tray.removeAsk")}
        onClose={() => setRemoving(null)}
        choices={[
          {
            label: t("paper.tray.remove"),
            variant: "destructive",
            onChoose: () => {
              setRemoving(null);
              if (removing) onRemove(removing);
            },
          },
          { label: t("paper.tray.keep"), onChoose: () => setRemoving(null) },
        ]}
      />
    </>
  );
}
