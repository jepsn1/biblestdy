import type { PaperCheck } from "@biblestdy/shared";
import { rootEditor$, useCellValue, useRealm } from "@mdxeditor/editor";
import { $getSelection, $isRangeSelection, type LexicalEditor, type NodeKey } from "lexical";
import { useContext, useEffect } from "react";
import { scrollWithin } from "~/lib/scroll-within";
import type { MarkedPlace, PaperBridge } from "../paper/contracts";
import { mergeRegister } from "./lexical-util";
import "./paper-bridge.css";
import { paperText, type TextSpot } from "./paper-text";
import { noteScroller } from "./note-scroll";
import { ScriptureRefContext } from "./ref-context";
import { stillView } from "./still-view";

/** Paper's hands in the open text (the panel makes the PaperBridge of them):
 * markdown out, null = nothing was done. */
export interface PaperTextHandle {
  insert(markdown: string): string | null;
  /** …under someone who is writing: their line and caret stay. */
  insertAt(markdown: string, at: MarkedPlace | null): string | null;
  mark: PaperBridge["mark"];
  inserted: PaperBridge["inserted"];
  undoInsert(): string | null;
  select(check: PaperCheck): boolean;
  replace(check: PaperCheck, markdown: string): string | null;
}

const HIGHLIGHT = "paper-check";
const same = (markdown: string) => markdown;

/** Paints a check's words; returns how to unpaint them, and where they are. */
function paint(editor: LexicalEditor, spot: TextSpot): { unpaint: () => void; words: Range | null } {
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
    return { unpaint: () => void CSS.highlights.delete(HIGHLIGHT), words: range };
  }
  first?.setAttribute("data-paper-check", "");
  return { unpaint: () => first?.removeAttribute("data-paper-check"), words: null };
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
    const still = <T,>(change: () => T): T => {
      const root = editor.getRootElement();
      const vp = noteScroller(root);
      const settle = root && vp ? stillView(vp, root) : null;
      const done = change();
      settle?.();
      return done;
    };
    /** The last page went in under someone writing: so it goes out. */
    let quiet = false;
    onPaperText({
      insert(markdown) {
        clear();
        quiet = false;
        const done = text.insert(markdown);
        if (done) requestAnimationFrame(() => scrollWithin(editor.getElementByKey(done.firstKey), "center"));
        return done && bodyOf(done.markdown);
      },
      insertAt(markdown, at) {
        clear();
        quiet = true;
        const done = still(() => text.insertAt(markdown, at));
        return done && bodyOf(done.markdown);
      },
      mark: text.mark,
      inserted: text.inserted,
      undoInsert() {
        const undone = quiet ? still(text.undoInsert) : text.undoInsert();
        return undone === null ? null : bodyOf(undone);
      },
      select(check) {
        clear();
        const spot = text.find(check);
        if (!spot) return false;
        const painted = paint(editor, spot);
        unpaint = painted.unpaint;
        // The question it belongs to makes room for the text first
        requestAnimationFrame(() => {
          const el = editor.getElementByKey(spot.start.key);
          scrollWithin(el, "center", painted.words ?? el);
        });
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
