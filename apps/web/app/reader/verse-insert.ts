import {
  $createParagraphNode,
  $createRangeSelection,
  $createTextNode,
  $getNodeByKey,
  $getRoot,
  $insertNodes,
  $isElementNode,
  $isLineBreakNode,
  $isParagraphNode,
  $isRangeSelection,
  $isTextNode,
  $setSelection,
  type BaseSelection,
  type ElementNode,
  type LexicalNode,
  type TextNode,
} from "lexical";
import type { NotePlace } from "./note-place";
import type { Chip } from "./verse-chip";
import { $insertScriptureRef, $isScriptureRefNode } from "./scripture-ref-node";

/**
 * A verse into a note's text where the writer stopped (note-place.ts), as a chip
 * with room to write after it. Pure Lexical: the open editor does it, and one
 * without a screen for a note that isn't open (add-verse.ts).
 */

const $isBlank = (node: LexicalNode | null | undefined) => $isParagraphNode(node) && node.isEmpty();
const $blocks = () => $getRoot().getChildren().filter((b) => !$isBlank(b));

type Leaf = { node: LexicalNode; start: number; end: number };

/** A block's words in one string, and which piece each stands in. */
function $leavesOf(block: LexicalNode): { text: string; leaves: Leaf[] } {
  let text = "";
  const leaves: Leaf[] = [];
  const walk = (node: LexicalNode) => {
    if ($isTextNode(node) || $isScriptureRefNode(node)) {
      const start = text.length;
      text += node.getTextContent();
      leaves.push({ node, start, end: text.length });
    } else if ($isElementNode(node)) {
      node.getChildren().forEach(walk);
      if (!node.isInline() && node !== block) text += "\n";
    } else if ($isLineBreakNode(node)) text += "\n";
  };
  walk(block);
  return { text, leaves };
}

const AFTER = 60;

/** Where a selection ends, to be kept; null: nowhere that can be found again. */
export function $placeOf(selection: BaseSelection | null): NotePlace | null {
  if (!$isRangeSelection(selection)) return null;
  const point = selection.isBackward() ? selection.anchor : selection.focus;
  const node = $getNodeByKey(point.key);
  const top = node?.isAttached() ? node.getTopLevelElement() : null;
  if (!node || !top) return null;
  let block = 0;
  for (const b of $getRoot().getChildren()) {
    if (b.is(top)) break;
    if (!$isBlank(b)) block++;
  }
  if ($isBlank(top)) return { block, line: true, at: 0, after: "" };
  const { text, leaves } = $leavesOf(top);
  let at = 0;
  if (point.type === "text") at = (leaves.find((l) => l.node.is(node))?.start ?? 0) + point.offset;
  else {
    // Beside a chip, or on an empty line in a list: after what stands before it
    const before = $isElementNode(node) ? node.getChildAtIndex(point.offset - 1) : null;
    const last = before && leaves.findLast((l) => l.node.is(before) || before.isParentOf(l.node));
    const next = leaves.findIndex((l) => node.isBefore(l.node) || node.isParentOf(l.node));
    at = last ? last.end : (leaves[(next === -1 ? leaves.length : next) - 1]?.end ?? 0);
  }
  return { block, at, after: text.slice(Math.max(0, at - AFTER), at) };
}

/** Puts the caret at a kept place, if the words are still there; else at the end
 * of the note, on a line of its own. Inside a word: after it. */
export function $caretTo(place: NotePlace | null): void {
  const blocks = $blocks();
  if (place?.line) {
    const before = place.block ? blocks[place.block - 1] : null;
    if (before || !place.block) return $newLine(before);
  } else if (place) {
    const holds = (b: LexicalNode | undefined, at: number) => !!b && $leavesOf(b).text.slice(0, at).endsWith(place.after);
    let block = holds(blocks[place.block], place.at) ? blocks[place.block] : undefined;
    let at = place.at;
    if (!block && place.after) {
      // The note was written in elsewhere: the one place with those words
      const found = blocks.flatMap((b) => {
        const { text } = $leavesOf(b);
        const i = text.indexOf(place.after);
        return i < 0 ? [] : [{ b, at: i + place.after.length, once: text.indexOf(place.after, i + 1) < 0 }];
      });
      if (found.length === 1 && found[0]!.once) ({ b: block, at } = found[0]!);
    }
    if (block && $isElementNode(block) && $caretAt(block, at)) return;
  }
  $newLine(blocks.at(-1) ?? null);
}

