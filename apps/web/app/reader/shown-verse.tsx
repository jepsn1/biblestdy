import { resolveInChapter, type ScriptureRef, type Translation } from "@biblestdy/shared";
import { localRef } from "@biblestdy/shared/versification";
import { useQuery } from "@tanstack/react-query";
import { useContext, useEffect, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import { bookLocale, useBookName } from "~/lib/book-name";
import { useFumsView } from "~/lib/fums";
import { api } from "~/lib/query";
import { chipLabel, referenceLabel } from "~/lib/reference-label";
import "../locales/note-links";
import { useReadingTranslationId } from "../notes/add-reference";
import { useSeen } from "./clipping-view";
import { ScriptureRefContext } from "./ref-context";

/** Verses at most; the rest is a press away. */
const MOST = 30;

/**
 * A verse's text in the note, under its reference (owner, 2026-12-27): a quiet
 * quotation, a thin line beside it and where it is from. No paper: that is an
 * annotation's (clipping-view). In the translation being read, as the chip's
 * preview; fetched when it nears the screen, never saved in the note.
 */
export function ShownVerse({ scripture }: { scripture: ScriptureRef }) {
  const { t, i18n } = useTranslation();
  const locale = bookLocale(i18n.language);
  const nameOf = useBookName();
  const { chapterQuery, retryWhenLimited, showVerses } = useContext(ScriptureRefContext).kit.bible;
  const box = useRef<HTMLSpanElement>(null);
  const near = useSeen(box, "600px");
  const onScreen = useSeen(box, "0px");
  const translationId = useReadingTranslationId();
  const { data: translations } = useQuery({ queryKey: ["translations"], queryFn: () => api<Translation[]>("/api/translations"), staleTime: Infinity });
  const translation = translations?.find((x) => x.id === translationId);
  const abbr = translation?.abbreviation ?? "";
  const local = useMemo(() => (translations ? localRef(scripture, abbr) : undefined), [translations, scripture, abbr]);
  const at = local?.ref ?? scripture;
  const { data: chapter, error, fetchStatus } = useQuery({
    ...chapterQuery(translationId ?? "", at),
    ...retryWhenLimited,
    enabled: near && !!translationId && !!local,
  });
  const found = chapter && local ? resolveInChapter(local.ref, chapter) : null;
  const all = found && found !== "notInTranslation" ? chapter!.verses.filter((v) => v.verse >= found.startVerse && v.verse <= found.endVerse) : [];
  const verses = all.slice(0, MOST);
  const more = all.length > MOST || (at.endChapter !== undefined && at.endChapter > at.chapter);
  const count = verses.length;
  useFumsView(onScreen && count ? chapter : null);
  useEffect(() => (count ? showVerses(count) : undefined), [count, showVerses]);

  const status = (error as { init?: ResponseInit } | null)?.init?.status;
  const gone = local === null || found === "notInTranslation" || status === 404;
  const why = gone
    ? t("note.refNotIn", { ref: referenceLabel(scripture, nameOf, locale), abbr })
    : fetchStatus === "paused" || (error && !navigator.onLine)
      ? t("noteLinks.offline")
      : error
        ? t("note.refPreviewFailed")
        : null;
  return (
    <span ref={box} className="block">
      <span data-scripture="" lang={translation?.language} className="block">
        {count
          ? verses.map((v) => (
              <span key={v.verse} data-verse={v.verse}>
                <sup>{v.label ?? v.verse}</sup>
                {v.text}{" "}
              </span>
            ))
          : null}
        {count > 0 && more && "…"}
        {!count && <span className="font-sans text-control text-muted-foreground">{why ?? t("note.refLoading")}</span>}
      </span>
      <span className="verse-shown-from">
        {chipLabel(scripture, locale)}
        {abbr && ` · ${abbr}`}
      </span>
    </span>
  );
}
