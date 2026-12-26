import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "~/components/ui/button";
import { useBackCloses } from "~/lib/back-closes";
import { cn } from "~/lib/utils";
import "../locales/paper";
import { useHideTabBar } from "../tabs/bar-state";
import type { ComparePaneProps } from "./contracts";
import { indexOf, Pager } from "./pager";
import { PhotoView, QUIET, useZoom, ZoomButtons } from "./photo-view";

/** The photo beside (desktop) or above (phone) the text, with one row of
 * controls. A phone hides it here; on desktop "Hide the page" stays where
 * "See the page" was. */
export function ComparePane({ note, compare, mobile }: ComparePaneProps) {
  return note.paper?.photos.length ? <Pane photos={note.paper.photos} compare={compare} mobile={mobile} /> : null;
}

function Pane({ photos, compare, mobile }: Pick<ComparePaneProps, "compare" | "mobile"> & { photos: NonNullable<ComparePaneProps["note"]["paper"]>["photos"] }) {
  const { t } = useTranslation();
  const at = indexOf(photos, compare.pageId);
  const photo = photos[at]!;
  const zoom = useZoom(photo, "width");
  // Its pane shows round the photo (app.css: --note-edge on every side)
  const edges = mobile ? 40 : 48;
  useBackCloses(mobile, compare.hide);
  useHideTabBar(mobile); // the photo and the text need the room
  // A phone: the button that opened it is away (or behind this), so the focus
  // goes to the one that closes it
  const hide = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    hide.current?.focus({ preventScroll: true }); // only a phone has it
  }, []);
  return (
    <section aria-label={t("paper.photo.label")} data-paper-compare="" className="flex size-full min-h-0 flex-col bg-pane">
      <PhotoView photo={photo} zoom={{ ...zoom, width: Math.max(0, zoom.width - edges) }} alt={t("paper.note.photo", { n: at + 1, total: photos.length })} className="flex-1" />
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-1 px-(--note-edge) py-2">
        {photos.length > 1 && <Pager photos={photos} at={at} onGo={compare.show} brief={mobile} />}
        <span className="flex flex-wrap items-center gap-2">
          <ZoomButtons zoom={zoom} brief={photos.length > 1} />
        </span>
        {mobile && (
          <Button ref={hide} variant="ghost" size="touch" className={cn(QUIET, "-mr-1.5")} aria-label={t("paper.note.hide")} onClick={compare.hide}>
            <span className={photos.length > 1 ? "hidden" : "@max-[20rem]:hidden"}>{t("paper.note.hide")}</span>
            <span className={photos.length > 1 ? undefined : "@min-[20rem]:hidden"}>{t("paper.note.hideShort")}</span>
          </Button>
        )}
      </div>
    </section>
  );
}
