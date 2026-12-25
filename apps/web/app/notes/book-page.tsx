import type { Note } from "@biblestdy/shared";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useBookName } from "~/lib/book-name";
import "../locales/notes-home";
import { chapterHeading } from "./about-label";
import { useNoteList } from "./list-context";
import { GhostLine, NoteGroup, NoteRows } from "./note-rows";
import type { Shelves } from "./use-shelves";

/** "7 notes · 3 more mention it", as on the index and in the reader's panel. */
export function BookCount({ shelves, book, notes }: { shelves: Shelves; book: string; notes: readonly Note[] }) {
  const { t } = useTranslation();
  const { onShelf, mentioned } = shelves.place.bookCounts(notes, book);
  return (
    <>
      {t("notesHome.count", { count: onShelf })}
      {mentioned > 0 && ` · ${t("notesHome.mentions", { count: mentioned })}`}
    </>
  );
}

/** A book's notes: about all of it, then chapter by chapter, then the notes
 * about another book that cite this one. */
export function BookNotes({ book, notes }: { book: string; /** With one just deleted, in its place. */ notes: readonly Note[] }) {
  const { t } = useTranslation();
  const nameOf = useBookName();
  const { shelves, ghost } = useNoteList();
  const groups = useMemo(
    () => shelves.place.groupForBook(notes, book, shelves.localizer.abbr, shelves.abbrOf),
    [notes, book, shelves],
  );
  const listed = [groups.book, groups.mentioned, ...groups.chapters.map((c) => c.notes)].flat();
  // Its own shelf is elsewhere: the Undo still shows
  const stray = ghost && !listed.some((n) => n.id === ghost.note.id);
  return (
    <>
      {stray && <GhostLine ghost={ghost} />}
      {listed.length === 0 && <p className="font-serif text-reading text-muted-foreground">{t("notesHome.bookEmpty", { book: nameOf(book) })}</p>}
      {groups.book.length > 0 && (
        <NoteGroup title={t("notesHome.wholeBook")}>{(id) => <NoteRows grouped notes={groups.book} labelledBy={id} within={{ book }} />}</NoteGroup>
      )}
      {groups.chapters.map(({ chapter, notes: inIt }) => (
        <NoteGroup key={chapter} title={chapterHeading(t, book, chapter)}>
          {(id) => <NoteRows grouped notes={inIt} labelledBy={id} within={{ book }} />}
        </NoteGroup>
      ))}
      {groups.mentioned.length > 0 && (
        <NoteGroup title={t("notesHome.mentioned")}>
          {(id) => (
            <NoteRows
              grouped
              notes={groups.mentioned}
              labelledBy={id}
              within={{ book }}
              bookLabel={(n) => (n.about ? t("notesHome.from", { book: nameOf(n.about.book) }) : undefined)}
            />
          )}
        </NoteGroup>
      )}
    </>
  );
}
