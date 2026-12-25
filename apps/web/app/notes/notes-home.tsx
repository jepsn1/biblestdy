import type { Note, Tag } from "@biblestdy/shared";
import { ChevronRight } from "lucide-react";
import { useId, useMemo, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { useBookName } from "~/lib/book-name";
import { cn, focusRing } from "~/lib/utils";
import { usePaperOffered } from "../paper/open-paper";
import "../locales/notes-home";
import { bookShelves, type BookShelf } from "./book-shelves";
import { useNoteList } from "./list-context";
import { GhostLine, NoteGroup, NoteRows, useShelfName } from "./note-rows";
import { PageEdges } from "./page-edges";

/** With fewer notes than this the notes themselves are shown, no index. */
export const FEW_NOTES = 6;

/** Topics shown before "Show all". */
const MOST_TOPICS = 12;

const ROW = cn("flex min-h-16 items-center gap-x-3 border-b border-border py-2 pr-1 pl-3 hover:bg-accent/60", focusRing);

/** One line of the index: a name, how many notes, and the pile they make. */
function IndexRow({ to, name, count, pile = true, book }: { to: string; name: string; count: number; pile?: boolean; book?: string }) {
  const { t } = useTranslation();
  return (
    <Link to={to} data-shelf={book} className={ROW}>
      {/* The number goes under a name that needs the line (large text) */}
      <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3">
        <span className="min-w-0 flex-1 basis-40 font-serif text-lead font-medium break-words hyphens-auto">{name}</span>
        <span className="shrink-0 text-control whitespace-nowrap text-muted-foreground tabular-nums">{t("notesHome.count", { count })}</span>
      </span>
      {/* As wide as the largest pile: the numbers line up */}
      <span className="flex w-[52px] shrink-0 @max-[20rem]:hidden">{pile && <PageEdges count={count} />}</span>
      <ChevronRight aria-hidden className="size-5 shrink-0 text-muted-foreground" />
    </Link>
  );
}

/** The books on the Notes page: every note, then a line per book with notes. */
export function BookIndex({ notes }: { /** Without one just deleted. */ notes: readonly Note[] }) {
  const { t } = useTranslation();
  const nameOf = useBookName();
  const { shelves, viewHref, ghost } = useNoteList();
  const index = useMemo(() => bookShelves(notes, shelves.place.shelvesOf), [notes, shelves]);
  const testaments: { title: string; books: BookShelf[] }[] = [
    { title: t("notesHome.oldTestament"), books: index.old },
    { title: t("notesHome.newTestament"), books: index.new },
  ].filter((s) => s.books.length > 0);

  return (
    <div data-tour="notes-books" className="-mx-3 flex flex-col">
      {ghost && <GhostLine ghost={ghost} />}
      <IndexRow to={viewHref({ kind: "all" })} name={t("notesHome.all")} count={notes.length} pile={false} book="all" />
      <div className={cn("grid grid-cols-1 gap-x-10", testaments.length > 1 && "@min-[60rem]:grid-cols-2")}>
        {testaments.map(({ title, books }) => (
          <Testament key={title} title={title}>
            {books.map(({ book, count }) => (
              <li key={book}>
                <IndexRow to={viewHref({ kind: "book", book })} name={nameOf(book)} count={count} book={book} />
              </li>
            ))}
          </Testament>
        ))}
      </div>
      {index.none > 0 && <IndexRow to={viewHref({ kind: "none" })} name={t("notesHome.noBook")} count={index.none} book="none" />}
    </div>
  );
}

function Testament({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id}>
      {/* Bible order says it on a phone; two columns need their names */}
      <h2 id={id} className="px-3 pt-8 pb-2 text-control font-semibold tracking-wide text-muted-foreground uppercase @max-[60rem]:sr-only">
        {title}
      </h2>
      <ul>{children}</ul>
    </section>
  );
}

/** A few notes, or what a search found: the rows, each naming its book. */
export function FlatNotes({ notes, title }: { notes: readonly Note[]; /** The list's name, read out only. */ title: string }) {
  const id = useId();
  const shelfName = useShelfName();
  return (
    <div>
      <h2 id={id} className="sr-only">
        {title}
      </h2>
      <NoteRows notes={notes} labelledBy={id} bookLabel={shelfName} />
    </div>
  );
}

/** Every topic as a chip. */
export function Topics({ tags }: { tags: readonly Tag[] }) {
  const { t } = useTranslation();
  const { viewHref } = useNoteList();
  const [all, setAll] = useState(false);
  if (tags.length === 0) return null;
  const shown = all || tags.length <= MOST_TOPICS ? tags : tags.slice(0, MOST_TOPICS);
  const chip = cn(
    "inline-flex min-h-12 min-w-12 max-w-full items-center justify-center rounded-full border border-border bg-card px-4 text-phone font-medium break-words hover:bg-accent",
    focusRing,
  );
  return (
    <NoteGroup title={t("notesHome.topics")}>
      {(id) => (
        <ul aria-labelledby={id} className="flex flex-wrap gap-2 pt-2">
          {shown.map((tag) => (
            <li key={tag.id} className="max-w-full">
              <Link to={viewHref({ kind: "topic", topic: tag.name })} className={chip}>
                {tag.name}
              </Link>
            </li>
          ))}
          {shown.length < tags.length && (
            <li>
              <button type="button" onClick={() => setAll(true)} className={cn(chip, "border-dashed bg-transparent text-muted-foreground")}>
                {t("notesHome.allTopics", { n: tags.length })}
              </button>
            </li>
          )}
        </ul>
      )}
    </NoteGroup>
  );
}

/** No notes yet: what this page is for, above the doors. */
export function EmptyWords({ grand }: { grand: boolean }) {
  const { t } = useTranslation();
  const paper = usePaperOffered() !== false;
  return (
    <div className="flex flex-col gap-2">
      <h2 className={cn("font-serif font-medium text-balance", grand ? "text-hero" : "text-display")}>
        {t(paper ? "notesHome.emptyTitle" : "notesHome.emptyWriteTitle")}
      </h2>
      <p className="max-w-[36rem] font-serif text-reading text-pretty text-muted-foreground">
        {t(paper ? "notesHome.emptyBody" : "notesHome.emptyWriteBody")}
      </p>
    </div>
  );
}
