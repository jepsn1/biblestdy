import type { PaperPhoto } from "@biblestdy/shared";
import { useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Button } from "~/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "~/components/ui/dialog";
import { announce } from "~/lib/announce";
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
  children,
}: {
  noteId: string;
  photos: PaperPhoto[];
  /** null = closed. */
  pageId: string | null;
  mobile: boolean;
  onShow: (pageId: string) => void;
  onClose: () => void;
  children?: ReactNode;
}) {
  return (
    <Dialog open={pageId !== null && photos.length > 0} onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        variant={mobile ? "screen" : "card"}
        showCloseButton={false}
        aria-describedby={undefined}
        data-paper-viewer=""
        className={cn(
          "flex flex-col gap-0 overflow-hidden",
          mobile
            ? "pt-(--safe-top) pr-(--safe-right) pb-(--corner-bottom) pl-(--safe-left)"
            : "h-[calc(100dvh-3rem)] rounded-2xl bg-background p-0 text-foreground sm:max-w-[min(72rem,calc(100%-3rem))]",
        )}
      >
        {photos.length > 0 && <Viewer noteId={noteId} photos={photos} pageId={pageId} onShow={onShow} onClose={onClose} question={children} />}
      </DialogContent>
    </Dialog>
  );
}

function Viewer({
  noteId,
  photos,
  pageId,
  onShow,
  onClose,
  question,
}: {
  noteId: string;
  photos: PaperPhoto[];
  pageId: string | null;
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
      <header className="flex shrink-0 items-center gap-2 py-1 pr-2 pl-3">
        <DialogTitle className="sr-only">{t("paper.photo.label")}</DialogTitle>
        <Pager photos={photos} at={at} onGo={onShow} />
        <Button variant="ghost" size="touch" className="ml-auto" onClick={onClose}>
          {t("paper.photo.close")}
        </Button>
      </header>
      <PhotoView photo={photo} zoom={zoom} alt={t("paper.note.photo", { n: at + 1, total: photos.length })} className="flex-1 bg-muted" />
      {question && <div className="shrink-0 border-t border-border px-4 py-3">{question}</div>}
      <footer className="flex shrink-0 flex-wrap items-center gap-2 border-t border-border px-3 py-2">
        <ZoomButtons zoom={zoom} />
        {!question && (
          <Button variant="ghost" size="touch" className="ml-auto text-destructive hover:text-destructive" onClick={() => setAsking(true)}>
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
