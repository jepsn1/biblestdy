import type { Annotation, Highlight } from "@biblestdy/shared";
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
const adding = lazyModule(() => import("./add-clipping"));
// Here before they are asked for: the network can be gone by then
notePicker.preload();
adding.preload();

/**
 * "Add to note": the annotation goes into a note as a strip torn out of the page
 * (add-clipping.ts), and stays in the Bible as it is. With a note open it goes
 * straight there; else the list of them comes up, "New note" first. In the
 * annotation's sheet and in its editor; `children` draws the control.
 */
export function AddAnnotation({ annotation, highlight, text, mobile = false, onAdded, onOpen, children }: {
  annotation: Annotation;
  /** On the same words, where its rows are too: one strip shows both. */
  highlight?: Highlight;
  /** What it says now: typed and not saved counts. */
  text: string;
  mobile?: boolean;
  /** Chosen: a sheet over the text closes. */
  onAdded?: () => void;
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

  useEffect(() => void adding.load().then((m) => m.getReady(), () => undefined), []);
  const failed = (e: unknown) => void notifyError(e, { message: t("addVerse.annotationFailed") });
  useEffect(() => {
    if (picking && error) failed(error);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once for each failure
  }, [picking, error]);

  function to(noteId: string | null) {
    setPicking(false);
    onAdded?.();
    adding
      .load()
      .then((m) => m.addClipping({ annotation, highlight, text, to: noteId, onOpen: onOpen ?? ((id) => void (showNote(id) || navigate(`/notes/${id}`))) }))
      .catch(failed);
  }

  return (
    <>
      <span ref={at} className="contents">
        {children(t(working ? "menu.addToOpen" : "menu.noteLink"), () => (working ? to(working.id) : setPicking(true)))}
      </span>
      <AnchoredPanel
        open={picking && !!picker}
        onOpenChange={(open) => !open && setPicking(false)}
        anchor={{ getBoundingClientRect: () => (at.current?.firstElementChild ?? document.body).getBoundingClientRect() }}
        mobile={mobile}
        label={t("addVerse.pickAnnotation")}
      >
        {picker && (
          <div data-note-list="" className="contents">
            <picker.NotePicker notes={notes} heading={t("addVerse.pickAnnotation")} onPick={(note) => to(note.id)} onNew={() => to(null)} onClose={() => setPicking(false)} />
          </div>
        )}
      </AnchoredPanel>
    </>
  );
}
