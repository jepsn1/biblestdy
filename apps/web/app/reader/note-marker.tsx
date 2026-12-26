import type { Note } from "@biblestdy/shared";
import { FileText } from "lucide-react";
import type { ComponentProps } from "react";
import { useTranslation } from "react-i18next";
import { Popover, PopoverContent, PopoverTitle } from "~/components/ui/popover";
import { ScrollArea } from "~/components/ui/scroll-area";
import { leaveOpen, useBackCloses } from "~/lib/back-closes";
import { cn, focusRing } from "~/lib/utils";
import { notePreview, noteTitle } from "../notes/note-list";
import { NOTE_INK_TEXT } from "./highlight-colors";
import { MARKER, type MarkerNote } from "./note-markers";

/**
 * The page icon right after a verse number. A plain inline box, not a button
 * element: that would let a line break come between number, icon and word.
 * A press has all the room from the number to the word, as high as the line.
 */
export function NoteMarker({ count, onPress, ...props }: { count: number; onPress: (keyboard: boolean) => void } & ComponentProps<"span">) {
  return (
    <span
      role="button"
      tabIndex={0}
      data-ink-box
      {...props}
      onClick={(e) => {
        e.stopPropagation();
        onPress(e.detail === 0);
      }}
      onKeyDown={(e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        onPress(true);
      }}
      className={cn(
        "note-marker relative cursor-pointer rounded-sm align-[0.5em] font-sans text-[0.58em] leading-[0] font-semibold tabular-nums select-none",
        focusRing,
      )}
      style={{ color: NOTE_INK_TEXT }}
    >
      <FileText aria-hidden strokeWidth={2.2} />
      {/* Holds the line's height and place, also with no count */}
      {count > 1 ? count : "\u2060"}
    </span>
  );
}

export type MarkerSection = { place: string; notes: { note: MarkerNote; cites: string }[] };

/** "John 3:16 is in": the notes at an icon. */
export function MarkerPopover({
  open,
  at,
  anchor,
  sections,
  notes,
  onOpenNote,
  onClose,
}: {
  open: boolean;
  /** The icon's own `data-note-marker`: a row stands for it. */
  at: string;
  anchor: () => Element | null;
  sections: readonly MarkerSection[];
  notes: readonly Note[];
  onOpenNote: (noteId: string) => void;
  /** `keyboard`: closed by a key, so the icon gets the focus back. */
  onClose: (keyboard: boolean) => void;
}) {
  const { t, i18n } = useTranslation();
  useBackCloses(open, () => onClose(false));
  return (
    <Popover open={open} onOpenChange={(next, { reason }) => !next && onClose(reason === "escape-key")}>
      <PopoverContent anchor={anchor} finalFocus={false} lang={i18n.language} data-marker-notes className="w-[min(20rem,calc(100vw-2rem))] gap-0 p-2">
        <ScrollArea viewportClassName="max-h-[45dvh]">
          {sections.map(({ place, notes: rows }, i) => (
            <section key={place} className={i ? "mt-2" : undefined}>
              <PopoverTitle className="label px-[10px] pt-1.5 pb-0.5 font-sans">{t("reader.placeIsIn", { place })}</PopoverTitle>
              {rows.map(({ note: { noteId, title }, cites }) => {
                // As it is now: it may have been written in since
                const note = notes.find((n) => n.id === noteId);
                const preview = note && notePreview(note);
                return (
                  <button
                    key={noteId}
                    type="button"
                    {...{ [MARKER]: at }}
                    onClick={() =>
                      leaveOpen(() => {
                        onClose(false);
                        onOpenNote(noteId);
                      })
                    }
                    className="menu-row min-h-[52px] w-full items-center px-[10px] py-1.5 text-left"
                  >
                    <FileText aria-hidden className="size-5 shrink-0" style={{ color: NOTE_INK_TEXT }} />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="line-clamp-2 text-phone">{(note ? noteTitle(note, "") : title) || t("note.untitled")}</span>
                      {preview && <span className="truncate text-control text-muted-foreground">{preview}</span>}
                      {cites && <span className="text-control text-muted-foreground">{cites}</span>}
                    </span>
                  </button>
                );
              })}
            </section>
          ))}
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );
}
