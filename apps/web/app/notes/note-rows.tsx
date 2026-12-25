import type { Note } from "@biblestdy/shared";
import { useId, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { UndoInPlace } from "~/components/undo-in-place";
import { useBookName } from "~/lib/book-name";
import { cn } from "~/lib/utils";
import "../locales/notes-home";
import { useNoteList, type Ghost } from "./list-context";
import { noteTitle } from "./note-list";
import { NoteRow } from "./note-row";

/** Rows of notes; two columns where there is room for them, one in a group
 * (its heading takes the other). */
export function NoteRows({
  notes,
  labelledBy,
  within,
  grouped = false,
  bookLabel,
}: {
  notes: readonly Note[];
  /** The id of the heading that names the list. */
  labelledBy: string;
  within?: { book: string; chapter?: number };
  grouped?: boolean;
  bookLabel?: (note: Note) => string | undefined;
}) {
  const { shelves, currentId, noteHref, onVerse, ghost } = useNoteList();
  return (
    <ul data-notes-list="" aria-labelledby={labelledBy} className={cn("-mx-3 grid grid-cols-1 gap-x-10", !grouped && "@min-[60rem]:grid-cols-2")}>
      {notes.map((note) => (
        <li key={note.id} className="min-w-0 border-b border-border py-1">
          {ghost?.note.id === note.id ? (
            <GhostLine ghost={ghost} />
          ) : (
            <NoteRow
              note={note}
              variant="list"
              current={note.id === currentId}
              localizer={shelves.localizer}
              within={within}
              bookLabel={bookLabel?.(note)}
              to={noteHref(note.id)}
              onVerse={(verse) => onVerse(note, verse)}
            />
          )}
        </li>
      ))}
    </ul>
  );
}

/** "Note “…” deleted · Undo", where the note was (#257 panel D4). */
export function GhostLine({ ghost }: { ghost: Ghost }) {
  const { t } = useTranslation();
  return (
    <div className="flex min-h-14 items-center px-3 py-2 text-phone">
      <UndoInPlace
        label={t("notes.deleted", { title: noteTitle(ghost.note, t("note.untitled")) })}
        focus={ghost.focus}
        onUndo={ghost.undo}
        onGone={ghost.gone}
      />
    </div>
  );
}

/** A group under its heading; on a wide page the heading stands in the margin,
 * as chapter numbers do. */
export function NoteGroup({ title, children }: { title: string; children: (headingId: string) => ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="grid grid-cols-1 gap-x-10 gap-y-1 @min-[60rem]:grid-cols-[13rem_minmax(0,1fr)]">
      <h2 id={id} className="font-serif text-lead font-medium text-passage @min-[60rem]:pt-3.5">
        {title}
      </h2>
      {children(id)}
    </section>
  );
}

/** The book a note stands under, for lists that mix books. */
export function useShelfName(): (note: Note) => string {
  const { t } = useTranslation();
  const nameOf = useBookName();
  const { shelves } = useNoteList();
  return (note) => {
    const books = shelves.place.shelvesOf(note);
    return books.length ? books.map(nameOf).join(", ") : t("notesHome.noBook");
  };
}
