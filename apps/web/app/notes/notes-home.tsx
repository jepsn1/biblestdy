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
import { NotePile } from "./note-pile";
import { CARD, GhostLine, NoteGroup, NoteRows, useShelfName } from "./note-rows";

/** With fewer notes than this the notes themselves are shown, no index. */
export const FEW_NOTES = 6;

/** Topics shown before "Show all". */
const MOST_TOPICS = 12;

/** One line of the index: a name, and how many notes. `hugs`: only as wide as
 * its words, the number beside the name (it stands on the page, not in a
 * card). */
function IndexRow({ to, name, count, book, hugs = false }: { to: string; name: string; count: number; book?: string; hugs?: boolean }) {
  const { t } = useTranslation();
  return (
    <Link
      to={to}
      data-shelf={book}
      className={cn(
        "group/line answers flex min-h-14 items-center gap-x-3 rounded-control py-1.5 pr-3 pl-3 hover:bg-wash active:bg-wash-press",
        hugs && "@min-[60rem]:w-fit @min-[60rem]:max-w-full",
        focusRing,
        "focus-visible:ring-inset",
      )}
    >
      <NotePile count={count} />
      {/* The number goes under a name that needs the line (large text) */}
      <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3">
        <span className={cn("min-w-0 flex-1 font-serif text-lead font-medium break-words hyphens-auto", hugs ? "basis-32 @min-[60rem]:basis-auto" : "basis-32")}>{name}</span>
        <span className="shrink-0 text-control whitespace-nowrap text-muted-foreground tabular-nums group-active/line:text-foreground">
          {t("notesHome.count", { count })}
        </span>
      </span>
      <ChevronRight aria-hidden className="answers relative top-0.5 size-4 shrink-0 text-muted-foreground group-hover/line:text-foreground group-active/line:text-foreground" />
    </Link>
  );
}

/** The books on the Notes page: every note, then a line per book with notes. */
export function BookIndex({ notes }: { /** Without one just deleted. */ notes: readonly Note[] }) {
  const { t } = useTranslation();
  const nameOf = useBookName();
  const { layout, shelves, viewHref, ghost } = useNoteList();
  const index = useMemo(() => bookShelves(notes, shelves.place.shelvesOf), [notes, shelves]);
  const testaments: { title: string; books: BookShelf[] }[] = [
    { title: t("notesHome.oldTestament"), books: index.old },
    { title: t("notesHome.newTestament"), books: index.new },
  ].filter((s) => s.books.length > 0);

  // One card on a phone, a card per testament where they stand side by side;
  // beside an open note the list lies flat
  const flat = layout === "pane";

  return (
    <div data-tour="notes-books" className={cn("flex flex-col gap-0.5", flat ? "-mx-3" : ["@max-[60rem]:p-2", CARD.narrow])}>
      {ghost && <GhostLine ghost={ghost} />}
      <div className="@min-[60rem]:mb-4 @min-[60rem]:px-2">
        <IndexRow hugs to={viewHref({ kind: "all" })} name={t("notesHome.all")} count={notes.length} book="all" />
      </div>
      <div className={cn("grid grid-cols-1 items-start gap-x-8 gap-y-0.5", testaments.length > 1 && "@min-[60rem]:grid-cols-2")}>
        {testaments.map(({ title, books }) => (
          <Testament key={title} title={title} flat={flat}>
            {books.map(({ book, count }) => (
              <li key={book}>
                <IndexRow to={viewHref({ kind: "book", book })} name={nameOf(book)} count={count} book={book} />
              </li>
            ))}
          </Testament>
        ))}
      </div>
      {index.none > 0 && (
        <div className="@min-[60rem]:mt-6 @min-[60rem]:px-2">
          <IndexRow hugs to={viewHref({ kind: "none" })} name={t("notesHome.noBook")} count={index.none} book="none" />
        </div>
      )}
    </div>
  );
}

function Testament({ title, flat, children }: { title: string; flat: boolean; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id}>
      {/* Bible order says it on a phone; two columns need their names */}
      <h2 id={id} className="px-5 pb-2.5 text-control font-semibold text-muted-foreground @max-[60rem]:sr-only">
        {title}
      </h2>
      <ul className={cn("flex flex-col gap-0.5", !flat && ["@min-[60rem]:p-2", CARD.wide])}>{children}</ul>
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
    "inline-flex min-h-12 min-w-12 max-w-full items-center justify-center rounded-full bg-wash-fill px-4.5 text-phone font-medium break-words answers hover:bg-wash-press active:bg-[color-mix(in_oklch,var(--wash-ink)_18%,transparent)]",
    focusRing,
  );
  return (
    <NoteGroup title={t("notesHome.topics")} chips>
      {(id) => (
        <ul aria-labelledby={id} className="flex flex-wrap gap-2">
          {shown.map((tag) => (
            <li key={tag.id} className="max-w-full">
              <Link to={viewHref({ kind: "topic", topic: tag.name })} className={chip}>
                {tag.name}
              </Link>
            </li>
          ))}
          {shown.length < tags.length && (
            <li>
              <button type="button" onClick={() => setAll(true)} className={cn(chip, "bg-transparent text-muted-foreground hover:text-foreground")}>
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
