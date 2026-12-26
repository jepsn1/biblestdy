import type { Note } from "@biblestdy/shared";
import type { ComponentProps, ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { TitledGroup } from "~/components/titled-group";
import { UndoInPlace } from "~/components/undo-in-place";
import { useBookName } from "~/lib/book-name";
import { cn } from "~/lib/utils";
import "../locales/notes-home";
import { useNoteList, type Ghost } from "./list-context";
import { MarginRow } from "./margin-row";
import { noteTitle } from "./note-title";
import { NoteRow } from "./note-row";
import type { Written } from "./written";

/** Rows of notes and margin notes on one sheet, a hairline between them; flat beside an open
 * note. */
export function NoteRows({
  items,
  labelledBy,
  within,
  bookLabel,
}: {
  items: readonly Written[];
  /** The id of the heading that names the list. */
  labelledBy: string;
  within?: { book: string; chapter?: number };
  bookLabel?: (note: Note) => string | undefined;
}) {
  const { layout, shelves, currentId, noteHref, onVerse, ghost } = useNoteList();
  const elsewhere = (translationId: string) => {
    const abbr = shelves.abbrOf(translationId);
    return abbr === shelves.localizer.abbr ? undefined : abbr;
  };
  return (
    <ul data-notes-list="" aria-labelledby={labelledBy} className={cn("flex flex-col", layout === "pane" ? "-mx-[12px]" : "surface-card p-[8px]")}>
      {items.map((item) => (
        <li key={item.id} className="@container/note row-hairline min-w-0">
          {ghost?.note.id === item.id ? (
            <GhostLine ghost={ghost} />
          ) : item.kind === "margin" ? (
            <MarginRow margin={item.margin} variant="list" localizer={shelves.localizer} writtenIn={elsewhere(item.margin.translationId)} />
          ) : (
            <NoteRow
              note={item.note}
              variant="list"
              current={item.id === currentId}
              localizer={shelves.localizer}
              within={within}
              bookLabel={bookLabel?.(item.note)}
              to={noteHref(item.id)}
              onVerse={(verse) => onVerse(item.note, verse)}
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
