import type { PaperCheck } from "@biblestdy/shared";
import * as MDX from "@mdxeditor/editor";
import {
  codeBlockEditorDescriptors$,
  defaultCodeBlockLanguage$,
  directiveDescriptors$,
  importVisitors$,
  jsxComponentDescriptors$,
  markdown$,
  syntaxExtensions$,
  type NodeRef,
  type Realm,
} from "@mdxeditor/editor";
import {
  $createRangeSelection,
  $createTextNode,
  $getNodeByKey,
  $getRoot,
  $isElementNode,
  $isLineBreakNode,
  $isParagraphNode,
  $isTextNode,
  $setSelection,
  HISTORY_PUSH_TAG,
  SKIP_DOM_SELECTION_TAG,
  UNDO_COMMAND,
  type BaseSelection,
  type EditorState,
  type LexicalEditor,
  type LexicalNode,
  type NodeKey,
} from "lexical";
import { $isScriptureRefNode } from "./scripture-ref-node";

/**
 * Paper's hands in the note's text: blocks put in and taken back, a check's
 * words found and replaced. Pure Lexical (no React, no focus), so it runs
 * headless in tests; paper-bridge.tsx gives it to the panel.
 *
 * Not MDXEditor's own methods: `insertMarkdown` silently does nothing without
 * a selection and replaces a selected one, and `setMarkdown` mutes the change
 * event, so autosave would never see the text.
 */

/** Two pieces MDXEditor exports at runtime but keeps out of its typings. */
const internals = MDX as unknown as {
  importMarkdownToLexical: (o: Record<string, unknown>) => void;
  mdastExtensions$: NodeRef<unknown[]>;
};

/** Markdown as top-level nodes; null when the editor can't read it. Call
 * inside editor.update. */
function $blocksOf(realm: Realm, markdown: string): LexicalNode[] | null {
  const nodes: LexicalNode[] = [];
  try {
    internals.importMarkdownToLexical({
      // A stand-in for the root: visitors only append to it
      root: { append: (...n: LexicalNode[]) => void nodes.push(...n), getType: () => "root" },
      markdown,
      visitors: realm.getValue(importVisitors$),
      syntaxExtensions: realm.getValue(syntaxExtensions$),
      mdastExtensions: realm.getValue(internals.mdastExtensions$),
      jsxComponentDescriptors: realm.getValue(jsxComponentDescriptors$),
      directiveDescriptors: realm.getValue(directiveDescriptors$),
      codeBlockEditorDescriptors: realm.getValue(codeBlockEditorDescriptors$),
      defaultCodeBlockLanguage: realm.getValue(defaultCodeBlockLanguage$),
    });
  } catch (e) {
    console.error("[paper] markdown not readable", e instanceof Error ? e.name : "");
    return null;
  }
  // The import ends in an empty line to type on; the note has its own
  while ($isBlank(nodes.at(-1))) nodes.pop();
  return nodes;
}

const $isBlank = (node: LexicalNode | null | undefined) => $isParagraphNode(node) && node.isEmpty();

/** The top-level block a selection is in; null when it's gone. */
function $blockOf(selection: BaseSelection | null): LexicalNode | null {
  const key = selection?.getStartEndPoints()?.[1].key;
  const node = key ? $getNodeByKey(key) : null;
  return node?.isAttached() ? node.getTopLevelElement() : null;
}

/** The note as one line of plain text; `at[i]` is where character i lives
 * (null: a space between blocks). */
type Flat = { text: string; at: ({ key: NodeKey; offset: number } | null)[] };

function $flatten(): Flat {
  const flat: Flat = { text: "", at: [] };
  const push = (char: string, at: Flat["at"][number]) => {
    const space = /\s/u.test(char);
    if (space && (flat.text === "" || flat.text.endsWith(" "))) return;
    flat.text += space ? " " : char;
    flat.at.push(at);
  };
  const walk = (node: LexicalNode) => {
    if ($isTextNode(node) || $isScriptureRefNode(node)) {
      const text = node.getTextContent();
      for (let i = 0; i < text.length; i++) push(text[i], { key: node.getKey(), offset: i });
    } else if ($isElementNode(node)) {
      node.getChildren().forEach(walk);
      if (!node.isInline()) push(" ", null);
    } else if ($isLineBreakNode(node) || !node.isInline()) push(" ", null);
  };
  walk($getRoot());
  return flat;
}

const oneLine = (s: string) => s.replace(/\s+/gu, " ").trim();
/** Letters and digits only: a mark of emphasis or a bullet in a check's
 * context never keeps it from matching. */
const bare = (s: string) => s.replace(/[^\p{L}\p{N}]/gu, "");
/** One side of the context is enough when it says this much (the other side
 * holds a word that was just corrected); less will do for words that stand
 * in the note only once. */
const ONE_SIDE = 6;
const ONE_SIDE_ONCE = 3;

/** Where a check's words stand in `text`, by the words and what stood
 * around them; null when that isn't exactly one place. */
