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

/** The sheet a list lies on; `narrow` and `wide`: only below or above the
 * width where the index has two columns. */
export const CARD = {
  always: "rounded-card bg-raised shadow-rest forced-colors:border",
  narrow: "@max-[60rem]:rounded-card @max-[60rem]:bg-raised @max-[60rem]:shadow-rest @max-[60rem]:forced-colors:border",
  wide: "@min-[60rem]:rounded-card @min-[60rem]:bg-raised @min-[60rem]:shadow-rest @min-[60rem]:forced-colors:border",
};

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
    <ul data-notes-list="" aria-labelledby={labelledBy} className={cn("flex flex-col", layout === "pane" ? "-mx-3" : ["p-1.5 @min-[42rem]:p-2", CARD.always])}>
      {notes.map((note) => (
        <li
          key={note.id}
          className="@container/note relative min-w-0 not-first:mt-[9px] not-first:before:absolute not-first:before:inset-x-3 not-first:before:-top-[5px] not-first:before:h-px not-first:before:bg-hair not-first:before:content-[''] has-[[aria-current]]:before:hidden [&:has([aria-current])+li]:before:hidden"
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
 * as chapter numbers do, level with the first title (`chips`: with those). */
export function NoteGroup({ title, chips = false, children }: { title: string; chips?: boolean; children: (headingId: string) => ReactNode }) {
  const { layout } = useNoteList();
  const id = useId();
  return (
    <section aria-labelledby={id} className={cn("grid grid-cols-1 gap-x-8 @min-[60rem]:grid-cols-[11rem_minmax(0,1fr)]", layout === "pane" && !chips ? "gap-y-0" : "gap-y-2.5")}>
      <h2 id={id} className={cn("font-serif text-reading font-medium text-muted-foreground", layout !== "pane" && "@min-[60rem]:pl-5", chips ? "@min-[60rem]:pt-2.5" : "@min-[60rem]:pt-5")}>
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
