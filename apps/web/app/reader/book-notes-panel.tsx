import type { Annotation } from "@biblestdy/shared";
import { groupForChapter, shelvesOf, spansIn, type NoteSection } from "@biblestdy/shared/note-place";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight, PenLine, Plus } from "lucide-react";
import { useId, useMemo, useRef, useState, type MouseEvent } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useRevalidator } from "react-router";
import { CardSkeleton } from "~/components/list-skeleton";
import { Button, buttonVariants } from "~/components/ui/button";
import { useBookName } from "~/lib/book-name";
import { cn, focusRing } from "~/lib/utils";
// The panel's own words, with its chunk
import "../locales/notes-panel";
import { chapterHeading } from "../notes/chapter-heading";
import { notesHref } from "../notes/list-view";
import { MarginRow } from "../notes/margin-row";
import { openMargin } from "../notes/open-margin";
import { NewNoteChoice } from "../notes/new-note-choice";
import { NoteRow } from "../notes/note-row";
import { PaperSlab } from "../notes/paper-slab";
import { countWritten, inVerseOrder, written, type Written } from "../notes/written";
import { WrittenCount } from "../notes/written-count";
import { usePaperOffered } from "../paper/open-paper";
import type { BookNotesProps } from "./book-notes";
import { useLocalizer } from "./localizer";
import { LoadError } from "./marks-load-error";
import { aboutChapter, writtenElsewhere } from "./note-marks";
import { annotationsQuery, useAllAnnotationsQuery } from "./use-annotations";
import { useAllNotesQuery, useNoteActions } from "./use-notes";

const SECTIONS: NoteSection[] = ["chapter", "book", "rest"];

/**
 * What the Notes panel lists (book-notes has its frame): the notes and margin
 * notes on this chapter, on the whole book and on its other chapters, each once
 * (note-place), the chapter's in verse order. Grouped from the loaded lists of
 * all, so turning to the next chapter regroups without a request.
 */
