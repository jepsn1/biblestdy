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

/** A page's photo in the sheet, whole, in the room it is given. */
export function PagePhoto({ page, alt, className }: { page: SheetPage; alt: string; className?: string }) {
  const { url } = usePhoto(onServerOnly(page) ? page.id : null, page.jpeg);
  if (!url) return <span aria-hidden className={cn("block size-full animate-pulse bg-muted motion-reduce:animate-none", className)} />;
  return <img src={url} alt={alt} draggable={false} className={cn("size-full object-contain", className)} />;
}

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
}: {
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
    <div role="alert">
      {said && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-border bg-muted px-4 py-2">
          <p className="min-w-0 flex-1 basis-52 py-1 text-phone">{said.text}</p>
          {said.retry && (
            <Button variant="outline" size="touch" onClick={onRetry}>
              {t("paper.problem.retry")}
            </Button>
          )}
          {said.others && onOthers && (
            <Button variant="outline" size="touch" className="h-auto min-h-[48px] py-1.5 whitespace-normal" onClick={onOthers}>
              {t("paper.problem.others")}
            </Button>
          )}
          {said.write && onWrite && (
            <Button variant="outline" size="touch" onClick={onWrite}>
              {t("paper.problem.write")}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

/** A question before something is lost: the choices as worded buttons, one
 * below the other. Esc is the last one. */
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
  choices: { label: string; onChoose: () => void; variant?: "paper" | "destructive" | "outline" | "ghost" }[];
  onClose: () => void;
}) {
  const mobile = useIsMobile();
  useBackCloses(open && mobile, onClose);
  return (
    <AlertDialog open={open} onOpenChange={(o) => !o && onClose()}>
      <AlertDialogContent className="p-5 data-[size=default]:max-w-[min(26rem,calc(100%-2rem))] data-[size=default]:sm:max-w-[26rem]">
        <div className="flex flex-col gap-2">
          <AlertDialogTitle className="font-serif text-balance">{title}</AlertDialogTitle>
          {body && <AlertDialogDescription className="text-phone">{body}</AlertDialogDescription>}
        </div>
        <div className="flex flex-col gap-2">
          {choices.map((c) => (
            <Button key={c.label} variant={c.variant ?? "outline"} size="touch" onClick={c.onChoose}>
              {c.label}
            </Button>
          ))}
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}
