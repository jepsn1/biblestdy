import { X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "~/components/ui/button";
import "../locales/paper";
import type { ComparePaneProps } from "./contracts";
import { indexOf, Pager } from "./pager";
import { PhotoView, useZoom, ZoomButtons } from "./photo-view";

/** The photo beside (desktop) or above (phone) the text, with its own zoom
 * and a way to close it. */
export function ComparePane({ note, compare }: ComparePaneProps) {
  return note.paper?.photos.length ? <Pane photos={note.paper.photos} compare={compare} /> : null;
}

function Pane({ photos, compare }: Pick<ComparePaneProps, "compare"> & { photos: NonNullable<ComparePaneProps["note"]["paper"]>["photos"] }) {
  const { t } = useTranslation();
  const at = indexOf(photos, compare.pageId);
  const photo = photos[at]!;
  const zoom = useZoom(photo, "width");
  return (
    <section aria-label={t("paper.photo.label")} data-paper-compare="" className="flex size-full min-h-0 flex-col bg-muted">
      <PhotoView photo={photo} zoom={zoom} alt={t("paper.note.photo", { n: at + 1, total: photos.length })} className="flex-1" />
      <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-t border-border bg-background px-2 py-1">
        {photos.length > 1 && <Pager photos={photos} at={at} onGo={compare.show} />}
        <span className="ml-auto flex flex-wrap items-center gap-1.5">
          <ZoomButtons zoom={zoom} />
          <Button variant="ghost" size="touch" className="px-3" onClick={compare.hide}>
            <X aria-hidden />
            {t("paper.photo.close")}
          </Button>
        </span>
      </div>
    </section>
  );
}
