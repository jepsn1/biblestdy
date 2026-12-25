import type { PaperPhoto } from "@biblestdy/shared";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "~/components/ui/button";

/** "Page 1 of 2", and the way to the others; just the words for one page. */
export function Pager({ photos, at, onGo }: { photos: PaperPhoto[]; at: number; onGo: (pageId: string) => void }) {
  const { t } = useTranslation();
  const total = photos.length;
  const step = (by: 1 | -1) => {
    const to = photos[at + by];
    if (to) onGo(to.id);
  };
  return (
    <div className="flex min-w-0 items-center gap-1">
      {total > 1 && (
        <Button variant="ghost" size="touch" className="px-2" aria-label={t("paper.photo.previous")} aria-disabled={at === 0} onClick={() => step(-1)}>
          <ChevronLeft aria-hidden />
        </Button>
      )}
      <span aria-live="polite" className="text-phone whitespace-nowrap tabular-nums">
        {t("paper.photo.page", { n: at + 1, total })}
      </span>
      {total > 1 && (
        <Button variant="ghost" size="touch" className="px-2" aria-label={t("paper.photo.next")} aria-disabled={at === total - 1} onClick={() => step(1)}>
          <ChevronRight aria-hidden />
        </Button>
      )}
    </div>
  );
}

/** Which photo to show: the one asked for, else the first. */
export function indexOf(photos: PaperPhoto[], pageId: string | null): number {
  return Math.max(0, photos.findIndex((p) => p.id === pageId));
}
