import type { LexicalEditor } from "lexical";

/** Runs every cleanup (Lexical's register* functions each return one). */
export function mergeRegister(...cleanups: (() => void)[]): () => void {
  return () => {
    for (const c of cleanups) c();
  };
}

/** Focus back in the editor. Lexical's own focus() works through the DOM
 * selection, which a selected chip (a node selection) doesn't have. */
export function focusEditor(editor: LexicalEditor, select?: () => void): void {
  editor.getRootElement()?.focus({ preventScroll: true });
  if (select) editor.update(select);
  editor.focus();
}

/** Update tag: a page from paper is taken out again, its verses with it, by
 * the person who just had it put in. */
export const PAGE_TAKEN_BACK = "page-taken-back";
