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
  $createParagraphNode,
  $createRangeSelection,
  $createTextNode,
  $getNodeByKey,
  $getRoot,
  $getSelection,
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
import type { MarkedPlace } from "../paper/contracts";
import { PAGE_TAKEN_BACK } from "./lexical-util";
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

/** A number for some words: enough to know them again, not to read them. */
function hashOf(words: string): string {
  let h = 5381;
  for (let i = 0; i < words.length; i++) h = (Math.imul(h, 33) ^ words.charCodeAt(i)) >>> 0;
  return h.toString(36);
}
const $hash = (node: LexicalNode) => hashOf(oneLine(node.getTextContent()) || node.getType());

/** Blocks that are there after a reload, too: markdown has no empty lines. */
const $written = () => $getRoot().getChildren().filter((n) => !$isBlank(n));

/** Where a block stands, to find it again without its key. An empty line is
 * known by the block it follows. */
function $placeOf(node: LexicalNode): MarkedPlace | null {
  let at: LexicalNode | null = node;
  while ($isBlank(at)) at = at!.getPreviousSibling();
  return at && { hash: $hash(at), index: $written().findIndex((n) => n.is(at)) };
}

function $blockAt(place: MarkedPlace | null): LexicalNode | null {
  if (!place) return null;
  let best: { node: LexicalNode; off: number } | null = null;
  for (const [i, node] of $written().entries()) {
    const off = Math.abs(i - place.index);
    if ((!best || off < best.off) && $hash(node) === place.hash) best = { node, off };
  }
  return best?.node ?? null;
}

/** All a block is, to see whether it was changed. */
const $print = (node: LexicalNode): string =>
  JSON.stringify(node.exportJSON()) + ($isElementNode(node) ? `[${node.getChildren().map($print).join()}]` : "");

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
  /** The caret's block (or the one at `at`) is where a page will go: kept in
   * mind however the text changes until then. `told`: it is found elsewhere,
   * or says something else, now. */
  mark(told: (place: MarkedPlace | null) => void, at?: MarkedPlace | null): MarkedPlace | null;
  /** The same as `insert`, under someone who is writing: after the marked
   * block (else `at`'s, else at the end), and the caret stays as it is. */
  insertAt(markdown: string, at: MarkedPlace | null): { markdown: string; firstKey: NodeKey } | null;
  /** Takes the last insertion back; null once the text was edited since: any
   * of it, or after `insertAt` only the page's own. */
  undoInsert(): string | null;
  /** What became of the page `insertAt` put in. */
  inserted(): "whole" | "edited" | "gone";
  find(check: PaperCheck): TextSpot | null;
  /** The resulting markdown; null = the words weren't found. */
  replace(check: PaperCheck, markdown: string): string | null;
}

export function paperText(realm: Realm, editor: LexicalEditor): PaperText {
  let caret: BaseSelection | null = null;
  let inserted: { before: EditorState; from: string; to: string; blocks: { key: NodeKey; print: string }[]; quiet: boolean } | null = null;
  let marked: { key: NodeKey | null; place: MarkedPlace | null; stop: () => void } | null = null;
  const now = () => realm.getValue(markdown$);
  /** One undo step, at once; the DOM selection (so the keyboard) is left. */
  const step = (fn: () => void, ...tags: string[]) => editor.update(fn, { discrete: true, tag: [HISTORY_PUSH_TAG, SKIP_DOM_SELECTION_TAG, ...tags] });

  const $marked = (): LexicalNode | null => {
    const node = marked?.key ? $getNodeByKey(marked.key) : null;
    return node?.isAttached() ? node.getTopLevelElement() : $blockAt(marked?.place ?? null);
  };

  function put(markdown: string, quiet: boolean, $target: () => LexicalNode | null) {
    const before = editor.getEditorState();
    const from = now();
    const keys: NodeKey[] = [];
    step(() => {
      const blocks = $blocksOf(realm, markdown);
      if (!blocks?.length) return;
      const at = $target() ?? $getRoot().getLastChild();
      if (!at) $getRoot().append(...blocks);
      else if (quiet && $isBlank(at)) {
        for (const node of blocks) at.insertBefore(node);
        // The line being written on stays
        if (!$blockOf($getSelection())?.is(at)) at.remove();
      } else {
        blocks.reduce((prev, node) => (prev.insertAfter(node), node), at);
        if ($isBlank(at)) {
          $setSelection(null); // it may stand in the line that goes
          at.remove();
        }
      }
      keys.push(...blocks.map((n) => n.getKey()));
    });
    const to = now();
    if (!keys.length || to === from) return null;
    const blocks = editor.getEditorState().read(() => keys.map((key) => ({ key, print: $printAt(key) ?? "" })));
    inserted = { before, from, to, blocks, quiet };
    return { markdown: to, firstKey: keys[0]! };
  }
  const $printAt = (key: NodeKey) => {
    const node = $getNodeByKey(key);
    return node?.isAttached() ? $print(node) : null;
  };
  const whatBecame = (): "whole" | "edited" | "gone" => {
    const blocks = inserted?.blocks ?? [];
    const prints = editor.getEditorState().read(() => blocks.map((b) => $printAt(b.key)));
    if (prints.every((p) => p === null)) return "gone";
    return prints.every((p, i) => p === blocks[i]!.print) ? "whole" : "edited";
  };

  return {
    remember: (selection) => void (caret = selection),

    insert: (markdown) => put(markdown, false, () => $blockOf(caret)),

    mark(told, at) {
      marked?.stop();
      const first = editor.getEditorState().read(() => {
        const node = at === undefined ? $blockOf(caret) : $blockAt(at);
        return { key: node?.getKey() ?? null, place: node ? $placeOf(node) : (at ?? null) };
      });
      const mine = {
        ...first,
        stop: editor.registerUpdateListener(({ editorState, dirtyElements, dirtyLeaves }) => {
          if (!dirtyElements.size && !dirtyLeaves.size) return;
          const next = editorState.read(() => {
            const node = $marked();
            // Deleted: its last place stays in mind, for an undo
            return node && { key: node.getKey(), place: $placeOf(node) };
          });
          if (!next) return;
          mine.key = next.key;
          if (next.place?.hash === mine.place?.hash && next.place?.index === mine.place?.index) return;
          mine.place = next.place;
          told(next.place);
        }),
      };
      marked = mine;
      return mine.place;
    },

    insertAt: (markdown, at) => put(markdown, true, () => $marked() ?? $blockAt(at)),

    inserted: whatBecame,

    undoInsert() {
      const last = inserted;
      if (!last) return null;
      if (last.quiet && whatBecame() === "whole") {
        inserted = null;
        step(() => {
          for (const { key } of last.blocks) $getNodeByKey(key)?.remove();
          if ($getRoot().isEmpty()) $getRoot().append($createParagraphNode());
        }, PAGE_TAKEN_BACK);
        return now();
      }
      if (now() !== last.to) return null;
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
