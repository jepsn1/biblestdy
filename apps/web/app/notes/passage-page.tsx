import { chapterCount, resolveInChapter, type Annotation, type Highlight, type Reference } from "@biblestdy/shared";
import { useQuery } from "@tanstack/react-query";
import { BookOpen, ChevronDown, PenLine } from "lucide-react";
import { useId, useMemo, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { Skeleton } from "~/components/ui/skeleton";
import { Button, buttonVariants } from "~/components/ui/button";
import { bookLocale, useBookName } from "~/lib/book-name";
import { useFumsView } from "~/lib/fums";
import { useColorName } from "~/lib/highlight-labels";
import { showVerses } from "~/lib/print-limit";
import { referenceLabel } from "~/lib/reference-label";
import { cn } from "~/lib/utils";
import "../locales/compare"; // PassageText's "verse 28", read out
import "../locales/notes-home";
import { chapterQuery, retryWhenLimited } from "../reader/chapter-cache";
import { passageLines } from "../reader/chapter-layout";
import { useTranslations } from "../reader/localizer";
import { MarkGlyph } from "../reader/mark-row";
import { LoadError } from "../reader/marks-load-error";
import { PassageText } from "../reader/passage-text";
import { ScriptureCredit } from "../reader/scripture-credit";
import { useReadingTranslationId } from "./add-reference";
import { useNoteList } from "./list-context";
import type { PassageView } from "./list-view";
import { NoteGroup, NoteRows } from "./note-rows";
import { openInBible } from "./open-in-bible";
import { markAnchor, marksOf, passageGroups, passageMarks, type Mark } from "./passage-list";
import type { Shelves } from "./use-shelves";
import { readHref } from "./read-href";
import { marginPlace, type Written, type WrittenNote } from "./written";

/** More verses than this, and they are folded: what is written comes first. */
const MOST_VERSES = 3;

/** The page's place as a reference; "to the chapter's end" by its last verse. */
export function passageRef(view: PassageView, shelves: Shelves | null): Reference {
  const { book, chapter, verse, endVerse } = view;
  if (verse === undefined) return { book, chapter };
  const end = endVerse === Infinity ? shelves?.verses(book, chapter) : endVerse;
  return { book, chapter, verse, ...(end !== undefined && end > verse && { endVerse: end }) };
}

/**
 * What you wrote on a chapter, or on verses in it: what a reader of a printed
 * Bible looks up. The verses, the notes on them and the way to a new one, the
 * notes on the rest of the chapter. Annotations are no notes: they have a group
 * of their own after them; what is only marked stands last, folded.
 */
export function PassageNotes({
  view,
  notes,
  margins,
  annotations,
  marginsFailed,
  onRetryMargins,
  highlights,
  highlightsFailed,
  onRetryHighlights,
}: {
  view: PassageView;
  notes: readonly WrittenNote[];
  /** Annotations with words. */
  margins: readonly Written[];
  /** All of them, pen marks too. */
  annotations: readonly Annotation[];
  marginsFailed: boolean;
  onRetryMargins: () => Promise<unknown>;
  highlights: readonly Highlight[];
  highlightsFailed: boolean;
  onRetryHighlights: () => Promise<unknown>;
}) {
  const { t, i18n } = useTranslation();
  const nameOf = useBookName();
  const { shelves, onWrite } = useNoteList();
  const { book, chapter, verse } = view;
  const { on, whole, rest } = useMemo(() => passageGroups(notes, view, shelves), [notes, view, shelves]);
  const written = useMemo(() => {
    const at = passageGroups(margins, view, shelves);
    return [...at.on, ...at.whole, ...at.rest];
  }, [margins, view, shelves]);
  const marks = useMemo(() => passageMarks(marksOf(highlights, annotations), view, shelves), [highlights, annotations, view, shelves]);
  const chapterName = referenceLabel({ book, chapter }, nameOf, bookLocale(i18n.language));
  const verses = shelves.verses(book, chapter);
  const within = { book, chapter };
  const quiet = (words: string) => <p className="font-serif text-reading text-muted-foreground">{words}</p>;

  if (verses === 0) return quiet(t("notesHome.hasChapters", { book: nameOf(book), count: chapterCount(book, shelves.scheme) }));
  const beyond = verse !== undefined && verse > verses;
  const ref = passageRef(view, shelves);
  const label = referenceLabel(ref, nameOf, bookLocale(i18n.language));
  const write = (
    <Button variant="raised" size="xl" data-write-here="" className="self-stretch sm:self-start" onClick={() => onWrite({ ...ref, chapter }, label)}>
      <PenLine aria-hidden />
      <span className="min-w-0 break-words hyphens-auto">{t("notesHome.writeOn", { place: label })}</span>
    </Button>
  );
  /** The notes on the place itself, or that there are none, and the way to one. */
  const here = (items: readonly WrittenNote[], none: string) => (id: string) => (
    <div className="flex min-w-0 flex-col gap-4">
      {items.length ? <NoteRows items={items} labelledBy={id} within={within} /> : <div className="@min-[60rem]:pt-5">{quiet(none)}</div>}
      {write}
    </div>
  );
  return (
    <>
      {beyond ? (
        quiet(t("notesHome.hasVerses", { chapter: chapterName, count: verses }))
      ) : verse !== undefined ? (
        <>
          <VerseWords key={`${book}${chapter}.${verse}`} place={ref} />
          <NoteGroup title={t(ref.endVerse ? "notesHome.onVerses" : "notesHome.onVerse")}>{here(on, t(ref.endVerse ? "notesHome.noneOnVerses" : "notesHome.noneOnVerse"))}</NoteGroup>
        </>
      ) : whole.length ? (
        <NoteGroup title={t("notesHome.wholeChapter")}>{here(whole, "")}</NoteGroup>
      ) : (
        <div className="flex flex-col gap-4">
          {!rest.length && quiet(t("notesHome.noneOnChapter"))}
          {write}
        </div>
      )}
      {/* A chapter with nothing on the whole of it is one list, under the title */}
      {rest.length > 0 && (
        <NoteGroup title={t("notesHome.restOf", { chapter: chapterName.replace(/ /g, "\u00a0") })} bare={verse === undefined && !whole.length}>
          {(id) => <NoteRows items={rest} labelledBy={id} within={within} />}
        </NoteGroup>
      )}
      {(marginsFailed || written.length > 0) && (
        <NoteGroup title={[t("notesHome.annotations"), !marginsFailed && written.length].filter(Boolean).join("\u00a0· ")}>
          {(id) => (
            <div data-passage-annotations="" className="min-w-0">
              <LoadError failed={marginsFailed} message={t("notesHome.marginsFailed")} onRetry={onRetryMargins} className={written.length ? "pb-3" : undefined} />
              {written.length > 0 && <NoteRows items={written} labelledBy={id} />}
            </div>
          )}
        </NoteGroup>
      )}
      <div className="empty:hidden">
        <LoadError failed={highlightsFailed} message={t("notesHome.highlightsFailed")} onRetry={onRetryHighlights} />
        {marks.length > 0 && <Marks marks={marks} />}
      </div>
      <Link to={readHref({ book, chapter, ...(!beyond && ref) })} className={cn(buttonVariants({ variant: "raised", size: "xl" }), "self-stretch sm:self-start")}>
        <BookOpen aria-hidden />
        {t("notesHome.read", { chapter: chapterName })}
      </Link>
    </>
  );
}

/** The verses themselves in the reading translation, set as the reader sets
 * them, with their rights line. */
function VerseWords({ place }: { place: Reference }) {
  const { t, i18n } = useTranslation();
  const [all, setAll] = useState(false);
  const readingId = useReadingTranslationId();
  const { data: translations } = useTranslations();
  const translation = translations?.find((x) => x.id === readingId);
  const chapter = { book: place.book, chapter: place.chapter ?? 1 };
  const { data, isError, refetch } = useQuery({ ...chapterQuery(readingId ?? "", chapter), ...retryWhenLimited, enabled: !!readingId });
  useFumsView(data);
  const at = data && resolveInChapter({ ...place, ...chapter }, data);
  if (isError) return <LoadError failed message={t("notesHome.textFailed")} onRetry={refetch} />;
  if (!data)
    return (
      <div aria-hidden className="flex max-w-[40rem] flex-col gap-3 pt-1">
        <Skeleton className="h-5 w-full" />
        <Skeleton className="h-5 w-2/3" />
      </div>
    );
  if (!at || at === "notInTranslation")
    return <p className="font-serif text-reading text-muted-foreground">{t("notesHome.notInTranslation", { abbr: translation?.abbreviation ?? "" })}</p>;
  const shown = data.verses.filter((v) => v.verse >= at.startVerse && v.verse <= at.endVerse);
  const cut = !all && shown.length > MOST_VERSES;
  const to = cut ? shown[MOST_VERSES - 1].verse : at.endVerse;
  return (
    <div data-passage-words="" className="flex flex-col items-start gap-2">
      <PassageText
        passageLines={passageLines}
        showVerses={showVerses}
        parts={[{ chapter: data, from: at.startVerse, to }]}
        language={translation?.language ?? "en"}
        numberSep={bookLocale(i18n.language) === "da" ? "," : ":"}
      />
      {cut && (
        <Button variant="ghost" size="touch" className="-ml-[12px]" onClick={() => setAll(true)}>
          {t("notesHome.showVerses", { n: shown.length })}
        </Button>
      )}
      <ScriptureCredit quoted={translation && [translation.abbreviation]} />
    </div>
  );
}

/** "Highlights · 3": highlights and pen marks without words, closed. */
function Marks({ marks }: { marks: readonly Mark[] }) {
  const { t } = useTranslation();
  const id = useId();
  const [open, setOpen] = useState(false);
  const { layout } = useNoteList();
  return (
    <section aria-labelledby={id} data-passage-marks="" className="flex flex-col gap-2.5">
      <h2 id={id} className="-ml-[12px] max-w-[calc(100%+12px)] self-start">
        <Button variant="ghost" size="touch" aria-expanded={open} onClick={() => setOpen(!open)} className="px-[12px] text-muted-foreground aria-expanded:bg-transparent aria-expanded:hover:bg-wash">
          <span className="min-w-0 break-words hyphens-auto">
            {t("notesHome.highlights")} · {marks.length}
          </span>
          <ChevronDown aria-hidden className={cn("transition-transform duration-150 motion-reduce:transition-none", open && "rotate-180")} />
        </Button>
      </h2>
      {open && (
        <ul aria-labelledby={id} className={cn("flex flex-col", layout === "pane" ? "-mx-[12px]" : "surface-card p-[8px]")}>
          {marks.map((mark) => (
            <li key={mark.id} className="row-hairline min-w-0">
              <MarkLine mark={mark} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function MarkLine({ mark }: { mark: Mark }): ReactNode {
  const { t, i18n } = useTranslation();
  const nameOf = useBookName();
  const { title } = useColorName();
  const { shelves } = useNoteList();
  const at = markAnchor(mark);
  const label = referenceLabel(marginPlace(at, shelves.localizer), nameOf, bookLocale(i18n.language));
  const abbr = shelves.abbrOf(at.translationId);
  return (
    <Link {...openInBible(at)} className="row-answers flex min-h-14 items-start gap-[12px] rounded-control p-[12px] outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset">
      <MarkGlyph kind={mark.kind === "highlight" ? { type: "highlight", color: mark.highlight.color } : { type: "pen", mark: mark.pen.mark ?? null, text: false }} className="mt-[0.4em] size-3.5" />
      <span className="flex min-w-0 flex-col gap-1">
        {at.quote && <span className="line-clamp-2 max-w-[40rem] font-serif text-phone break-words">{at.quote}</span>}
        <span className="text-control text-muted-foreground tabular-nums">
          {[label, mark.kind === "highlight" ? title(mark.highlight.color) : t("notesHome.penMark"), abbr !== shelves.localizer.abbr && abbr].filter(Boolean).join(" · ")}
        </span>
      </span>
    </Link>
  );
}
