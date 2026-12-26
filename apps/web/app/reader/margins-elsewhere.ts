import { resolveInChapter, words, type Annotation, type Chapter } from "@biblestdy/shared";
import { useMemo } from "react";
import { useLocalizer, useTranslations, type Localizer } from "./localizer";

/** A margin note written in another translation, on its verses here: whole
 * ones, the words it was put at are only there. */
export type MarginElsewhere = Annotation & { /** "WEB"; "" = unknown. */ writtenIn: string };

/** Where they stand in this chapter; one whose verse isn't here is left out
 * (it is still in Notes). Pure; tested. */
export function placeElsewhere(rows: readonly Annotation[], chapter: Chapter, localize: Localizer, abbrOf: (id: string) => string): MarginElsewhere[] {
  return rows.flatMap((row) => {
    const ref = { book: row.book, chapter: row.chapter, verse: row.startVerse, ...(row.endVerse > row.startVerse && { endVerse: row.endVerse }) };
    const here = localize.fromTranslation(ref, row.translationId)?.ref;
    const at = here && resolveInChapter(here, chapter);
    if (!at || at === "notInTranslation") return [];
    const last = chapter.verses.find((v) => v.verse === at.endVerse);
    return [
      {
        ...row,
        chapter: chapter.chapter,
        startVerse: at.startVerse,
        startWord: 0,
        endVerse: at.endVerse,
        endWord: Math.max(0, words(last?.text ?? "").length - 1),
        writtenIn: abbrOf(row.translationId),
      },
    ];
  });
}

/** None until the verse-number map is in: late rather than on a wrong verse. */
export function useMarginsElsewhere(rows: readonly Annotation[], chapter: Chapter): MarginElsewhere[] {
  const localize = useLocalizer(chapter.translationId, rows.length > 0);
  const { data: translations } = useTranslations();
  return useMemo(
    () => (localize && rows.length ? placeElsewhere(rows, chapter, localize, (id) => translations?.find((t) => t.id === id)?.abbreviation ?? "") : NONE),
    [rows, chapter, localize, translations],
  );
}
const NONE: MarginElsewhere[] = [];
