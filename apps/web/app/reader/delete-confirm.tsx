import { useEffect, useId, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "~/components/ui/button";

export type DeleteConfirmProps = { title: string; onKeep: () => void; onDelete: () => void };

/**
 * "Delete “Sermon”? You can restore it for 30 days…" (#261 panel Q3): a
 * card under the header, where the eye is — not a modal over the writing. It
 * asks as our dialogs do. Focus lands on Keep (the safe choice); Enter or Esc there keeps
 * the note — only Delete deletes.
 */
export function DeleteConfirm({ title, onKeep, onDelete }: DeleteConfirmProps) {
  const { t } = useTranslation();
  const keepRef = useRef<HTMLButtonElement>(null);
  const id = useId();
  useEffect(() => keepRef.current?.focus({ preventScroll: true }), []);
  // Esc on either button keeps the note (and doesn't close the panel)
  const escKeeps = (e: React.KeyboardEvent) => {
    if (e.key !== "Escape") return;
    e.preventDefault();
    e.stopPropagation();
    onKeep();
  };
  const [question, rest] = (title ? t("note.confirmDelete", { title }) : t("note.confirmDeleteUntitled")).split("\n");
  return (
    <div className="note-edge pb-3">
      <div role="group" aria-labelledby={id} data-note-confirm="" className="@container surface-card p-[20px]">
        <div className="flex flex-col gap-4 @min-[36rem]:flex-row @min-[36rem]:items-center @min-[36rem]:gap-6">
          <p id={id} className="min-w-0 flex-1">
            <span className="block font-serif text-lead font-medium text-pretty break-words">{question} </span>
            <span className="block text-phone text-pretty text-muted-foreground">{rest}</span>
          </p>
          <div className="flex flex-wrap justify-end gap-3">
            <Button ref={keepRef} variant="ghost" size="touch" onClick={onKeep} onKeyDown={escKeeps}>
              {t("note.keep")}
            </Button>
            <Button variant="destructive" size="touch" onClick={onDelete} onKeyDown={escKeeps}>
              {t("note.deleteNote")}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
