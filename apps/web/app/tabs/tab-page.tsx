import type { ReactNode, RefObject } from "react";
import { useTranslation } from "react-i18next";
import { BackLink, PageTitle } from "~/components/page-header";
import { ScrollArea, ScrollContent } from "~/components/ui/scroll-area";
import { bookLocale } from "~/lib/book-name";
import { chipLabel } from "~/lib/reference-label";
import { readingHref, readingPlace } from "../reader/chapter-nav";
import "../locales/tabs";

/**
 * The frame of the Search and Settings pages: title, one column, and room at the
 * end for the bottom row (`--bar-bottom`). From 640 up there is no row, so the
 * way back to the text stands over the title, as on the Notes page.
 */
export function TabPage({ title, viewportRef, children }: { title: string; /** What scrolls: for its place, and to go to the top. */ viewportRef?: RefObject<HTMLDivElement | null>; children?: ReactNode }) {
  const { t, i18n } = useTranslation();
  const place = readingPlace();
  return (
    <main className="h-dvh overflow-hidden bg-page pt-(--safe-top) pr-(--safe-right) pl-(--safe-left)">
      <ScrollArea viewportRef={viewportRef} className="h-full">
        <ScrollContent className="tab-page @container mx-auto flex w-full max-w-[40rem] flex-col gap-7 px-[min(1.25rem,24px)] pt-2 md:px-[40px] md:pt-4">
          <div className="flex flex-col gap-1">
            <div className="flex max-sm:hidden">
              <BackLink to={readingHref()}>
                {place ? chipLabel({ book: place.book, chapter: place.chapter }, bookLocale(i18n.language)) : t("tabs.read")}
              </BackLink>
            </div>
            <PageTitle>{title}</PageTitle>
          </div>
          {children}
        </ScrollContent>
      </ScrollArea>
    </main>
  );
}
