import { useEffect, useRef } from "react";
import type { Annotation, AnnotationMark } from "@biblestdy/shared";
import { useTranslation } from "react-i18next";
import { Button } from "~/components/ui/button";
import { useKeepTyped } from "~/lib/margin-drafts";
import { cn, focusField } from "~/lib/utils";
import { MarginLimit } from "./margin-sheet";
import { useMarginText } from "./margin-panel";
import { MARGIN_MAX } from "./margin-sheet-loader";

/** Pen styles in the editor's order. */
const MARK_STYLES: AnnotationMark[] = ["underline", "circle", "bracket"];

/** Edit an annotation's text in place (the desktop margin box): ⌘/Ctrl+Enter saves, Esc cancels, Delete removes. */
export function AnnotationEditor({
  annotation,
  onSave,
  onRemove,
  onCancel,
  mark,
  onMark,
  onRemoveText,
  onAsNote,
  onText,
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
  onCancel: () => void;
  onAsNote: (text: string) => void;
  /** Every change, for one who keeps what is left in it. */
  onText?: (text: string) => void;
  className?: string;
}) {
  const { t } = useTranslation();
  const draft = useMarginText(annotation.text ?? "");
  useKeepTyped(annotation, draft.text);
  const ref = useRef<HTMLTextAreaElement>(null);
  // Opened on purpose (click / Enter on the annotation): focus the field
  useEffect(() => ref.current?.focus({ preventScroll: true }), []);
  const save = () => {
    const trimmed = draft.text.trim();
    if (trimmed) onSave(trimmed);
    else if (onRemoveText) onRemoveText(); // emptied: the mark stays, with Undo
    else onCancel();
  };
  return (
    <div
      data-annotation-editing
      className={cn("annotation-editor surface-float rounded-field", className)}
    >
      <textarea
        ref={ref}
        value={draft.text}
        onChange={(e) => {
          draft.write(e.target.value);
          onText?.(e.target.value.slice(0, MARGIN_MAX));
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) save();
          if (e.key === "Escape") {
            e.stopPropagation();
            onCancel();
          }
        }}
        aria-label={t("menu.annotationPlaceholder")}
        className={focusField}
      />
      <MarginLimit text={draft.text} rest={draft.cut} onAsNote={onAsNote} />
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
        <button type="button" data-danger="" className="row-answers" onClick={onRemove}>
          {t("note.delete")}
        </button>
        {onRemoveText && (
          <button type="button" className="row-answers" onClick={onRemoveText}>
            {t("marks.removeText")}
          </button>
        )}
        {!mark && <span className="text-meta text-muted-foreground pointer-coarse:hidden">{t("note.escCancel")}</span>}
        <Button variant="paper" size="compact" className="grow" onClick={save}>
          {t("note.save")}
        </Button>
      </div>
    </div>
  );
}
