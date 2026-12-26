import type { Tag } from "@biblestdy/shared";
import { useId, useMemo, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Chip } from "~/components/chip";
import { IndexRow } from "~/components/index-row";
import { useBookName } from "~/lib/book-name";
import { cn } from "~/lib/utils";
import { usePaperOffered } from "../paper/open-paper";
import "../locales/notes-home";
import { bookShelves, type BookShelf } from "./book-shelves";
import { useNoteList } from "./list-context";
import { GhostLine, NoteGroup, NoteRows, useShelfName } from "./note-rows";
import { countWritten, type Counts, type Written } from "./written";
import { WrittenCount } from "./written-count";

/** With less written than this the notes themselves are shown, no index. */
export const FEW_NOTES = 6;

/** Topics shown before "Show all". */
const MOST_TOPICS = 12;

/** The sheet, only below or only above the width where the index has two
 * columns. */
const CARD = {
  narrow: "@max-[60rem]:surface-card @max-[60rem]:p-[8px]",
  wide: "@min-[60rem]:surface-card @min-[60rem]:p-[8px]",
};

/** The books on the Notes page: every note, then a line per book with something
 * written. */
export function BookIndex({ items }: { /** Without one just deleted. */ items: readonly Written[] }) {
  const { t } = useTranslation();
  const nameOf = useBookName();
  const { layout, shelves, viewHref, ghost } = useNoteList();
  const index = useMemo(() => bookShelves(items, shelves.place.shelvesOf), [items, shelves]);
  const testaments: { title: string; books: BookShelf[] }[] = [
    { title: t("notesHome.oldTestament"), books: index.old },
    { title: t("notesHome.newTestament"), books: index.new },
  ].filter((s) => s.books.length > 0);

  // One card on a phone, a card per testament where they stand side by side;
  // beside an open note the list lies flat
  const flat = layout === "pane";
  const alone = !flat && CARD.wide;
  // Where some have both, the counts stand under the names on a phone, all alike
  const long = index.old.concat(index.new).some((b) => b.notes && b.margins);
  const row = { className: long ? "@max-[30rem]:[&>span]:flex-col" : undefined };
  const count = (n: Counts) => <WrittenCount {...n} />;

  return (
    <div data-tour="notes-books" className={cn("flex flex-col gap-0.5 rounded-card", flat ? "-mx-[12px]" : CARD.narrow)}>
      {ghost && <GhostLine ghost={ghost} />}
      <div className={cn("@min-[60rem]:mb-7.5", alone)}>
        <IndexRow to={viewHref({ kind: "all" })} name={t("notesHome.all")} detail={count(countWritten(items))} data-shelf="all" {...row} />
      </div>
      <div className={cn("grid grid-cols-1 items-start gap-x-8 gap-y-0.5", testaments.length > 1 && "@min-[60rem]:grid-cols-2")}>
        {testaments.map(({ title, books }) => (
          <Testament key={title} title={title} flat={flat}>
            {books.map(({ book, ...n }) => (
              <li key={book}>
                <IndexRow to={viewHref({ kind: "book", book })} name={nameOf(book)} detail={count(n)} data-shelf={book} {...row} />
              </li>
            ))}
          </Testament>
        ))}
      </div>
      {index.none > 0 && (
        <div className={cn("@min-[60rem]:mt-7.5", alone)}>
          <IndexRow to={viewHref({ kind: "none" })} name={t("notesHome.noBook")} detail={count({ notes: index.none, margins: 0 })} data-shelf="none" {...row} />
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
      <h2 id={id} className="label px-[20px] pb-2.5 @max-[60rem]:sr-only">
        {title}
      </h2>
      <ul className={cn("flex flex-col gap-0.5", !flat && CARD.wide)}>{children}</ul>
    </section>
  );
}

/** A few notes, or what a search found: the rows, each naming its book. */
export function FlatNotes({ items, title }: { items: readonly Written[]; /** The list's name, read out only. */ title: string }) {
  const id = useId();
  const shelfName = useShelfName();
  return (
    <div>
      <h2 id={id} className="sr-only">
        {title}
      </h2>
      <NoteRows items={items} labelledBy={id} bookLabel={shelfName} />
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
  return (
    <NoteGroup title={t("notesHome.topics")} chips>
      {(id) => (
        <ul aria-labelledby={id} className="flex flex-wrap gap-2">
          {shown.map((tag) => (
            <li key={tag.id} className="max-w-full">
              <Chip to={viewHref({ kind: "topic", topic: tag.name })}>{tag.name}</Chip>
            </li>
          ))}
          {shown.length < tags.length && (
            <li>
              <Chip onClick={() => setAll(true)} className="bg-transparent text-muted-foreground hover:text-foreground">
                {t("notesHome.allTopics", { n: tags.length })}
              </Chip>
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
      <h2 className={cn("font-serif font-medium text-balance", grand ? "text-display" : "text-title")}>
        {t(paper ? "notesHome.emptyTitle" : "notesHome.emptyWriteTitle")}
      </h2>
      <p className="max-w-[36rem] font-serif text-reading text-pretty text-muted-foreground">
        {t(paper ? "notesHome.emptyBody" : "notesHome.emptyWriteBody")}
      </p>
    </div>
  );
}
