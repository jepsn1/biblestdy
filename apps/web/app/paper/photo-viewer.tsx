import type { PaperPhoto } from "@biblestdy/shared";
import { useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Button } from "~/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "~/components/ui/dialog";
import { ScrollArea } from "~/components/ui/scroll-area";
import { announce } from "~/lib/announce";
import { useBackCloses } from "~/lib/back-closes";
import { useSwipeBack } from "~/lib/swipe-back";
import { useHideTabBar } from "../tabs/bar-state";
import { useKeyboardFit } from "~/lib/keyboard-fit";
import { cn } from "~/lib/utils";
import { photoRemoved } from "./note-cache";
import { indexOf, Pager } from "./pager";
import { problemOf, removePhoto } from "./paper-api";
import { PhotoView, useZoom, ZoomButtons } from "./photo-view";
import { Ask } from "./sheet-parts";

/** The note's photos, large: the whole screen on a phone, a dialog on
 * desktop. `children` = a check's question, to answer with the photo in view. */
export function PhotoViewer({
  noteId,
  photos,
  pageId,
  mobile,
  onShow,
  onClose,
  returnFocus,
  children,
}: {
  noteId: string;
  photos: PaperPhoto[];
  /** null = closed. */
  pageId: string | null;
  mobile: boolean;
  onShow: (pageId: string) => void;
  onClose: () => void;
  /** What takes the focus when it closes; none = what opened it. */
  returnFocus?: () => HTMLElement | null | undefined;
  children?: ReactNode;
}) {
  const open = pageId !== null && photos.length > 0;
  useBackCloses(open && mobile, onClose);
  useHideTabBar(open && mobile);
  useSwipeBack(open && mobile);
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  // A word is typed under the photo: both stay above the keyboard
  useKeyboardFit(box, mobile);
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        ref={setBox}
        initialFocus={() => document.querySelector<HTMLElement>("[data-paper-viewer] [data-check-question]") ?? true}
        finalFocus={() => returnFocus?.() ?? true}
        variant={mobile ? "screen" : "frame"}
        showCloseButton={false}
        aria-describedby={undefined}
        data-paper-viewer=""
        className={cn(
          "flex flex-col gap-0 overflow-hidden",
          mobile
            ? "bg-page pt-(--safe-top) pr-(--safe-right) pb-(--corner-bottom) pl-(--safe-left) data-kb:pt-[max(var(--safe-top),var(--kb-top))] data-kb:pb-(--kb-bottom)"
            : "h-[calc(100dvh-3rem)] sm:max-w-[min(72rem,calc(100%-3rem))]",
        )}
      >
        {photos.length > 0 && <Viewer noteId={noteId} photos={photos} pageId={pageId} mobile={mobile} onShow={onShow} onClose={onClose} question={children} />}
      </DialogContent>
    </Dialog>
  );
}

function Viewer({
  noteId,
  photos,
  pageId,
  mobile,
  onShow,
  onClose,
  question,
}: {
  noteId: string;
  photos: PaperPhoto[];
  pageId: string | null;
  mobile: boolean;
  onShow: (pageId: string) => void;
  onClose: () => void;
  question: ReactNode;
}) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const at = indexOf(photos, pageId);
  const photo = photos[at]!;
  const zoom = useZoom(photo, "page");
  const [asking, setAsking] = useState(false);
  const [failed, setFailed] = useState(false);

  async function remove() {
    setAsking(false);
    setFailed(false);
    try {
      await removePhoto(photo.id);
    } catch (e) {
      if (problemOf(e) !== "gone") {
        console.error("[paper photo]", e);
        setFailed(true);
        return;
      }
    }
    const left = photos.filter((p) => p.id !== photo.id);
    announce(t("paper.photo.removed"));
    if (left.length) onShow(left[Math.min(at, left.length - 1)]!.id);
    else onClose();
    photoRemoved(qc, noteId, photo.id);
    void qc.invalidateQueries({ queryKey: ["notes"] });
  }

  return (
    <>
      <header className={cn("flex shrink-0 items-center gap-2 py-1 pr-[8px]", photos.length > 1 ? "pl-[8px]" : "pl-[20px]")}>
        <DialogTitle className="sr-only">{t("paper.photo.label")}</DialogTitle>
        <Pager photos={photos} at={at} onGo={onShow} />
        <Button variant="ghost" size="touch" className="ml-auto" data-swipe-back={mobile ? "" : undefined} onClick={onClose}>
          {t("paper.photo.close")}
        </Button>
      </header>
      <div className={cn("flex min-h-0 flex-1", mobile ? "flex-col" : "flex-row")}>
        <PhotoView photo={photo} zoom={zoom} alt={t("paper.note.photo", { n: at + 1, total: photos.length })} className="min-h-[25%] flex-1 bg-pane" />
        {question && (
          // Large text: the photo keeps a part of the screen
          <div className={cn("flex min-h-0 flex-col", mobile ? "max-h-[70%]" : "w-[48%]")}>
            <ScrollArea className="flex min-h-0 flex-col" viewportClassName="h-auto min-h-0 flex-1">
              <div className="@container px-[20px] py-3">{question}</div>
            </ScrollArea>
          </div>
        )}
      </div>
      <footer data-kb-hide="" className="@container flex shrink-0 flex-wrap items-center gap-2 px-[20px] py-2">
        <ZoomButtons zoom={zoom} />
        {!question && (
          <Button variant="ghost" size="touch" className="-mr-2 ml-auto px-2 text-destructive hover:text-destructive active:text-foreground" onClick={() => setAsking(true)}>
            {t("paper.photo.remove")}
          </Button>
        )}
        <p role="alert" className="w-full text-phone text-destructive empty:hidden">
          {failed ? t("paper.photo.removeFailed") : ""}
        </p>
      </footer>
      <Ask
        open={asking}
        title={t("paper.photo.removeAsk")}
        body={t("paper.photo.removeBody")}
        onClose={() => setAsking(false)}
        choices={[
          { label: t("paper.photo.remove"), variant: "destructive", onChoose: () => void remove() },
          { label: t("paper.photo.keep"), onChoose: () => setAsking(false) },
        ]}
      />
    </>
  );
}