export function BookNotesPanel({ translationId, translations, book, chapter, onOpenNote, onLeave }: BookNotesProps) {
  const { t } = useTranslation();
  const id = useId();
  const nameOf = useBookName();
  const { notes, loaded: notesLoaded, failed, retry } = useAllNotesQuery(true);
  const margins = useAllAnnotationsQuery(true);
  // What is written beside the open text shows at once: the chapter's own list
  // is the newer one
  const { data: here } = useQuery(annotationsQuery(translationId, book, chapter));
  const items = useMemo(() => {
    const isHere = (a: Annotation) => a.translationId === translationId && a.book === book && a.chapter === chapter;
    return written(notes, here ? [...margins.annotations.filter((a) => !isHere(a)), ...here] : margins.annotations);
  }, [notes, margins.annotations, here, translationId, book, chapter]);
  const loaded = notesLoaded && margins.loaded;
  const localizer = useLocalizer(translationId);
  const offered = usePaperOffered();
  const { create } = useNoteActions();
  const [choosing, setChoosing] = useState(false);

  // A translation we can't name is left out, never shown as its raw id (#262)
  const abbrOf = useMemo(() => {
    const names = new Map(translations.map((x) => [x.id, x.abbreviation]));
    return (tr: string) => names.get(tr) ?? "";
  }, [translations]);
  const abbr = abbrOf(translationId);
  const groups = useMemo(() => {
    const at = { book, chapter, abbr };
    const found = groupForChapter(items, at, abbrOf);
    return { ...found, chapter: inVerseOrder(found.chapter, at, { spansIn }, abbrOf) };
  }, [items, book, chapter, abbr, abbrOf]);
  const count = useMemo(() => countWritten(items.filter((w) => shelvesOf(w).includes(book))), [items, book]);
  const about = aboutChapter(book, chapter, abbr);

  const navigate = useNavigate();
  const { revalidate } = useRevalidator();
  /** To a margin note's verse. Within the open chapter a new verse in
   * the address loads nothing: its translation is asked for first. */
  function leave(e: MouseEvent, margin: Annotation) {
    if (margin.translationId === translationId || margin.book !== book || margin.chapter !== chapter) return onLeave?.();
    e.preventDefault();
    void revalidate().then(() => {
      onLeave?.();
      void navigate(openMargin(margin).to);
    });
  }

  const creating = useRef(false);
  /** A blank note about this chapter, beside the text. */
  async function write() {
    setChoosing(false);
    if (creating.current) return;
    creating.current = true;
    const created = await create({ about });
    creating.current = false;
    if (created) onOpenNote(created.id);
  }

  if (!loaded) return <div className="px-[20px] pt-8"><CardSkeleton of="notes" flat /></div>;
  if (failed && notes.length === 0)
    return (
      <LoadError
        failed
        message={t("notes.loadError")}
        onRetry={retry}
        focusAfter={() => document.querySelector<HTMLElement>("[data-panel-focus]")}
        className="px-[20px] pt-4"
      />
    );

  const heading: Record<NoteSection, string> = {
    chapter: chapterHeading(t, book, chapter),
    book: t("notesHome.wholeBook"),
    rest: t(book === "PSA" ? "notesHome.otherPsalms" : "notesHome.otherChapters"),
  };
  const row = (item: Written, section: NoteSection) => {
    if (item.kind === "margin")
      return (
        <li key={item.id} className="row-hairline">
          <MarginRow
            margin={item.margin}
            variant="panel"
            onLeave={(e) => leave(e, item.margin)}
            localizer={localizer}
            writtenIn={item.margin.translationId === translationId ? undefined : abbrOf(item.margin.translationId)}
          />
        </li>
      );
    const n = item.note;
    const within = section === "chapter" ? { book, chapter } : { book };
    return (
      <li key={n.id} className="row-hairline">
        <NoteRow
          note={n}
          variant="panel"
          localizer={localizer}
          within={within}
          writtenIn={writtenElsewhere(n, translationId, within, localizer).map(abbrOf).filter(Boolean)}
          onOpen={() => onOpenNote(n.id)}
        />
      </li>
    );
  };
  // Not known when the margin notes didn't load
  const nothing = count.notes + count.margins === 0 && !margins.failed;

  return (
    <div className="px-[20px] pb-8 font-sans">
      <LoadError failed={margins.failed} message={t("notesHome.marginsFailed")} onRetry={margins.retry} className="pt-2 pb-5" />
      <div className="flex flex-col gap-8">
        {nothing ? (
          <div className="flex flex-col gap-3 pt-2">
            <p className="pb-2 font-serif text-reading text-pretty">
              {t(offered ? "notesPanel.emptyBookPaper" : "notesHome.bookEmpty", { book: nameOf(book) })}
            </p>
            <PaperSlab variant="button" place={about} className="w-full" />
            <Button variant={offered === false ? "paper" : "soft"} size="xl" className="w-full" onClick={() => void write()}>
              <PenLine aria-hidden />
              {t("notesHome.write")}
            </Button>
          </div>
        ) : (
          <div className="flex flex-col items-start gap-5">
            <p className="text-phone text-muted-foreground">
              {!margins.failed && <WrittenCount {...count} />}
            </p>
            <Button variant="soft" size="touch" onClick={() => (offered ? setChoosing(true) : void write())}>
              <Plus aria-hidden />
              {t("notesHome.newNote")}
            </Button>
          </div>
        )}

        {!nothing &&
          SECTIONS.map((section) => {
            const list = groups[section];
            if (list.length === 0 && (section !== "chapter" || margins.failed)) return null;
            return (
              <section key={section} aria-labelledby={`${id}-${section}`}>
                <Heading id={`${id}-${section}`} to={section === "chapter" ? notesHref({ kind: "passage", book, chapter }) : undefined}>
                  {heading[section]}
                </Heading>
                {list.length === 0 ? (
                  <p className="pt-1 font-serif text-phone text-muted-foreground">
                    {t(book === "PSA" ? "notesPanel.emptyPsalm" : "notesPanel.emptyChapter", { n: chapter })}
                  </p>
                ) : (
                  <ul className="-mx-[12px] flex flex-col">{list.map((n) => row(n, section))}</ul>
                )}
              </section>
            );
          })}

        <Link to="/notes" className={cn(buttonVariants({ variant: "ghost", size: "touch" }), "-ml-[12px] self-start px-[12px]")}>
          {t("notesHome.all")}
          <ChevronRight aria-hidden />
        </Link>

        <NewNoteChoice open={choosing} onOpenChange={setChoosing} about={about} onWrite={() => void write()} />
      </div>
    </div>
  );
}

/** `to`: its page in Notes. */
function Heading({ id, to, children }: { id: string; to?: string; children: React.ReactNode }) {
  return (
    <h3 id={id} className="font-serif text-reading font-medium text-muted-foreground">
      {to === undefined ? (
        children
      ) : (
        <Link
          to={to}
          className={cn("answers -mx-1 inline-flex min-h-12 items-center gap-1 rounded-sm px-1 underline-offset-4 hover:text-foreground hover:underline active:text-foreground pointer-fine:min-h-8", focusRing)}
        >
          {children}
          <ChevronRight aria-hidden className="size-4 shrink-0" />
        </Link>
      )}
    </h3>
  );
}
