import type { PaperCheck } from "@biblestdy/shared";
import { rootEditor$, useCellValue, useRealm } from "@mdxeditor/editor";
import { $getSelection, $isRangeSelection, type LexicalEditor, type NodeKey } from "lexical";
import { useContext, useEffect } from "react";
import { mergeRegister } from "./lexical-util";
import "./paper-bridge.css";
import { paperText, type TextSpot } from "./paper-text";
import { ScriptureRefContext } from "./ref-context";

/** Paper's hands in the open text (the panel makes the PaperBridge of them):
 * markdown out, null = nothing was done. */
export interface PaperTextHandle {
  insert(markdown: string): string | null;
  undoInsert(): string | null;
  select(check: PaperCheck): boolean;
  replace(check: PaperCheck, markdown: string): string | null;
}

const HIGHLIGHT = "paper-check";
const same = (markdown: string) => markdown;

function reveal(el: HTMLElement | null) {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  el?.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
}

/** Paints a check's words; returns how to unpaint them. */
function paint(editor: LexicalEditor, spot: TextSpot): () => void {
  const point = ({ key, offset }: { key: NodeKey; offset: number }): [Node, number] | null => {
    const el = editor.getElementByKey(key);
    const text = el && document.createTreeWalker(el, NodeFilter.SHOW_TEXT).nextNode();
    return text ? [text, Math.min(offset, text.textContent?.length ?? 0)] : null;
  };
  const from = point(spot.start);
  const to = point(spot.end);
  const first = editor.getElementByKey(spot.start.key);
  // A verse chip draws its own label: the whole of it
  const chip = first?.matches("[data-scripture-ref]");
  if (!chip && from && to && typeof Highlight === "function" && CSS.highlights) {
    const range = document.createRange();
    range.setStart(...from);
    range.setEnd(...to);
    CSS.highlights.set(HIGHLIGHT, new Highlight(range));
    return () => void CSS.highlights.delete(HIGHLIGHT);
  }
  first?.setAttribute("data-paper-check", "");
  return () => first?.removeAttribute("data-paper-check");
}

/** In the editor: keeps the caret in mind for the page to come, and hands
 * the text over to the panel while it is open. */
export function PaperTextBridge() {
  const realm = useRealm();
  const editor = useCellValue(rootEditor$);
  const { onPaperText, bodyOf = same } = useContext(ScriptureRefContext);
  useEffect(() => {
    if (!editor || !onPaperText) return;
    const text = paperText(realm, editor);
    let unpaint: (() => void) | null = null;
    const clear = () => {
      unpaint?.();
      unpaint = null;
    };
    onPaperText({
      insert(markdown) {
        clear();
        const done = text.insert(markdown);
        if (done) requestAnimationFrame(() => reveal(editor.getElementByKey(done.firstKey)));
        return done && bodyOf(done.markdown);
      },
      undoInsert() {
        const undone = text.undoInsert();
        return undone === null ? null : bodyOf(undone);
      },
      select(check) {
        clear();
        const spot = text.find(check);
        if (!spot) return false;
        unpaint = paint(editor, spot);
        reveal(editor.getElementByKey(spot.start.key));
        return true;
      },
      replace(check, markdown) {
        clear();
        const done = text.replace(check, markdown);
        return done === null ? null : bodyOf(done);
      },
    });
    const stop = mergeRegister(
      editor.registerUpdateListener(({ editorState, dirtyElements, dirtyLeaves }) => {
        if (dirtyElements.size || dirtyLeaves.size) clear();
        editorState.read(() => {
          const selection = $getSelection();
          if ($isRangeSelection(selection)) text.remember(selection.clone());
        });
      }),
      editor.registerRootListener((root, previous) => {
        previous?.removeEventListener("pointerdown", clear);
        root?.addEventListener("pointerdown", clear);
      }),
      clear,
    );
    return () => {
      stop();
      onPaperText(null);
    };
  }, [realm, editor, onPaperText, bodyOf]);
  return null;
}
