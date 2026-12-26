import type { Annotation } from "@biblestdy/shared";
import { useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { leaveOpen } from "~/lib/back-closes";
import { bookLocale, useBookName } from "~/lib/book-name";
import { useKeepTyped } from "~/lib/margin-drafts";
import { referenceLabel } from "~/lib/reference-label";
import "../locales/notes-home";
import { MarginPanel, useMarginText } from "../reader/margin-panel";
import { useNoteList } from "./list-context";
import { noteTitle } from "./note-title";
import { openMarginInBible } from "./open-in-bible";
import { passageGroups } from "./passage-list";
import { marginPlace, type WrittenNote } from "./written";

/**
 * The reader's margin sheet on Notes (phones): a margin note's row opens it.
 * Its text, Edit, the way to the verse, the notes that cite it, its mark and
 * Delete. What is being written is saved however it is left; only Cancel and
 * Esc throw it away.
 */
export function MarginNoteSheet({ margin, items, onClose }: { margin: Annotation | undefined; items: readonly WrittenNote[]; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const nameOf = useBookName();
  const navigate = useNavigate();
  const { shelves, margins, noteHref } = useNoteList();
  const [writing, setWriting] = useState(false);
  const draft = useMarginText();
  useKeepTyped(writing ? margin : null, draft.text);
  const field = useRef<HTMLTextAreaElement>(null);
  /** The last one shown: it slides away with its words. */
  const [last, setLast] = useState(margin);
  if (margin && margin !== last) setLast(margin);
  const shown = margin ?? last;

  /** Left while writing, whatever took the sheet away. */
  const left = useRef<(() => void) | null>(null);
  useEffect(() => {
    left.current = writing && margin ? () => margins.finish(margin, draft.text) : null;
  });
  const keep = () => {
    left.current?.();
    left.current = null;
  };
  useEffect(() => {
    const onHide = () => document.visibilityState === "hidden" && left.current && close(true);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      keep();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once; the refs are current
  }, []);

  function close(save: boolean) {
    if (save) keep();
    left.current = null;
    setWriting(false);
    onClose();
    const row = margin && document.querySelector<HTMLElement>(`[data-margin-row="${margin.id}"] > button`);
    row?.focus({ preventScroll: true });
  }
  /** The focus is given inside the tap: later, iOS keeps the keyboard down. */
  function edit() {
    if (!margin) return;
    const text = margin.text ?? "";
    flushSync(() => {
      draft.begin(text);
      setWriting(true);
    });
    field.current?.focus({ preventScroll: true });
    field.current?.setSelectionRange(text.length, text.length);
  }
  const leave = (to: string) => {
    onClose();
    leaveOpen(() => void navigate(to));
  };

  const ref = shown && marginPlace(shown, shelves.localizer);
  const label = ref ? referenceLabel(ref, nameOf, bookLocale(i18n.language)) : "";
  const notes = useMemo(() => {
    if (!ref) return [];
    const { book, chapter, verse, endVerse } = ref;
    return passageGroups(items, { kind: "passage", book, chapter, verse, endVerse }, shelves).on.map((w) => ({ noteId: w.id, title: noteTitle(w.note, t("note.untitled")) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `ref` is made of `shown`
  }, [items, shown, shelves, t]);
  const own = shown && shelves.abbrOf(shown.translationId) === shelves.localizer.abbr;

  return (
    <MarginPanel
      open={!!margin}
      heading={t("margin.heading", { ref: label })}
      mobile
      saved={shown?.text}
      writing={writing}
      draft={draft}
      fieldRef={field}
      onClose={(keyboard) => close(!keyboard)}
      onEdit={edit}
      onSave={() => close(true)}
      onCancel={() => setWriting(false)}
      onAsNote={(text) =>
        margin &&
        void margins.asNote(margin, text).then((to) => {
          if (!to) return;
          left.current = null;
          setWriting(false);
          leave(to);
        })
      }
      rows={({ MarginRows }) =>
        shown && (
          <MarginRows
            mobile
            annotation={shown}
            notes={notes}
            read={{
              label: t("notesHome.read", { chapter: label }),
              onRead: () => {
                const { to, onClick } = openMarginInBible(shown, shelves.localizer);
                onClick?.();
                leave(to);
              },
            }}
            onOpenNote={(id) => leave(noteHref(id))}
            onAdded={onClose}
            onOpen={(id) => leave(noteHref(id))}
            onMark={own ? (mark) => margins.mark(shown.id, mark) : undefined}
            onDelete={() => {
              onClose();
              margins.remove(shown.id);
            }}
          />
        )
      }
    />
  );
}
