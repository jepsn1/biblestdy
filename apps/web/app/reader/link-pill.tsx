import { rootEditor$, useCellValue } from "@mdxeditor/editor";
import { $getSelection, type LexicalEditor } from "lexical";
import { BookOpen } from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import "../locales/note-links";
import { INSERT_VERSE } from "./dialog-events";
import { $wordsToLink } from "./scripture-ref-node";

/** Whether the words selected in the note can be linked to a verse. */
export function useLinkable(editor: LexicalEditor | null): boolean {
  const [linkable, setLinkable] = useState(false);
  useEffect(() => {
    if (!editor) return;
    const read = () => setLinkable(editor.getEditorState().read(() => !!$wordsToLink($getSelection())));
    read();
    return editor.registerUpdateListener(read);
  }, [editor]);
  return linkable;
}

const HIGH = 40;

/**
 * "Link to verse" at the words just selected (owner, 2026-12-27), with a mouse
 * or the keys. Over them, else under where the tools would cover it; it lies in
 * the text and scrolls with it. Never on touch: the phone's own menu stands
 * there, and the toolbar's verse button does the same.
 */
export function LinkPill() {
  const editor = useCellValue(rootEditor$);
  const { t } = useTranslation();
  const linkable = useLinkable(editor);
  const [at, setAt] = useState<{ host: HTMLElement; left: number; top: number } | null>(null);
  useEffect(() => {
    const root = editor?.getRootElement();
    const host = root?.closest<HTMLElement>(".mdxeditor");
    if (!linkable || !root || !host) return;
    let pressed = false;
    let touch = false;
    const place = () => {
      const sel = window.getSelection();
      if (pressed || touch || !sel?.rangeCount || sel.isCollapsed || !root.contains(sel.anchorNode)) return setAt(null);
      const lines = [...sel.getRangeAt(0).getClientRects()].filter((r) => r.width > 1);
      const [first, last] = [lines[0], lines.at(-1)];
      if (!first || !last) return setAt(null);
      const box = host.getBoundingClientRect();
      const tools = host.querySelector('[role="toolbar"]')?.getBoundingClientRect().bottom ?? 0;
      const over = first.top - HIGH - 6;
      const left = Math.max(8, Math.min(first.left - box.left, box.width - 180));
      setAt({ host, left, top: (over > tools ? over : last.bottom + 6) - box.top });
    };
    const press = (e: PointerEvent) => {
      if ((e.target as Element).closest?.("[data-link-pill]")) return;
      touch = e.pointerType === "touch";
      pressed = e.type === "pointerdown";
      if (pressed) setAt(null);
      else requestAnimationFrame(place);
    };
    // Mounted while the mouse still selects: shown at its release
    pressed = !!root.querySelector(":active") || root.matches(":active");
    touch = window.matchMedia("(pointer: coarse)").matches;
    place();
    const events = ["pointerdown", "pointerup", "pointercancel"] as const;
    for (const e of events) window.addEventListener(e, press, true);
    document.addEventListener("selectionchange", place);
    window.addEventListener("resize", place);
    return () => {
      for (const e of events) window.removeEventListener(e, press, true);
      document.removeEventListener("selectionchange", place);
      window.removeEventListener("resize", place);
      setAt(null);
    };
  }, [editor, linkable]);
  if (!at) return null;
  return createPortal(
    <div data-link-pill="" className="link-pill" style={{ left: at.left, top: at.top }}>
      <button
        type="button"
        className="note-tool row-answers"
        // The words stay selected
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => {
          setAt(null);
          window.dispatchEvent(new Event(INSERT_VERSE));
        }}
      >
        <BookOpen aria-hidden />
        {t("noteLinks.toVerse")}
      </button>
    </div>,
    at.host,
  );
}
