import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useBookName } from "~/lib/book-name";
import "../locales/notes-home";
import { chapterHeading } from "./chapter-heading";
import { useNoteList } from "./list-context";
import { GhostLine, NoteGroup, NoteRows } from "./note-rows";
import type { Shelves } from "./use-shelves";
import { countWritten, inVerseOrder, type Written } from "./written";
import { WrittenCount } from "./written-count";

/** "7 notes · 5 margin notes", as on the index and in the reader's panel. */
export function BookCount({ shelves, book, items }: { shelves: Shelves; book: string; items: readonly Written[] }) {
  return <WrittenCount {...countWritten(items.filter((w) => shelves.place.shelvesOf(w).includes(book)))} />;
}

/** What is written on a book: notes only put under it, then chapter by
 * chapter, each in verse order. A chapter's heading opens its page. */
export function BookNotes({ book, items }: { book: string; /** With a note just deleted, in its place. */ items: readonly Written[] }) {
  const { t } = useTranslation();
  const nameOf = useBookName();
  const { shelves, ghost, viewHref, partial } = useNoteList();
  const groups = useMemo(() => {
    const { place, localizer, abbrOf } = shelves;
    const { book: whole, chapters } = place.groupForBook(items, book, localizer.abbr, abbrOf);
    return { whole, chapters: chapters.map(({ chapter, notes }) => ({ chapter, items: inVerseOrder(notes, { book, chapter, abbr: localizer.abbr }, place, abbrOf) })) };
  }, [items, book, shelves]);
  const listed = [groups.whole, ...groups.chapters.map((c) => c.items)].flat();
  // Its own shelf is elsewhere: the Undo still shows
  const stray = ghost && !listed.some((n) => n.id === ghost.note.id);
  return (
    <>
      {stray && <GhostLine ghost={ghost} />}
      {listed.length === 0 && !partial && <p className="font-serif text-reading text-muted-foreground">{t("notesHome.bookEmpty", { book: nameOf(book) })}</p>}
      {groups.whole.length > 0 && (
        <NoteGroup title={t("notesHome.wholeBook")}>{(id) => <NoteRows items={groups.whole} labelledBy={id} within={{ book }} />}</NoteGroup>
      )}
      {groups.chapters.map(({ chapter, items: inIt }) => (
        <NoteGroup key={chapter} title={chapterHeading(t, book, chapter)} to={viewHref({ kind: "passage", book, chapter })}>
          {(id) => <NoteRows items={inIt} labelledBy={id} within={{ book }} />}
        </NoteGroup>
      ))}
    </>
  );
}
