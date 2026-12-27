import { X } from "lucide-react";
import { useState, type ReactNode, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { modKey } from "~/components/hint";
import { Button } from "~/components/ui/button";
import { ScrollArea } from "~/components/ui/scroll-area";
import { useLazyModule } from "~/lib/lazy-module";
import { cn, focusField, focusRing } from "~/lib/utils";
import { NOTE_INK_TEXT } from "./highlight-colors";
import { MARGIN_MAX, marginSheet } from "./margin-sheet-loader";
import { AnchoredPanel, type VirtualAnchor } from "./selection-menu";

/** A margin note's words while they are written. No letter past the limit; of
 * a paste (or dictation) the end is kept for "Continue as a note" (`cut`). */
export function useMarginText(start = "") {
  const [text, setText] = useState(start);
  const [cut, setCut] = useState("");
  return {
    text,
    cut,
    begin(next: string) {
      setText(next);
      setCut("");
    },
    write(next: string) {
      if (next.length > MARGIN_MAX) {
        if (next.length - text.length < 2) return;
        setCut(next.slice(MARGIN_MAX));
      }
      setText(next.slice(0, MARGIN_MAX));
    },
  };
}
export type MarginText = ReturnType<typeof useMarginText>;

/** What stands round the field stops growing at large text: over a keyboard on
 * a small phone the field needs the room. */
const SMALL_GROWTH = "py-1 text-[min(var(--text-phone),21px)]";

/**
 * The margin sheet (margin-notes-spec 3.5), in the reader and on Notes: a
 * margin note read, or written. A drawer on a phone, a panel at the words on a
 * desktop. The field is here, not in the lazy part: iOS raises the keyboard
 * only for one that takes the focus inside the tap.
 */
export function MarginPanel({
  open,
  heading,
  mobile,
  anchor = null,
  saved,
  writing,
  draft,
  fieldRef,
  onClose,
  onEdit,
  onSave,
  onCancel,
  onAsNote,
  rows,
}: {
  open: boolean;
  /** "Margin note · John 3:2–3" */
  heading: string;
  mobile: boolean;
  anchor?: VirtualAnchor | null;
  /** Its text, being read. */
  saved: string | null | undefined;
  writing: boolean;
  draft: MarginText;
  fieldRef: RefObject<HTMLTextAreaElement | null>;
  /** Esc (`keyboard`) throws away what is being written; a tap beside it, a
   * swipe and × keep it. */
  onClose: (keyboard: boolean) => void;
  onEdit: () => void;
  onSave: (keyboard: boolean) => void;
  onCancel: (keyboard: boolean) => void;
  onAsNote: (text: string) => void;
  /** Under the text, once the lazy part is in. */
  rows: (sheet: typeof import("./margin-sheet")) => ReactNode;
}) {
  const { t } = useTranslation();
  const sheet = useLazyModule(marginSheet, open).value;
  return (
    <AnchoredPanel
      open={open}
      onOpenChange={(next, keyboard) => !next && onClose(keyboard)}
      anchor={anchor}
      mobile={mobile}
      label={heading}
      initialFocus={writing ? fieldRef : undefined}
    >
      <div className="flex min-h-[32px] shrink-0 items-center justify-between gap-2 px-[2px]">
        <h2 aria-hidden className="min-w-0 text-[min(var(--text-list),18px)] leading-snug font-medium text-muted-foreground">{heading}</h2>
        {!writing && (
          <Button variant="ghost" size="touch" className="-my-1 -mr-[12px] shrink-0 gap-[6px] px-[12px] text-list" onClick={(e) => onClose(e.detail === 0)}>
            <X aria-hidden />
            {t("note.closeShort")}
          </Button>
        )}
      </div>
      {writing ? (
        <>
          {/* Large text on a small phone: this scrolls, Cancel and Save stay */}
          <ScrollArea className="flex min-h-0 flex-col" viewportClassName="min-h-0">
            <textarea
              spellCheck={false}
              ref={fieldRef}
              value={draft.text}
              onChange={(e) => draft.write(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) onSave(true);
              }}
              placeholder={t("menu.annotationPlaceholder")}
              aria-label={t("menu.annotationPlaceholder")}
              className={cn(
                "block h-24 w-full resize-none rounded-field border border-transparent bg-wash px-[14px] py-[10px] font-serif text-phone focus-visible:bg-transparent",
                focusField,
              )}
            />
            {sheet && <sheet.MarginLimit text={draft.text} rest={draft.cut} onAsNote={onAsNote} />}
          </ScrollArea>
          <div className="flex shrink-0 items-center justify-between gap-2">
            <span className="text-meta whitespace-nowrap text-muted-foreground pointer-coarse:hidden">{t("menu.saveHint", { mod: modKey() })}</span>
            {/* On a phone the keyboard is up: two halves of one line, not stacked */}
            <span className={cn("ml-auto flex gap-2", mobile && "w-full gap-3 *:flex-1")}>
              <Button variant="ghost" size="touch" className={SMALL_GROWTH} onClick={(e) => onCancel(e.detail === 0)}>
                {t("menu.cancel")}
              </Button>
              <Button variant="paper" size="touch" className={SMALL_GROWTH} onClick={(e) => onSave(e.detail === 0)}>
                {t("menu.save")}
              </Button>
            </span>
          </div>
        </>
      ) : (
        saved && (
          <ScrollArea className="flex min-h-0 flex-col" viewportClassName={mobile ? "min-h-0" : "max-h-[60dvh]"}>
            <button
              type="button"
              data-margin-text=""
              onClick={onEdit}
              className={cn("block w-full rounded-chip px-[2px] text-left font-serif text-reading break-words whitespace-pre-wrap italic", focusRing)}
              style={{ color: NOTE_INK_TEXT }}
            >
              {saved}
            </button>
            <Button variant="soft" size="touch" className="my-[10px]" onClick={onEdit}>
              {t("margin.edit")}
            </Button>
            {sheet && rows(sheet)}
          </ScrollArea>
        )
      )}
    </AnchoredPanel>
  );
}
