import type { Annotation, Chapter, Highlight, Translation } from "@biblestdy/shared";
import { canonicalRef } from "@biblestdy/shared/versification";
import { skipToken, useQuery } from "@tanstack/react-query";
import { useCallback, useContext, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useColorName } from "~/lib/highlight-labels";
import { pageMarks, type MarkKind, type PageMark } from "../notes/page-marks";
import { ScriptureRefContext } from "./ref-context";

/**
 * The open chapter's marks for the note's `@` menu and "Insert verse" (#191) —
 * from the reader's own caches (loaded already; never fetched here — by
 * key, not by importing the reader's hooks, which would split /read's
 * first-paint chunks). Off the reader: none.
 */
export function usePageMarks(): PageMark[] {
  const { page } = useContext(ScriptureRefContext);
  const tid = page?.translationId ?? "";
  const book = page?.book ?? "";
  const ch = page?.chapter ?? 0;
  const highlights = useQuery<Highlight[]>({ queryKey: ["highlights", tid, book, ch], queryFn: skipToken }).data;
  const annotations = useQuery<Annotation[]>({ queryKey: ["annotations", tid, book, ch], queryFn: skipToken }).data;
  const chapter = useQuery<Chapter>({ queryKey: ["chapter", tid, book, ch], queryFn: skipToken }).data;
  const translations = useQuery<Translation[]>({ queryKey: ["translations"], queryFn: skipToken }).data;
  const abbr = translations?.find((tr) => tr.id === tid)?.abbreviation ?? "";
  return useMemo(
    () => (page ? pageMarks(highlights ?? EMPTY_H, annotations?.filter((a) => a.translationId === tid) ?? EMPTY_A, chapter, (r) => canonicalRef(r, abbr)) : []),
    [page, highlights, annotations, chapter, abbr, tid],
  );
}
const EMPTY_H: Highlight[] = [];
const EMPTY_A: Annotation[] = [];

/** One way of marking, in words: "Highlight (gold)", "Underline, with text". */
export function useKindName() {
  const { t } = useTranslation();
  const { name } = useColorName();
  return useCallback(
    (k: MarkKind) =>
      k.type === "highlight"
        ? t("note.markHighlight", { color: name(k.color) })
        : `${t(k.mark ? `marks.${k.mark}` : "marks.label")}${k.text ? `, ${t("marks.text").toLocaleLowerCase()}` : ""}`,
    [t, name],
  );
}

/** How a page mark is marked, in words (every kind it has). */
export function useMarkKind() {
  const one = useKindName();
  return useCallback((m: PageMark) => m.kinds.map(one).join(" · "), [one]);
}
