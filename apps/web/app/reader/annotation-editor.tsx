import { useEffect, useRef } from "react";
import type { Annotation, AnnotationMark } from "@biblestdy/shared";
import { useTranslation } from "react-i18next";
import { Button } from "~/components/ui/button";
import { useKeepTyped } from "~/lib/margin-drafts";
import { cn, focusField } from "~/lib/utils";
import { MarginLimit } from "./margin-sheet";
import { useMarginText } from "./margin-panel";
import { AddAnnotation } from "./add-annotation";

/** Pen styles in the editor's order. */
const MARK_STYLES: AnnotationMark[] = ["underline", "circle", "bracket"];

/** Edit an annotation's text in place (the desktop margin box): ⌘/Ctrl+Enter saves, Esc cancels,
 * Delete removes; left any other way, what was written is saved. */
export function AnnotationEditor({
  annotation,
  onSave,
  onRemove,
  onCancel,
  mark,
  onMark,
  onRemoveText,
  onAsNote,
  onOpenNote,
  className,
}: {
  annotation: Annotation;
  /** How the words are marked — shown as a choice when given (several words). */
  mark?: AnnotationMark;
  onMark?: (mark: AnnotationMark) => void;
  /** Keep the mark, drop the margin text. */
  onRemoveText?: () => void;
  onSave: (text: string) => void;
  onRemove: () => void;
  /** Closed with nothing to save. */
  onCancel: () => void;
  /** True once the note is there. */
  onAsNote: (text: string) => Promise<boolean>;
  /** Away from the text: how a note is opened there. */
  onOpenNote?: (noteId: string) => void;
  className?: string;
}) {
  const { t } = useTranslation();
  const draft = useMarginText(annotation.text ?? "");
  useKeepTyped(annotation, draft.text);
  const ref = useRef<HTMLTextAreaElement>(null);
  // Opened on purpose (click / Enter on the annotation): focus the field
  useEffect(() => ref.current?.focus({ preventScroll: true }), []);
  /** What is in the field, until it is saved or thrown away: left any other
   * way (a click beside it, a page turned), it is saved. */
  const root = useRef<HTMLDivElement>(null);
  const pending = useRef<(() => void) | null>(null);
  const words = draft.text.trim();
  const save = () => {
    pending.current = null;
    if (words) onSave(words);
    else if (onRemoveText) onRemoveText(); // emptied: the mark stays, with Undo
    else onCancel();
  };
  const decided = (then: () => void) => () => {
    pending.current = null;
    then();
  };
  const cancel = decided(onCancel);
  const leave = useRef(cancel);
  useEffect(() => {
    const changed = words !== (annotation.text ?? "").trim();
    pending.current = changed ? save : null;
    leave.current = changed ? save : cancel;
  });
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      // The list of notes it can go to isn't beside it
      if (!root.current?.contains(e.target as Node) && !(e.target as Element).closest?.("[data-note-list]")) leave.current();
    };
    document.addEventListener("pointerdown", onDown, true);
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
      pending.current?.();
    };
  }, []);
  return (
    <div
      ref={root}
      data-annotation-editing
      className={cn("annotation-editor surface-float rounded-field", className)}
    >
      <textarea
        spellCheck={false}
        ref={ref}
        value={draft.text}
        onChange={(e) => draft.write(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) save();
          if (e.key === "Escape") {
            e.stopPropagation();
            cancel();
          }
        }}
        aria-label={t("menu.annotationPlaceholder")}
        className={focusField}
      />
      <MarginLimit text={draft.text} rest={draft.cut} onAsNote={(text) => void onAsNote(text).then((there) => there && cancel())} />
      {mark && onMark && (
        <div role="radiogroup" aria-label={t("marks.style")}>
          <span className="label">{t("marks.style")}</span>
          {/* A saved box stays a choice until another is picked */}
          {(mark === "contour" ? [...MARK_STYLES, mark] : MARK_STYLES).map((m) => (
            <button key={m} type="button" role="radio" aria-checked={mark === m} onClick={() => onMark(m)} className="row-answers">
              {t(`marks.${m}`)}
            </button>
          ))}
        </div>
      )}
      <div>
        <button type="button" data-danger="" className="row-answers" onClick={decided(onRemove)}>
          {t("note.delete")}
        </button>
        {onRemoveText && (
          <button type="button" className="row-answers" onClick={decided(onRemoveText)}>
            {t("marks.removeText")}
          </button>
        )}
        {words && (
          <AddAnnotation annotation={annotation} text={words} onOpen={onOpenNote}>
            {(label, onSelect) => (
              <button type="button" className="row-answers shrink-0 whitespace-nowrap" onClick={onSelect}>
                {label}
              </button>
            )}
          </AddAnnotation>
        )}
        {!mark && <span className="text-meta text-muted-foreground pointer-coarse:hidden">{t("note.escCancel")}</span>}
        <Button variant="paper" size="compact" className="grow" onClick={save}>
          {t("note.save")}
        </Button>
      </div>
    </div>
  );
}
