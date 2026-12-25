import type { Note } from "@biblestdy/shared";
import { bookCounts, groupForChapter, type NoteSection } from "@biblestdy/shared/note-place";
import { ChevronRight, PenLine, Plus } from "lucide-react";
import { useId, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { ListSkeleton } from "~/components/list-skeleton";
import { Button, buttonVariants } from "~/components/ui/button";
import { useBookName } from "~/lib/book-name";
import { cn, focusRing } from "~/lib/utils";
// The panel's own words, with its chunk
import "../locales/notes-panel";
import { chapterHeading } from "../notes/about-label";
import { NewNoteChoice } from "../notes/new-note-choice";
import { NoteRow } from "../notes/note-row";
import { PaperSlab } from "../notes/paper-slab";
import { usePaperOffered } from "../paper/open-paper";
import type { BookNotesProps } from "./book-notes";
import { useLocalizer } from "./localizer";
import { LoadError } from "./marks-load-error";
import { aboutChapter, writtenElsewhere } from "./note-marks";
import { chapterTopics, useConnections } from "./use-connections";
import { useAllNotesQuery, useNoteActions } from "./use-notes";

const SECTIONS: NoteSection[] = ["chapter", "book", "rest", "mentioned"];

/**
 * What the Notes panel lists (book-notes has its frame): the notes on this
 * chapter, on the whole book, on its other chapters, and those about another
 * book that cite this one — each once (note-place). Grouped from the loaded
 * all-notes list, so turning to the next chapter regroups without a request.
 */
export function BookNotesPanel({ translationId, translations, book, chapter, onOpenNote, mobile = false }: BookNotesProps) {
  const { t } = useTranslation();
  const id = useId();
  const nameOf = useBookName();
  const { notes, loaded, failed, retry } = useAllNotesQuery(true);
  const connections = useConnections(translationId, book, chapter, true);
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
  const groups = useMemo(() => groupForChapter(notes, { book, chapter, abbr }, abbrOf), [notes, book, chapter, abbr, abbrOf]);
  const { onShelf, mentioned } = useMemo(() => bookCounts(notes, book), [notes, book]);
  const topics = chapterTopics(groups.chapter, connections);
  const about = aboutChapter(book, chapter, abbr);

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

  if (!loaded) return <ListSkeleton sections={[3, 2]} className="p-2 pt-3" />;
  if (failed && notes.length === 0)
    return (
      <LoadError
        failed
        message={t("notes.loadError")}
        onRetry={retry}
        focusAfter={() => document.querySelector<HTMLElement>("[data-panel-focus]")}
        className="px-4 pt-4"
      />
    );

  const heading: Record<NoteSection, string> = {
    chapter: chapterHeading(t, book, chapter),
    book: t("notesHome.wholeBook"),
    rest: t(book === "PSA" ? "notesHome.otherPsalms" : "notesHome.otherChapters"),
    mentioned: t("notesHome.mentioned"),
  };
  const row = (n: Note, section: NoteSection) => {
    const within = section === "chapter" ? { book, chapter } : { book };
    return (
      <li key={n.id}>
        <NoteRow
          note={n}
          variant="panel"
          localizer={localizer}
          within={within}
          bookLabel={n.about && n.about.book !== book ? t("notesHome.from", { book: nameOf(n.about.book) }) : undefined}
          writtenIn={writtenElsewhere(n, translationId, within, localizer).map(abbrOf).filter(Boolean)}
          onOpen={() => onOpenNote(n.id)}
        />
      </li>
    );
  };
  const target = mobile ? "min-h-[48px]" : "min-h-[40px] pointer-coarse:min-h-[48px]";
  const nothing = onShelf === 0 && mentioned === 0;

  return (
    <div className="flex flex-col gap-6 px-1 pt-3 pb-4 font-sans">
      {nothing ? (
        <div className="flex flex-col gap-3 px-3">
          <p className="font-serif text-reading text-pretty">
            {t(offered ? "notesPanel.emptyBookPaper" : "notesHome.bookEmpty", { book: nameOf(book) })}
          </p>
          <PaperSlab variant="button" place={about} className="w-full" />
          <Button variant={offered === false ? "default" : "outline"} size="xl" className="w-full" onClick={() => void write()}>
            <PenLine aria-hidden />
            {t("notesHome.write")}
          </Button>
        </div>
      ) : (
        <div className="flex flex-col items-start gap-3 px-3">
          <p className="text-phone text-muted-foreground">
            {[
              onShelf > 0 && t("notesHome.count", { count: onShelf }),
              mentioned > 0 && t(onShelf > 0 ? "notesHome.mentions" : "notesPanel.mentionedOnly", { count: mentioned }),
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <Button variant="outline" size="touch" onClick={() => (offered ? setChoosing(true) : void write())}>
            <Plus aria-hidden />
            {t("notesHome.newNote")}
          </Button>
        </div>
      )}

      {!nothing &&
        SECTIONS.map((section) => {
          const list = groups[section];
          if (list.length === 0 && section !== "chapter") return null;
          return (
            <section key={section} aria-labelledby={`${id}-${section}`}>
              <Heading id={`${id}-${section}`}>{heading[section]}</Heading>
              {list.length === 0 ? (
                <p className="px-3 font-serif text-phone text-muted-foreground italic">
                  {t(book === "PSA" ? "notesPanel.emptyPsalm" : "notesPanel.emptyChapter", { n: chapter })}
                </p>
              ) : (
                <ul className="flex flex-col">{list.map((n) => row(n, section))}</ul>
              )}
            </section>
          );
        })}

      {topics.length > 0 && (
        <section aria-labelledby={`${id}-topics`}>
          <Heading id={`${id}-topics`}>{t("notesHome.topics")}</Heading>
          {/* Links to the Notes page filtered by each */}
          <ul className="flex flex-wrap gap-2 px-3 pt-1">
            {topics.map((topic) => (
              <li key={topic.id}>
                <Link
                  to={`/notes?topic=${encodeURIComponent(topic.name)}`}
                  className={cn(
                    "inline-flex items-center rounded-full border border-border bg-muted/50 px-4 text-phone text-muted-foreground hover:text-foreground",
                    target,
                    focusRing,
                  )}
                >
                  {topic.name}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <Link to="/notes" className={cn(buttonVariants({ variant: "ghost", size: "touch" }), "self-start px-3")}>
        {t("notesHome.all")}
        <ChevronRight aria-hidden />
      </Link>

      <NewNoteChoice open={choosing} onOpenChange={setChoosing} about={about} onWrite={() => void write()} />
    </div>
  );
}

function Heading({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <h3 id={id} className="px-3 pb-1 text-control font-semibold tracking-wide text-muted-foreground uppercase">
      {children}
    </h3>
  );
}
