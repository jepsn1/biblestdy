import type { Note } from "@biblestdy/shared";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useBookName } from "~/lib/book-name";
import "../locales/notes-home";
import { chapterHeading } from "./chapter-heading";
import { useNoteList } from "./list-context";
import { GhostLine, NoteGroup, NoteRows } from "./note-rows";
import type { Shelves } from "./use-shelves";

/** "7 notes", as on the index and in the reader's panel. */
export function BookCount({ shelves, book, notes }: { shelves: Shelves; book: string; notes: readonly Note[] }) {
  const { t } = useTranslation();
  return t("notesHome.count", { count: shelves.place.countUnder(notes, book) });
}

/** A book's notes: those only put under it, then chapter by chapter. */
export function BookNotes({ book, notes }: { book: string; /** With one just deleted, in its place. */ notes: readonly Note[] }) {
  const { t } = useTranslation();
  const nameOf = useBookName();
  const { shelves, ghost } = useNoteList();
  const groups = useMemo(
    () => shelves.place.groupForBook(notes, book, shelves.localizer.abbr, shelves.abbrOf),
    [notes, book, shelves],
  );
  const listed = [groups.book, ...groups.chapters.map((c) => c.notes)].flat();
  // Its own shelf is elsewhere: the Undo still shows
  const stray = ghost && !listed.some((n) => n.id === ghost.note.id);
  return (
    <>
      {stray && <GhostLine ghost={ghost} />}
      {listed.length === 0 && <p className="font-serif text-reading text-muted-foreground">{t("notesHome.bookEmpty", { book: nameOf(book) })}</p>}
      {groups.book.length > 0 && (
        <NoteGroup title={t("notesHome.wholeBook")}>{(id) => <NoteRows notes={groups.book} labelledBy={id} within={{ book }} />}</NoteGroup>
      )}
      {groups.chapters.map(({ chapter, notes: inIt }) => (
        <NoteGroup key={chapter} title={chapterHeading(t, book, chapter)}>
          {(id) => <NoteRows notes={inIt} labelledBy={id} within={{ book }} />}
        </NoteGroup>
      ))}
    </>
  );
}
