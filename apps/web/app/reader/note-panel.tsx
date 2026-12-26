import type { Anchor, Note, NoteAnchor } from "@biblestdy/shared";
import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "~/components/ui/button";
import { Popover, PopoverContent } from "~/components/ui/popover";
import { cn } from "~/lib/utils";
import { lazyModule, useLazyModule, whenIdle } from "~/lib/lazy-module";
import type { TourKit } from "../notes/tour-host";
import { LoadError } from "./marks-load-error";
import { PanelHeader } from "./panel-header";
import type { PagePlace, ReadRef } from "./ref-context";
import type { RefLocator } from "./ref-location";
import type { EditOptions, NoteEdit } from "./use-notes";

/** What the notes tours' chunk borrows from here (tour-host.tsx). */
export const TOUR_KIT: TourKit = { Popover, PopoverContent, Button };

/** Marks a control that opens a note (margin chip, phone marker): the side
 * panel takes focus from it and hands it back on close (#63). */
export const NOTE_OPENER = "data-note-opener";

export type NotePanelProps = {
  note: Note;
  /** Resolves when the server saved; rejects on failure (save state). */
  onEdit: (id: string, patch: NoteEdit, opts?: EditOptions) => Promise<Note>;
  onRemove: (id: string) => void;
  /** Drops an abandoned blank note made in this visit (#261), silently. */
  onDiscard?: (id: string) => void;
  /** Resolves to the updated note, or null when it failed. */
  onDetach: (id: string, anchorId: string) => Promise<unknown> | void;
  /** Puts a removed reader selection back (the overview's Undo). */
  onAttach?: (id: string, anchor: Anchor) => Promise<unknown>;
  onShowAnchor: (anchor: NoteAnchor) => void;
  /** Shows an inline reference in the Bible (a chip's "Show in Bible", its
   * list row) — in `translationId` when given ("Read in WEB"). */
  onReadRef?: ReadRef;
  /** The spotlit reference's id (spotlight.ts), if any. */
  spot: string | null;
  onClose: () => void;
  /** Reader panel: opens this note on the Notes page. */
  onOpenInNotes?: () => void;
  /** On the Notes page (not beside the text): Esc doesn't close it. */
  page?: boolean;
  /** The chapter open beside it (reader): its marks lead the `@` menu (#191). */
  place?: PagePlace;
  /** The reader beside it: where each reference sits (the overview's
   * location tags, #214). */
  locator?: RefLocator;
  /** Drawer build (#13): stacked layout, touch targets, slim toolbar —
   * feature parity with the desktop split, not a squeezed clone of it. */
  mobile?: boolean;
  /** Picked from the list of a verse's notes: "‹ 2 notes" instead of Close. */
  list?: { count: number; onBack: () => void } | null;
};

/** The way out, first in the header: a word that says where it leads. */
export function useWayOut({ page, mobile, list, onClose }: Pick<NotePanelProps, "page" | "mobile" | "list" | "onClose">) {
  const { t } = useTranslation();
  if (list) {
    const notes = t("reader.notesCount", { count: list.count });
    return { onClose: list.onBack, back: true, closeLabel: t("note.backTo", { notes }), closeText: notes };
  }
  // The Notes page on a phone: the list is the screen before this one
  const back = !!page && !!mobile;
  return { onClose, back, closeLabel: t(back ? "note.closeToList" : "note.close"), closeText: t(back ? "notes.title" : "note.closeShort") };
}

/** The panel itself: its own chunk, out of the reader's first paint (budget),
 * fetched once the page has settled so a note opens without a wait. */
const panelBody = lazyModule(() => import("./note-panel-body"));
whenIdle(panelBody.preload);

/** An open note, beside the text, in the phone's drawer or on the Notes page
 * (note-panel-body.tsx). Until its chunk is here: the way out, and a retry if
 * it can't be fetched. */
export function NotePanel(props: NotePanelProps) {
  const { t } = useTranslation();
  const { value, error, retry } = useLazyModule(panelBody);
  // A second failure: a deploy may have renamed the chunk
  const tried = useRef(false);
  async function loadAgain() {
    if (tried.current) window.location.reload();
    tried.current = true;
    retry();
  }
  const wayOut = useWayOut(props);
  if (value) return <value.NotePanelBody {...props} />;
  return (
    <aside data-note-sheet="" className="@container flex h-full w-full flex-col bg-background">
      <PanelHeader
        closeFirst
        {...wayOut}
        className={cn("note-head gap-1 border-b-0", props.page && props.mobile && "note-caps")}
      >
        <h2 className="sr-only">{props.note.title || t("note.untitled")}</h2>
      </PanelHeader>
      <LoadError failed={!!error} message={t("common.loadFailed")} onRetry={loadAgain} className="note-edge pt-4" />
    </aside>
  );
}
