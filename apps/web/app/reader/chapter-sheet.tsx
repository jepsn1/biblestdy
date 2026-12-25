import { TEXT_SIZES, type Scheme, type TextSize } from "@biblestdy/shared";
import { bookCounts } from "@biblestdy/shared/note-place";
import { BookCopy, ChevronLeft, ChevronRight, Highlighter, Layers, NotebookText } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { Card } from "~/components/card";
import { DrawerTitle } from "~/components/lazy-drawer";
import { Segmented } from "~/components/segmented";
import { buttonVariants } from "~/components/ui/button";
import { ScrollArea } from "~/components/ui/scroll-area";
import { announce } from "~/lib/announce";
import { useBookName } from "~/lib/book-name";
import { setHighlightFilter, useHighlightFilter } from "~/lib/highlight-filter";
import i18n from "~/lib/i18n";
import { notifyError } from "~/lib/notify";
import { scrollWithin } from "~/lib/scroll-within";
import { saveTextSize, useTextSize } from "~/lib/text-size";
import { cn } from "~/lib/utils";
import { adjacentChapter, chapterHref, type ChapterRef } from "./chapter-nav";
import { PanelHeader, panelTitleClass } from "./panel-header";
import { ShareRows } from "./share-choices";
import { SheetRow } from "./sheet-row";
import { useAllNotesQuery } from "./use-notes";

/** Applies at once; an account that didn't get it says so once the drawer is
 * away (the message line lies under it). */
function saveSize(size: TextSize) {
  saveTextSize(size).catch((e: unknown) =>
    notifyError(e, { message: i18n.t("notice.sizeNotSaved", { value: `${size}%` }), retry: () => saveSize(size) }),
  );
}

/**
 * What the This chapter drawer holds (docs/phone-tabs-spec.md), in this order:
 * the chapters on either side, notes on this book, margin notes, all colours
 * again (while some are faded), compare, text size, share.
 */
export function ChapterSheet({
  book,
  chapter,
  scheme,
  marginNotes,
  onToggleMarginNotes,
  onOpenNotes,
  onCompare,
  onClose,
}: {
  book: string;
  chapter: number;
  scheme: Scheme;
  marginNotes: boolean;
  onToggleMarginNotes: () => void;
  onOpenNotes: () => void;
  onCompare?: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const id = useId();
  const nameOf = useBookName();
  const { notes } = useAllNotesQuery(true);
  const { onShelf } = useMemo(() => bookCounts(notes, book), [notes, book]);
  const filter = useHighlightFilter();

  // The chapter asked for: the drawer stays, saying so, until it is here
  const [opening, setOpening] = useState<ChapterRef | null>(null);
  const here = `${book}.${chapter}`;
  const from = useRef(here);
  useEffect(() => {
    if (from.current !== here) onClose();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- closes on a new chapter only
  }, [here]);
  const step = (dir: -1 | 1) => {
    const ref = adjacentChapter({ book, chapter }, dir, scheme);
    if (!ref) return null;
    const name = `${nameOf(ref.book)} ${ref.chapter}`;
    const busy = opening?.book === ref.book && opening.chapter === ref.chapter;
    return (
      <Link
        to={chapterHref(ref)}
        aria-label={busy ? undefined : t(dir < 0 ? "reader.prevChapterTo" : "reader.nextChapterTo", { ref: name })}
        aria-disabled={busy || undefined}
        onClick={(e) => (busy ? e.preventDefault() : setOpening(ref))}
        className={cn(buttonVariants({ variant: "soft", size: "touch" }), "min-w-0 grow basis-[max-content] @max-[14rem]:[&_svg]:hidden")}
      >
        {dir < 0 && <ChevronLeft aria-hidden />}
        <span>{busy ? t("reader.opening", { ref: name }) : name}</span>
        {dir > 0 && <ChevronRight aria-hidden />}
      </Link>
    );
  };

  // A new size moves the rows: the one under the finger stays in sight
  const size = useTextSize();
  const sizes = useRef<HTMLDivElement>(null);
  const was = useRef(size);
  useEffect(() => {
    if (was.current === size) return;
    was.current = size;
    requestAnimationFrame(() => scrollWithin(sizes.current, "nearest"));
  }, [size]);

  return (
    <>
      <PanelHeader className="pl-[20px]" onClose={onClose} closeLabel={t("chapterMenu.close")}>
        <DrawerTitle className={panelTitleClass}>{t("chapterMenu.title")}</DrawerTitle>
      </PanelHeader>
      <ScrollArea className="min-h-0 flex-1">
        <div className="@container flex flex-col gap-[16px] px-[20px] pt-2 sheet-end">
          <div className="flex flex-wrap gap-[8px]">
            {step(-1)}
            {step(1)}
          </div>
          <Card className="gap-0.5">
            <SheetRow
              icon={<NotebookText aria-hidden />}
              label={t("connections.title", { book: nameOf(book) })}
              detail={onShelf > 0 ? t("reader.notesCount", { count: onShelf }) : undefined}
              opensDialog
              onClick={onOpenNotes}
            />
            <SheetRow icon={<Layers aria-hidden />} label={t("nav.annotationsToggle")} pressed={marginNotes} toggle onClick={onToggleMarginNotes} />
            {filter && (
              <SheetRow
                icon={<Highlighter aria-hidden />}
                label={t("chapterMenu.allColours")}
                onClick={() => {
                  setHighlightFilter(null);
                  announce(t("colourKey.showingAll"));
                  onClose();
                }}
              />
            )}
            {onCompare && <SheetRow icon={<BookCopy aria-hidden />} label={t("menu.compare")} opensDialog onClick={onCompare} />}
          </Card>
          <Card className="gap-0.5">
            <div ref={sizes} className="panel-row flex-wrap gap-y-2">
              <span id={`${id}-size`} className="basis-full">
                {t("settings.textSize")}
              </span>
              <Segmented
                value={String(size)}
                labelledBy={`${id}-size`}
                onChange={(s) => saveSize(Number(s) as TextSize)}
                options={TEXT_SIZES.map((s) => ({ value: String(s), label: `${s}%` }))}
              />
            </div>
            <ShareRows rowClassName="panel-row row-answers" onShared={onClose} />
          </Card>
        </div>
      </ScrollArea>
    </>
  );
}
