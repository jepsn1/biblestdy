import { useLayoutEffect, useRef, type Ref } from "react";
import { useTranslation } from "react-i18next";
import { cn, focusTitle } from "~/lib/utils";

/**
 * A note's title: a row of its own that grows with the words, to three lines,
 * and is one line while the text is being written. Enter goes on to the text.
 */
export function TitleField({
  ref,
  value,
  onChange,
  onEnter,
  oneLine,
  className,
}: {
  ref: React.RefObject<HTMLTextAreaElement | null>;
  value: string;
  onChange: (value: string) => void;
  onEnter: () => void;
  oneLine: boolean;
  /** Its text size. */
  className?: string;
}) {
  const { t } = useTranslation();
  // As high as its words (field-sizing isn't in Safari yet), again when the
  // width or the text size changes
  const fitted = useRef("");
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      el.style.height = "auto";
      el.style.height = `${el.scrollHeight}px`;
      fitted.current = `${el.clientWidth}:${getComputedStyle(el).fontSize}`;
    };
    fit();
    const ro = new ResizeObserver(() => {
      if (fitted.current !== `${el.clientWidth}:${getComputedStyle(el).fontSize}`) fit();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref, value, oneLine]);
  return (
    <textarea
      ref={ref as Ref<HTMLTextAreaElement>}
      rows={1}
      value={value}
      onChange={(e) => onChange(e.target.value.replace(/\s*[\r\n]+\s*/g, " "))}
      onKeyDown={(e) => {
        if (e.key !== "Enter" || e.nativeEvent.isComposing || e.metaKey || e.ctrlKey) return;
        e.preventDefault();
        onEnter();
      }}
      placeholder={t("note.titlePlaceholder")}
      // Keep password managers/autofill out of a document title
      autoComplete="off"
      data-1p-ignore
      data-lpignore="true"
      data-bwignore
      data-form-type="other"
      data-note-title=""
      enterKeyHint="next"
      aria-label={t("note.titleLabel")}
      className={cn(
        "block w-full resize-none bg-transparent font-serif font-medium hyphens-auto placeholder:text-muted-foreground",
        oneLine ? "max-h-[1lh] overflow-hidden" : "max-h-[3lh]",
        className,
        focusTitle,
      )}
    />
  );
}
