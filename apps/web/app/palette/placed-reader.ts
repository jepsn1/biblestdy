import type { Translation } from "@biblestdy/shared";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { useNavigate } from "react-router";
import { api } from "~/lib/query";
import { useReadingTranslationId } from "../notes/add-reference";
import { adjacentChapter, chapterHref, readingPlace, schemeOf } from "../reader/chapter-nav";
import { switchTab } from "../tabs/tab-history";
import { lastReadPage } from "../tabs/tabs";
import { memory } from "../tabs/use-tab-spot";
import type { ReaderActions } from "./commands";
import { askReader, type ReaderAsk } from "./reader-ask";

/**
 * The reader as the Search page knows it: the chapter last read, in the
 * translation last read. Read itself is not on screen, so what only it can do
 * opens it first, where it was left, and asks (reader-ask.ts).
 */
export function usePlacedReader(): { reader: ReaderActions; toRead: (ask?: ReaderAsk) => void } {
  const navigate = useNavigate();
  const { data: translations } = useQuery({
    queryKey: ["translations"],
    queryFn: () => api<Translation[]>("/api/translations"),
    staleTime: Infinity,
  });
  const translationId = useReadingTranslationId() ?? "";

  return useMemo(() => {
    const toRead = (ask?: ReaderAsk) => {
      if (ask) askReader(ask);
      const href = memory.href("read") ?? lastReadPage(localStorage.getItem("lastRead"));
      switchTab("read", href, href, navigate);
    };
    const { book, chapter } = readingPlace() ?? { book: "JHN", chapter: 3 };
    const scheme = schemeOf(translations?.find((tr) => tr.id === translationId)?.abbreviation);
    const beside = (dir: -1 | 1) => {
      const to = adjacentChapter({ book, chapter }, dir, scheme);
      return to && chapterHref(to);
    };
    // The verse at the top of the text, as when the reader itself is asked
    const verse = memory.recall("read", chapterHref({ book, chapter }))?.verse ?? 1;
    const marginNotesOpen = localStorage.getItem("marginNotes") === "1"; // as routes/read.tsx keeps it
    const reader: ReaderActions = {
      book,
      chapter,
      translations: translations ?? [],
      translationId,
      switchTranslation: (id) => toRead((r) => r.switchTranslation(id)),
      // It says "Show …" here: never the other way
      toggleConnections: () => toRead((r) => r.connectionsOpen || r.toggleConnections()),
      connectionsOpen: false,
      toggleMarginNotes: () => toRead((r) => r.marginNotesOpen === marginNotesOpen && r.toggleMarginNotes()),
      marginNotesOpen,
      prevHref: beside(-1),
      nextHref: beside(1),
      compareAt: translationId ? { translationId, book, chapter, startVerse: verse, endVerse: verse } : null,
    };
    return { reader, toRead };
  }, [navigate, translations, translationId]);
}
