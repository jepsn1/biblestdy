import type { Annotation } from "@biblestdy/shared";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { lazyModule, useLazyModule } from "~/lib/lazy-module";
import { notifyError } from "~/lib/notify";
import "../locales/add-verse";
import { showNote, useOpenNote } from "./open-note";
import { AnchoredPanel } from "./selection-menu";
import { useAllNotes } from "./use-notes";

const notePicker = lazyModule(() => import("./note-picker"));
const move = lazyModule(() => import("./move-annotation"));
// Here before they are asked for: the network can be gone by then
notePicker.preload();
move.preload();

/**
 * "Move to note": an annotation that has grown (move-annotation.ts). With a note
 * open it goes straight there; else the list of them comes up, "New note" first.
 * In the annotation's sheet and in its editor; `children` draws the control.
 */
export function MoveToNote({ annotation, text, mobile = false, onMoved, onOpen, children }: {
  annotation: Annotation;
  text: string;
  mobile?: boolean;
  /** Chosen: what it was chosen in closes, and saves what was typed there. */
  onMoved: () => void;
  onOpen?: (noteId: string) => void;
  children: (label: string, onSelect: () => void) => ReactNode;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const working = useOpenNote();
  const [picking, setPicking] = useState(false);
  const { value: picker, error } = useLazyModule(notePicker, picking);
  const notes = useAllNotes(picking);
  const at = useRef<HTMLSpanElement>(null);

  useEffect(() => void move.load().then((m) => m.getReady(), () => undefined), []);
  const failed = (e: unknown) => void notifyError(e, { message: t("addVerse.moveFailed") });
  useEffect(() => {
    if (picking && error) failed(error);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once for each failure
  }, [picking, error]);

  function to(noteId: string | null) {
    setPicking(false);
    onMoved();
    move
      .load()
      .then((m) => m.moveAnnotation({ id: annotation.id, text, to: noteId, onOpen: onOpen ?? ((id) => void (showNote(id) || navigate(`/notes/${id}`))) }))
      .catch(failed);
  }

  return (
    <>
      <span ref={at} className="contents">
        {children(t(working ? "addVerse.move" : "addVerse.moveTo"), () => (working ? to(working.id) : setPicking(true)))}
      </span>
      <AnchoredPanel
        open={picking && !!picker}
        onOpenChange={(open) => !open && setPicking(false)}
        anchor={{ getBoundingClientRect: () => (at.current?.firstElementChild ?? document.body).getBoundingClientRect() }}
        mobile={mobile}
        label={t("addVerse.pickMove")}
      >
        {picker && (
          <div data-note-list="" className="contents">
            <picker.NotePicker notes={notes} heading={t("addVerse.pickMove")} onPick={(note) => to(note.id)} onNew={() => to(null)} onClose={() => setPicking(false)} />
          </div>
        )}
      </AnchoredPanel>
    </>
  );
}
