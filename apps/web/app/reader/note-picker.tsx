import type { Note } from "@biblestdy/shared";
import { FileText, Plus, X } from "lucide-react";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { SearchField } from "~/components/search-field";
import { Button } from "~/components/ui/button";
import { ScrollArea } from "~/components/ui/scroll-area";
import { bookLocale, useBookName } from "~/lib/book-name";
import "../locales/add-verse";
import { notePreview, noteTitle } from "../notes/note-title";
import { byRecent, searchNotes, writtenNote } from "../notes/written";
import { NOTE_INK_TEXT } from "./highlight-colors";

/** "Add to note…": which one. The last written in is first; the keyboard stays
 * down until the search is tapped. In the reader's panel for words
 * (selection-menu's AnchoredPanel), so a drawer on a phone. */
export function NotePicker({ notes, heading, onPick, onNew, onClose }: {
  notes: readonly Note[];
  heading: string;
  onPick: (note: Note) => void;
  /** Absent where "New note" stands beside "Add to note…" already. */
  onNew?: () => void;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const nameOf = useBookName();
  const [typed, setTyped] = useState("");
  const recent = useMemo(() => byRecent(notes.map(writtenNote)), [notes]);
  const query = typed.trim();
  const found = query ? searchNotes(recent, query, { bookName: nameOf, locale: bookLocale(i18n.language), localizer: null }) : recent;
  const row = "menu-row min-h-[52px] w-full items-center px-[10px] py-1.5 text-left";
  return (
    <>
      <div className="flex min-h-[32px] shrink-0 items-center justify-between gap-2 px-[2px]">
        <h2 className="min-w-0 text-list font-medium text-muted-foreground">{heading}</h2>
        <Button variant="ghost" size="touch" className="-my-1 -mr-[12px] shrink-0 gap-[6px] px-[12px] text-list" onClick={onClose}>
          <X aria-hidden />
          {t("note.closeShort")}
        </Button>
      </div>
      {notes.length > 5 && <SearchField value={typed} onChange={setTyped} label={t("addVerse.search")} clearLabel={t("addVerse.clear")} className="shrink-0" />}
      <ScrollArea className="-mx-[10px] flex min-h-0 flex-col" viewportClassName="min-h-0 max-h-[50dvh]">
        {onNew && !query && (
          <button type="button" className={row} onClick={onNew}>
            <Plus aria-hidden className="size-5 shrink-0" />
            <span className="text-phone">{t("menu.createNote")}</span>
          </button>
        )}
        {found.map((item) => {
          if (item.kind !== "note") return null;
          const { note } = item;
          const preview = notePreview(note);
          return (
            <button key={note.id} type="button" className={row} onClick={() => onPick(note)}>
              <FileText aria-hidden className="size-5 shrink-0" style={{ color: NOTE_INK_TEXT }} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="line-clamp-2 text-phone">{noteTitle(note, t("note.untitled"))}</span>
                {preview && <span className="truncate text-control text-muted-foreground">{preview}</span>}
              </span>
            </button>
          );
        })}
        {!found.length && query && <p className="px-[10px] py-3 text-phone text-muted-foreground">{t("addVerse.none", { query })}</p>}
      </ScrollArea>
      <p className="sr-only" aria-live="polite">
        {query ? String(found.length) : ""}
      </p>
    </>
  );
}
