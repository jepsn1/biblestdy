import { useLayoutEffect, useRef, type Ref } from "react";
import { useTranslation } from "react-i18next";
import { cn, focusTitle } from "~/lib/utils";

/**
 * A note's title: a row of its own that grows with the words, to three lines
 * (`lines`, until it is being written), and is one line while the text is
 * being written. What doesn't fit fades out (app.css). Enter goes on to the text.
 */
export function TitleField({
  ref,
  value,
  onChange,
  onEnter,
  oneLine,
  lines = 3,
  className,
}: {
  ref: React.RefObject<HTMLTextAreaElement | null>;
  value: string;
  onChange: (value: string) => void;
  onEnter: () => void;
  oneLine: boolean;
  lines?: 2 | 3;
  /** Its text size (and, where that is large, hyphens). */
  className?: string;
}) {
  const { t } = useTranslation();
  // As high as its words (field-sizing isn't in Safari yet), again when the
  // width or the text size changes
  const fitted = useRef("");
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const mark = () => el.toggleAttribute("data-cut", el.scrollHeight > el.clientHeight + 1);
    const fit = () => {
      el.style.height = "auto";
      el.style.height = `${el.scrollHeight}px`;
      fitted.current = `${el.clientWidth}:${getComputedStyle(el).fontSize}`;
      mark();
    };
    fit();
    // Another face, other line breaks
    let here = true;
    void document.fonts?.ready.then(() => here && fit());
    const ro = new ResizeObserver(() => {
      if (fitted.current !== `${el.clientWidth}:${getComputedStyle(el).fontSize}`) fit();
      else mark();
    });
    ro.observe(el);
    return () => {
      here = false;
      ro.disconnect();
    };
  }, [ref, value, oneLine, lines]);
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
      onBlur={(e) => void (e.currentTarget.scrollTop = 0)}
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
        // Its lines are lower than g and p reach: room under the last one
        "block w-full resize-none bg-transparent pb-[0.15em] font-serif font-medium break-words placeholder:text-muted-foreground",
        oneLine ? "max-h-[calc(1lh+0.15em)] overflow-hidden" : cn("max-h-[calc(3lh+0.15em)]", lines === 2 && "not-focus:max-h-[calc(2lh+0.15em)]"),
        className,
        focusTitle,
      )}
    />
  );
}
