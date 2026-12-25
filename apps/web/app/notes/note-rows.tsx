import type { Note } from "@biblestdy/shared";
import type { ComponentProps, ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { TitledGroup } from "~/components/titled-group";
import { UndoInPlace } from "~/components/undo-in-place";
import { useBookName } from "~/lib/book-name";
import { cn } from "~/lib/utils";
import "../locales/notes-home";
import { useNoteList, type Ghost } from "./list-context";
import { noteTitle } from "./note-list";
import { NoteRow } from "./note-row";

/** Rows of notes on one sheet, a hairline between them; flat beside an open
 * note. */
export function NoteRows({
  notes,
  labelledBy,
  within,
  bookLabel,
}: {
  notes: readonly Note[];
  /** The id of the heading that names the list. */
  labelledBy: string;
  within?: { book: string; chapter?: number };
  bookLabel?: (note: Note) => string | undefined;
}) {
  const { layout, shelves, currentId, noteHref, onVerse, ghost } = useNoteList();
  return (
    <ul data-notes-list="" aria-labelledby={labelledBy} className={cn("flex flex-col", layout === "pane" ? "-mx-[12px]" : "surface-card p-[8px]")}>
      {notes.map((note) => (
        <li
          key={note.id}
          className="@container/note row-hairline min-w-0"
        >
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
    <div className="flex min-h-14 items-center px-[12px] py-2 text-phone">
      <UndoInPlace
        label={t("notes.deleted", { title: noteTitle(ghost.note, t("note.untitled")) })}
        focus={ghost.focus}
        onUndo={ghost.undo}
        onGone={ghost.gone}
      />
    </div>
  );
}

/** A group of notes under its heading. */
export function NoteGroup(props: Omit<ComponentProps<typeof TitledGroup>, "flat">) {
  const { layout } = useNoteList();
  return <TitledGroup {...props} flat={layout === "pane" && !props.chips} />;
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