export function locateQuote(text: string, check: Pick<PaperCheck, "quote" | "before" | "after">): { start: number; end: number } | null {
  const quote = oneLine(check.quote);
  if (!quote) return null;
  const before = bare(check.before);
  const after = bare(check.after);
  const enough = text.indexOf(quote) === text.lastIndexOf(quote) ? ONE_SIDE_ONCE : ONE_SIDE;
  const both: number[] = [];
  const one: number[] = [];
  for (let at = text.indexOf(quote); at >= 0; at = text.indexOf(quote, at + 1)) {
    const left = bare(text.slice(0, at)).endsWith(before);
    const right = bare(text.slice(at + quote.length)).startsWith(after);
    if (left && right) both.push(at);
    else if ((left && before.length >= enough) || (right && after.length >= enough)) one.push(at);
  }
  const found = both.length ? both : one;
  return found.length === 1 ? { start: found[0], end: found[0] + quote.length } : null;
}

export type TextSpot = { start: { key: NodeKey; offset: number }; end: { key: NodeKey; offset: number } };

/** A check's words as places in the text; a verse chip only as a whole. */
function $spotOf(check: PaperCheck): TextSpot | null {
  const flat = $flatten();
  const hit = locateQuote(flat.text, check);
  if (!hit) return null;
  const inside = flat.at.slice(hit.start, hit.end).filter((a) => a !== null);
  const first = inside[0];
  const last = inside.at(-1);
  if (!first || !last) return null;
  const chips = new Set(inside.map((a) => a.key).filter((key) => $isScriptureRefNode($getNodeByKey(key))));
  if (chips.size) {
    const whole = first.key === last.key && first.offset === 0 && last.offset + 1 === $getNodeByKey(first.key)?.getTextContentSize();
    if (!whole) return null;
  }
  return { start: first, end: { key: last.key, offset: last.offset + 1 } };
}

export interface PaperText {
  /** The caret as it last stood, kept when focus leaves. */
  remember(selection: BaseSelection): void;
  /** Puts blocks after the one the caret was in, else at the end; an empty
   * line there is used up. null = not inserted. */
  insert(markdown: string): { markdown: string; firstKey: NodeKey } | null;
  /** Takes the last insertion back; null once the text was edited since. */
  undoInsert(): string | null;
  find(check: PaperCheck): TextSpot | null;
  /** The resulting markdown; null = the words weren't found. */
  replace(check: PaperCheck, markdown: string): string | null;
}

export function paperText(realm: Realm, editor: LexicalEditor): PaperText {
  let caret: BaseSelection | null = null;
  let inserted: { before: EditorState; from: string; to: string } | null = null;
  const now = () => realm.getValue(markdown$);
  /** One undo step, at once; the DOM selection (so the keyboard) is left. */
  const step = (fn: () => void) => editor.update(fn, { discrete: true, tag: [HISTORY_PUSH_TAG, SKIP_DOM_SELECTION_TAG] });

  return {
    remember: (selection) => void (caret = selection),

    insert(markdown) {
      const before = editor.getEditorState();
      const from = now();
      let firstKey: NodeKey | null = null;
      step(() => {
        const blocks = $blocksOf(realm, markdown);
        if (!blocks?.length) return;
        const at = $blockOf(caret) ?? $getRoot().getLastChild();
        if (at) blocks.reduce((prev, node) => (prev.insertAfter(node), node), at);
        else $getRoot().append(...blocks);
        if (at && $isBlank(at)) {
          $setSelection(null); // it may stand in the line that goes
          at.remove();
        }
        firstKey = blocks[0].getKey();
      });
      const to = now();
      if (!firstKey || to === from) return null;
      inserted = { before, from, to };
      return { markdown: to, firstKey };
    },

    undoInsert() {
      const last = inserted;
      if (!last || now() !== last.to) return null;
      inserted = null;
      editor.dispatchCommand(UNDO_COMMAND, undefined);
      if (now() !== last.from) editor.setEditorState(last.before, { tag: HISTORY_PUSH_TAG });
      return now();
    },

    find: (check) => editor.getEditorState().read(() => $spotOf(check)),

    replace(check, markdown) {
      let done = false;
      step(() => {
        const spot = $spotOf(check);
        const node = spot && $getNodeByKey(spot.start.key);
        if (!spot || !node) return;
        const blocks = $blocksOf(realm, markdown);
        const line = blocks?.length === 1 && $isParagraphNode(blocks[0]) ? blocks[0].getChildren() : null;
        // Not one plain line ("1. Mos", a stray "<"): the words themselves
        const nodes = line ?? (markdown.trim() ? [$createTextNode(oneLine(markdown))] : []);
        if ($isTextNode(node)) for (const n of nodes) if ($isTextNode(n)) n.setFormat(n.getFormat() | node.getFormat());
        if ($isScriptureRefNode(node)) {
          for (const n of nodes) node.insertBefore(n);
          node.remove();
        } else {
          const range = $createRangeSelection();
          range.anchor.set(spot.start.key, spot.start.offset, "text");
          range.focus.set(spot.end.key, spot.end.offset, "text");
          $setSelection(range);
          if (nodes.length) range.insertNodes(nodes);
          else range.removeText();
        }
        done = true;
      });
      return done ? now() : null;
    },
  };
}
