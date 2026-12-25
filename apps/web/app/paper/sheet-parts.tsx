import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogTitle } from "~/components/ui/alert-dialog";
import { Button } from "~/components/ui/button";
import { useIsMobile } from "~/hooks/use-mobile";
import { useBackCloses } from "~/lib/back-closes";
import { cn } from "~/lib/utils";
import type { PaperProblem } from "./paper-api";
import { onServerOnly, type SheetPage } from "./sheet-state";
import { usePhoto } from "./use-photo";

/** What the sheet shows now; takes the focus when that changes (paper-sheet). */
export function SheetTitle({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <h3 tabIndex={-1} data-sheet-title="" className={cn("font-serif text-title font-medium text-balance outline-none", className)}>
      {children}
    </h3>
  );
}

/** The scroller of a step that is as tall as what it says: on desktop the
 * dialog closes round it, and only what is too tall scrolls. */
export const FORM = { className: "flex min-h-0 flex-1 flex-col", viewportClassName: "h-auto min-h-0 flex-1" };

/** A page's photo in the sheet, whole, in the room it is given. */
export function PagePhoto({ page, alt, className }: { page: SheetPage; alt: string; className?: string }) {
  const { url } = usePhoto(onServerOnly(page) ? page.id : null, page.jpeg);
  if (!url) return <span aria-hidden className={cn("block size-full animate-pulse bg-wash-fill motion-reduce:animate-none", className)} />;
  return <img src={url} alt={alt} draggable={false} className={cn("size-full object-contain", className)} />;
}

/** The same as a sheet of paper: exactly the photo's own box, as large as it
 * fits, for its edge and shadow (and what is laid over it) to follow it. */
export function PageSheet({ page, alt, children }: { page: SheetPage; alt: string; children?: ReactNode }) {
  const shape = page.width && page.height ? page.width / page.height : 0.75;
  return (
    <div className="[container-type:size] flex size-full items-center justify-center">
      <div
        className="relative overflow-hidden rounded-chip shadow-rest"
        style={{ aspectRatio: shape, width: `min(100cqw, calc(100cqh * ${shape}))` }}
      >
        <PagePhoto page={page} alt={alt} />
        {children}
      </div>
    </div>
  );
}

/** One line about something that went wrong, on the sheet: a card lighter than
 * a dialog, in dark too. */
export const NOTICE = "rounded-field bg-button shadow-rest forced-colors:border px-[16px] py-2 text-phone";

export type ProblemLine = { text: string; retry: boolean; write: boolean; /** The pages in the way can be seen on Notes. */ others?: boolean };

/** A problem in words, and what can be done about it. */
export function useProblemLine(): (problem: PaperProblem, pagesLeft: number) => ProblemLine | null {
  const { t } = useTranslation();
  return (problem, pagesLeft) => {
    switch (problem) {
      case "consent_required": // asked again instead
        return null;
      case "offline":
      case "service":
        return { text: t(`paper.problem.${problem}`), retry: true, write: false };
      case "busy":
        return { text: t("paper.problem.busy"), retry: true, write: false, others: true };
      case "gone":
        return { text: t("paper.problem.gone"), retry: false, write: false };
      case "user":
        return {
          text: pagesLeft > 0 ? t("paper.problem.userSome", { count: pagesLeft }) : t("paper.problem.user"),
          retry: false,
          write: pagesLeft <= 0,
        };
      case "budget":
      case "storage":
      case "unavailable":
        return { text: t("paper.problem.wait"), retry: true, write: true };
      case "too_big":
      case "not_jpeg":
      case "undecodable":
        return { text: t("paper.problem.undecodable"), retry: false, write: false };
      case "photos_full":
        return { text: t("paper.problem.photosFull"), retry: false, write: true };
      case "full":
        return { text: t("paper.problem.full"), retry: false, write: false };
    }
  };
}

export function ProblemNote({
  problem,
  pagesLeft,
  onRetry,
  onWrite,
  onOthers,
  className,
}: {
  className?: string;
  problem: PaperProblem | null;
  pagesLeft: number;
  onRetry: () => void;
  /** Absent: there is a note to go back to. */
  onWrite?: () => void;
  /** Keeps these pages and goes to the others. */
  onOthers?: () => void;
}) {
  const { t } = useTranslation();
  const line = useProblemLine();
  const said = problem && line(problem, pagesLeft);
  return (
    // Always there, so what comes into it is read out
    <div role="alert" className={className}>
      {said && (
        <div className={cn("flex flex-wrap items-center gap-x-4 gap-y-2", NOTICE)}>
          <p className="min-w-0 flex-1 basis-52 py-1 text-pretty">{said.text}</p>
          {said.retry && (
            <Button variant="soft" size="touch" onClick={onRetry}>
              {t("paper.problem.retry")}
            </Button>
          )}
          {said.others && onOthers && (
            <Button variant="soft" size="touch" onClick={onOthers}>
              {t("paper.problem.others")}
            </Button>
          )}
          {said.write && onWrite && (
            <Button variant="soft" size="touch" onClick={onWrite}>
              {t("paper.problem.write")}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

/** A question before something is lost: the choices as worded buttons, the main
 * one first. Esc is the last one. */
export function Ask({
  open,
  title,
  body,
  choices,
  onClose,
}: {
  open: boolean;
  title: string;
  body?: string;
  choices: { label: string; onChoose: () => void; variant?: "paper" | "destructive" | "soft" | "ghost" }[];
  onClose: () => void;
}) {
  const mobile = useIsMobile();
  useBackCloses(open && mobile, onClose);
  return (
    <AlertDialog open={open} onOpenChange={(o) => !o && onClose()}>
      <AlertDialogContent>
        <div className="flex flex-col gap-1">
          <AlertDialogTitle>{title}</AlertDialogTitle>
          {body && <AlertDialogDescription>{body}</AlertDialogDescription>}
        </div>
        {/* The first is the main one: on top, or last at the right */}
        <div className="flex flex-col gap-3 sm:flex-row-reverse sm:flex-wrap">
          {choices.map((c) => (
            <Button key={c.label} variant={c.variant ?? "ghost"} size="touch" onClick={c.onChoose}>
              {c.label}
            </Button>
          ))}
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}
