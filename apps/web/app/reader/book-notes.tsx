import type { Translation } from "@biblestdy/shared";
import { useEffect, useId, useRef } from "react";
import { useTranslation } from "react-i18next";
import { CardSkeleton } from "~/components/list-skeleton";
import { ScrollArea } from "~/components/ui/scroll-area";
import { useBookName } from "~/lib/book-name";
import { lazyModule, useLazyModule } from "~/lib/lazy-module";
import { cn } from "~/lib/utils";
import { usePaperRequest } from "../paper/open-paper";
import { LoadError } from "./marks-load-error";
import { PanelHeader, panelTitleClass } from "./panel-header";

/** Marks the nav button that opens a side panel, so focus can return to it. */
export const PANEL_TOGGLE = "data-panel-toggle";

/** What the panel lists: its own chunk, out of the reader's first paint. */
export const bookNotesPanel = lazyModule(() => import("./book-notes-panel"));

export type BookNotesProps = {
  translationId: string;
  /** Their numbering, and names ("Written in WEB"). */
  translations: Translation[];
  book: string;
  chapter: number;
  onOpenNote: (id: string) => void;
  /** The drawer gives way to the text (phones). */
  onLeave?: () => void;
  /** Drawer build (#13): touch-sized rows; the drawer owns focus. */
  mobile?: boolean;
};

/**
 * The reader's Notes panel: every note that has to do with the book being
 * read, this chapter's first. The frame here (title, Close, where focus goes)
 * is there at once and stays; the list comes with its chunk.
 */
export function BookNotes({ onClose, ...list }: BookNotesProps & { onClose: () => void }) {
  const { mobile = false } = list;
  const { t } = useTranslation();
  const headingId = useId();
  const nameOf = useBookName();
  const asideRef = useRef<HTMLElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  // Side panel (not a drawer) opened from its nav toggle: focus moves to the
  // panel heading; closing it hands focus back to the toggle (#62).
  useEffect(() => {
    if (mobile) return;
    if (document.activeElement?.closest(`[${PANEL_TOGGLE}="connections"]`)) {
      headingRef.current?.focus();
    }
    const aside = asideRef.current;
    // Esc closes the side panel while focus is in it (drawers handle Esc themselves)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) onCloseRef.current();
    };
    aside?.addEventListener("keydown", onKey);
    return () => {
      aside?.removeEventListener("keydown", onKey);
      if (aside?.contains(document.activeElement) || document.activeElement === document.body) {
        document.querySelector<HTMLElement>(`[${PANEL_TOGGLE}="connections"]`)?.focus();
      }
    };
  }, [mobile]);

  // Phones: the paper sheet takes the screen, so the drawer steps aside —
  // two modal layers from different roots would fight over focus
  const paper = usePaperRequest();
  useEffect(() => {
    if (mobile && paper) onCloseRef.current();
  }, [mobile, paper]);

  const { value: panel, error, retry } = useLazyModule(bookNotesPanel);
  // A second failure: a deploy may have renamed the chunk
  const tried = useRef(false);
  async function loadAgain() {
    if (tried.current) window.location.reload();
    tried.current = true;
    retry();
  }

  return (
    <aside ref={asideRef} aria-labelledby={headingId} className={cn("flex h-full w-full flex-col", !mobile && "bg-pane")}>
      <PanelHeader className="pt-2 pr-[12px] pb-1 pl-[20px]" onClose={onClose} closeLabel={t("connections.close")}>
        <h2 id={headingId} ref={headingRef} tabIndex={-1} data-panel-focus className={`${panelTitleClass} outline-none`}>
          {t("connections.title", { book: nameOf(list.book) })}
        </h2>
      </PanelHeader>
      <ScrollArea className="min-h-0 flex-1">
        <LoadError
          failed={!!error}
          message={t("common.loadFailed")}
          onRetry={loadAgain}
          focusAfter={() => headingRef.current}
          className="px-[20px] pt-4"
        />
        {panel ? <panel.BookNotesPanel {...list} onLeave={mobile ? onClose : undefined} /> : !error && <div className="px-[20px] pt-8"><CardSkeleton of="notes" flat /></div>}
      </ScrollArea>
    </aside>
  );
}