/** An empty line after `block` (null: the note's first), the caret in it. */
function $newLine(block: LexicalNode | null | undefined): void {
  const next = block ? block.getNextSibling() : $getRoot().getFirstChild();
  if ($isBlank(next)) return void (next as ElementNode).select(0, 0);
  const line = $createParagraphNode();
  if (block) block.insertAfter(line);
  else if (next) next.insertBefore(line);
  else $getRoot().append(line);
  line.select(0, 0);
}

const LETTER = /[\p{L}\p{N}]/u;

function $caretAt(block: ElementNode, at: number): boolean {
  const { text, leaves } = $leavesOf(block);
  if (!leaves.length) return false;
  let to = Math.min(at, text.length);
  while (to > 0 && to < text.length && LETTER.test(text[to - 1]!) && LETTER.test(text[to]!)) to++;
  const leaf = leaves.find((l) => to <= l.end) ?? leaves.at(-1)!;
  const { node } = leaf;
  if ($isTextNode(node)) {
    const range = $createRangeSelection();
    const offset = Math.max(0, Math.min(to, leaf.end) - leaf.start);
    range.anchor.set(node.getKey(), offset, "text");
    range.focus.set(node.getKey(), offset, "text");
    $setSelection(range);
  } else if (to <= leaf.start) node.selectPrevious();
  else node.selectNext(0, 0);
  return true;
}

/** The chip right before the caret, spaces aside. */
function $chipBefore(selection: BaseSelection | null): string | null {
  if (!$isRangeSelection(selection)) return null;
  const { anchor } = selection;
  let node: LexicalNode | null = anchor.getNode();
  if (anchor.type === "text") {
    if (node.getTextContent().slice(0, anchor.offset).trim()) return null;
    node = node.getPreviousSibling();
  } else node = $isElementNode(node) ? node.getChildAtIndex(anchor.offset - 1) : null;
  return $isScriptureRefNode(node) ? node.getHref() : null;
}

/** The chip at the caret, an annotation's words after it: null where that very
 * verse was the last thing put there. The caret stands after them. */
export function $insertVerse(selection: BaseSelection | null, chip: Pick<Chip, "href" | "text" | "words" | "apart">): LexicalNode | null {
  if (!chip.words && $chipBefore(selection) === chip.href) return null;
  if ($isRangeSelection(selection) && !selection.isCollapsed()) {
    // Marked words stay: it goes in after them
    const end = selection.isBackward() ? selection.anchor : selection.focus;
    selection.anchor.set(end.key, end.offset, end.type);
    selection.focus.set(end.key, end.offset, end.type);
  }
  const node = chip.href ? $insertScriptureRef(chip.href, chip.text) : $insertName(chip.text);
  if (chip.words) $insertWords(node, chip.words, !!chip.apart);
  return node;
}

/** A place with no verse to link: its name. */
function $insertName(name: string): LexicalNode {
  const node = $createTextNode(name);
  $insertNodes([node]);
  const prev = node.getPreviousSibling();
  if (prev && /\S$/.test(prev.getTextContent())) node.insertBefore($createTextNode(" "));
  return node;
}

/** The words after `chip`: in its line, or on lines of their own, where what
 * came after it follows them. The caret at their end. */
function $insertWords(chip: LexicalNode, words: string[], apart: boolean): void {
  const line = chip.getParentOrThrow();
  let last: TextNode;
  if (!apart) {
    const next = chip.getNextSibling();
    last = $createTextNode(` ${words.join(" ")}`);
    chip.insertAfter(last);
    if (next && !/^[\s.,;:!?)]/.test(next.getTextContent())) last.insertAfter($createTextNode(" "));
    return void last.select();
  }
  const point = line.getType() === "listitem";
  const $lineAfter = (at: ElementNode, ...nodes: LexicalNode[]) => {
    const next = (point && at.insertNewAfter(null as never, false)) || at.insertAfter($createParagraphNode());
    return (next as ElementNode).append(...nodes);
  };
  // Only a paragraph or a list's point is parted; a heading stays whole
  const rest = $isParagraphNode(line) || point ? chip.getNextSiblings() : [];
  const first = rest[0];
  if ($isTextNode(first)) {
    const text = first.getTextContent().trimStart();
    if (text) first.setTextContent(text);
    else {
      first.remove();
      rest.shift();
    }
  }
  let at = line;
  for (const text of words) at = $lineAfter(at, (last = $createTextNode(text)));
  if (rest.length) $lineAfter(at, ...rest);
  last!.select();
}
