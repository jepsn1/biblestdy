import {
  addActivePlugin$,
  addComposerChild$,
  addExportVisitor$,
  addImportVisitor$,
  addLexicalNode$,
  realmPlugin,
  type NodeRef,
} from "@mdxeditor/editor";
import { formatMarkTitle, isShownTitle, isWrittenTitle, parseMarkTitle, parseScriptureHref, shownTitle, WRITTEN_TITLE, type MarkLink, type ScriptureRef } from "@biblestdy/shared";
import {
  $createNodeSelection,
  $createRangeSelection,
  $createTextNode,
  $getNodeByKey,
  $getRoot,
  $getSelection,
  $insertNodes,
  $isElementNode,
  $isNodeSelection,
  $isRangeSelection,
  $isTextNode,
  $setSelection,
  DecoratorNode,
  IS_BOLD,
  IS_ITALIC,
  type BaseSelection,
  type DOMExportOutput,
  type LexicalEditor,
  type LexicalNode,
  type NodeKey,
  type PointType,
  type RangeSelection,
  type SerializedLexicalNode,
  type Spread,
} from "lexical";
import type { ReactNode } from "react";
import { ScriptureChip } from "./scripture-chip";
import { ScriptureRefKeys } from "./ref-keys";
import { LinkPill } from "./link-pill";
import { RefBridge } from "./ref-bridge";
import { RefRemovalNotice } from "./ref-removal";
import { RefTypeahead } from "./ref-typeahead";
import { PaperTextBridge } from "./paper-bridge";

/**
 * An inline scripture reference in a note body (#160): `[Joh 3,16](bible:JHN.3.16)`
 * in the markdown, a chip in the editor. Not a Lexical LinkNode — that one's
 * sanitizeUrl turns `bible:` into about:blank. The href is the truth; the
 * link text is kept byte for byte (it is only a fallback label: the chip
 * names the reference in the UI language).
 *
 * Tagged with a mark (#216): the link's title names it,
 * `[Joh 3,16](bible:JHN.3.16 "mark:hl:<uuid>")` — never the href, so
 * anything that doesn't know titles (an older tab, a saved body) still
 * reads the verse; it only drops the tag.
 *
 * The writer's own words: the title "written", `[v. 5](bible:LEV.14.5 "written")`
 * — copied from paper, or words in the note linked to a verse. They stay as they
 * are, bold and italic too, not a label of ours.
 *
 * With its text in the note (`shown`): "shown" ends the title.
 */

/** v1 had no mark; v2 adds it (null = a plain reference); v3 adds `written`;
 * then `shown` and `format` (absent = not, none). */
export type SerializedScriptureRefNode = Spread<
  { href: string; text: string; mark?: MarkLink | null; written?: boolean; shown?: boolean; format?: number },
  SerializedLexicalNode
>;

/** In the order the editor nests them. */
const FORMATS = [
  [IS_ITALIC, "emphasis"],
  [IS_BOLD, "strong"],
] as const;
const KEPT = IS_BOLD | IS_ITALIC;

export class ScriptureRefNode extends DecoratorNode<ReactNode> {
  __href: string;
  __text: string;
  __mark: MarkLink | null;
  __written: boolean;
  __shown: boolean;
  /** Bold and italic, as a text's (Lexical's bits). */
  __format: number;

  static getType(): string {
    return "scripture-ref";
  }

  static clone(node: ScriptureRefNode): ScriptureRefNode {
    return new ScriptureRefNode(node.__href, node.__text, node.__mark, node.__written, node.__shown, node.__format, node.__key);
  }

  static importJSON(json: SerializedScriptureRefNode): ScriptureRefNode {
    // A v1 node (no mark), or a mark that isn't one: a plain reference
    const mark = json.mark ? parseMarkTitle(formatMarkTitle(json.mark)) : null;
    return $createScriptureRefNode(json.href, json.text, mark, json.written === true, json.shown === true, json.format);
  }

  constructor(href = "", text = "", mark: MarkLink | null = null, written = false, shown = false, format = 0, key?: NodeKey) {
    super(key);
    this.__href = href;
    this.__text = text;
    this.__mark = mark;
    this.__written = written;
    this.__shown = shown;
    this.__format = format & KEPT;
  }

  exportJSON(): SerializedScriptureRefNode {
    return {
      ...super.exportJSON(),
      type: ScriptureRefNode.getType(),
      version: 3,
      href: this.__href,
      text: this.__text,
      mark: this.__mark,
      written: this.__written,
      shown: this.__shown,
      format: this.__format,
    };
  }

  createDOM(): HTMLElement {
    const el = document.createElement("span");
    el.dataset.scriptureRef = "";
    return el;
  }

  updateDOM(): false {
    return false;
  }

  /** Pasted HTML never becomes a chip (Lexical's own clipboard keeps it,
   * through exportJSON). */
  static importDOM(): null {
    return null;
  }

  /** Outside the app (copy into a mail) it's the label as plain text. */
  exportDOM(): DOMExportOutput {
    const el = document.createElement("span");
    el.textContent = this.__text;
    return { element: el };
  }

  isInline(): true {
    return true;
  }

  getTextContent(): string {
    return this.getLatest().__text;
  }

  getHref(): string {
    return this.getLatest().__href;
  }

  getRef(): ScriptureRef | null {
    return parseScriptureHref(this.getHref());
  }

  /** The mark it was tagged with (#216); null = a plain reference. */
  getMark(): MarkLink | null {
    return this.getLatest().__mark;
  }

  /** Its text is the writer's own (from paper, or words linked to it). */
  isWritten(): boolean {
    return this.getLatest().__written;
  }

  /** The verse's text stands under it. */
  isShown(): boolean {
    return this.getLatest().__shown;
  }
  setShown(shown: boolean): void {
    this.getWritable().__shown = shown;
  }

  getFormat(): number {
    return this.getLatest().__format;
  }

  decorate(editor: LexicalEditor): ReactNode {
    return (
      <ScriptureChip
        editor={editor}
        nodeKey={this.__key}
        href={this.__href}
        text={this.__text}
        mark={this.__mark}
        written={this.__written}
        shown={this.__shown}
        format={this.__format}
      />
    );
  }
}

export function $createScriptureRefNode(href: string, text: string, mark: MarkLink | null = null, written = false, shown = false, format = 0): ScriptureRefNode {
  return new ScriptureRefNode(href, text, mark, written, shown, format);
}

export function $isScriptureRefNode(node: LexicalNode | null | undefined): node is ScriptureRefNode {
  return node instanceof ScriptureRefNode;
}

/** MDXEditor's visitor types (mdast's own types aren't a dependency here). */
type ImportVisitor = typeof addImportVisitor$ extends NodeRef<infer T> ? Exclude<T, unknown[]> : never;
type ExportVisitor = typeof addExportVisitor$ extends NodeRef<infer T> ? Exclude<T, unknown[]> : never;
type MdNode = { type: string; value?: unknown; url?: string; title?: string | null; children?: MdNode[] };

/** The plain text of an mdast subtree (a link's label). */
function textOf(node: MdNode): string {
  if (typeof node.value === "string") return node.value;
  return (node.children ?? []).map(textOf).join("");
}

/** `[…](bible:…)` → chip, ahead of the link visitor. A malformed `bible:`
 * link stays an ordinary link (as before). */
export const MdastScriptureRefVisitor: ImportVisitor = {
  testNode: (node) => node.type === "link" && parseScriptureHref((node as MdNode).url ?? "") !== null,
  visitNode({ mdastNode, lexicalParent, actions }) {
    const link = mdastNode as MdNode;
    if ($isElementNode(lexicalParent))
      lexicalParent.append(
        $createScriptureRefNode(link.url ?? "", textOf(link), parseMarkTitle(link.title), isWrittenTitle(link.title), isShownTitle(link.title), actions.getParentFormatting()),
      );
  },
  priority: 100,
};

/** Chip → `[text](href)`, as it came in; a tagged one `[text](href "mark:…")`,
 * the writer's own words `[text](href "written")`; bold and italic around it. */
export const LexicalScriptureRefVisitor: ExportVisitor = {
  testLexicalNode: $isScriptureRefNode,
  visitLexicalNode({ lexicalNode, mdastParent, actions }) {
    const chip = lexicalNode as ScriptureRefNode;
    const mark = chip.getMark();
    const title = mark ? formatMarkTitle(mark) : chip.isWritten() ? WRITTEN_TITLE : null;
    let parent = mdastParent;
    for (const [bit, type] of FORMATS) if (chip.getFormat() & bit) parent = actions.appendToParent(parent, { type, children: [] } as never) as typeof parent;
    actions.appendToParent(parent, {
      type: "link",
      url: chip.getHref(),
      title: chip.isShown() ? shownTitle(title) : title,
      children: [{ type: "text", value: chip.getTextContent() }],
    } as never);
  },
};

/** The registered MDXEditor plugin: node, markdown visitors, the `@`
 * typeahead, Backspace/Enter on chips, the "removed · Undo" notice, the
 * references overview's "Show/Insert in text" (#161). */
export const scriptureRefPlugin = realmPlugin({
  init(realm) {
    realm.pubIn({
      [addActivePlugin$]: "scriptureRef",
      [addLexicalNode$]: ScriptureRefNode,
      [addImportVisitor$]: MdastScriptureRefVisitor,
      [addExportVisitor$]: LexicalScriptureRefVisitor,
      [addComposerChild$]: [ScriptureRefKeys, LinkPill, RefTypeahead, RefRemovalNotice, RefBridge, PaperTextBridge],
    });
  },
});

/** Starts with a letter or digit: a chip put right before it gets a space. */
const WORDISH = /^[\p{L}\p{N}]/u;

/**
 * Inserts a chip at the current selection (replacing selected text), or at
 * the end of the note with none; the caret lands after it. `mark`: picked
 * from one of the page's marks (#216). Next to a word on either side, a
 * space separates them. Call inside editor.update.
 */
export function $insertScriptureRef(href: string, text: string, mark: MarkLink | null = null): ScriptureRefNode {
  const chip = $createScriptureRefNode(href, text, mark);
  let sel = $getSelection();
  if (!$isRangeSelection(sel)) {
    $getRoot().selectEnd();
    sel = $getSelection();
  }
  $insertNodes([chip]);
  // Right after a word or a full stop ("believing.|"): a space before it
  // too, so it reads as its own word (#277, Elias F2)
  const prev = chip.getPreviousSibling();
  // Nor stuck to another chip
  if ($isScriptureRefNode(prev) || ($isTextNode(prev) && /\S$/u.test(prev.getTextContent()))) chip.insertBefore($createTextNode(" "));
  // Not at a line's end: a trailing space would be saved as "&#x20;"
  const next = chip.getNextSibling();
  if ($isTextNode(next) && WORDISH.test(next.getTextContent())) {
    const space = $createTextNode(" ");
    chip.insertAfter(space);
    space.select(1, 1);
  } else {
    chip.selectNext(0, 0);
  }
  return chip;
}

/** The line, list point or cell a place is in. */
function $lineOf({ key }: PointType): LexicalNode | null {
  let node = $getNodeByKey(key);
  while (node && (!$isElementNode(node) || node.isInline())) node = node.getParent();
  return node;
}

/** Selected words that can be linked to a verse: within one line. A line
 * selected whole (three clicks) ends at the start of the next: that is the
 * line. null: nothing to link. */
export function $wordsToLink(selection: BaseSelection | null): { words: string; sel: RangeSelection } | null {
  if (!$isRangeSelection(selection) || selection.isCollapsed()) return null;
  const sel = selection.clone();
  const [from, to] = sel.isBackward() ? [sel.focus, sel.anchor] : [sel.anchor, sel.focus];
  const line = $lineOf(from);
  if (!$isElementNode(line)) return null;
  if (to.offset === 0 && !line.is($lineOf(to))) {
    const last = line.getLastDescendant();
    if ($isTextNode(last)) to.set(last.getKey(), last.getTextContentSize(), "text");
    else to.set(line.getKey(), line.getChildrenSize(), "element");
  }
  const words = sel.getTextContent();
  return line.is($lineOf(to)) && words.trim() && !words.includes("\n") ? { words: words.trim(), sel } : null;
}

/** Links the selected words to a verse or a chapter: they stay as they are.
 * Call inside editor.update. */
export function $linkWords(href: string): void {
  const found = $wordsToLink($getSelection());
  if (!found) return;
  const { sel, words } = found;
  const all = sel.getTextContent();
  // Not of a text it only touches the edge of
  const [from, to] = sel.isBackward() ? [sel.focus, sel.anchor] : [sel.anchor, sel.focus];
  const touched = (n: LexicalNode) => (from.key === n.getKey() && from.offset === n.getTextContentSize()) || (to.key === n.getKey() && to.offset === 0);
  const format = sel.getNodes().filter($isTextNode).reduce((f, n) => (touched(n) ? f : f & n.getFormat()), KEPT);
  const chip = $createScriptureRefNode(href, words, null, true, false, format);
  const space = (s: string) => (s ? [$createTextNode(s).setFormat(format)] : []);
  $setSelection(sel);
  sel.insertNodes([...space(/^\s*/.exec(all)![0]), chip, ...space(/\s*$/.exec(all)![0])]);
  chip.selectNext(0, 0);
}

/** The words, no longer a link. */
export function $unlinkWords(chip: ScriptureRefNode): void {
  const text = $createTextNode(chip.getTextContent()).setFormat(chip.getFormat());
  chip.replace(text);
}

/** The editor's selection, kept while focus is elsewhere (a toolbar tap —
 * iOS drops the editor's focus; the verse dialog). */
export function saveSelection(editor: LexicalEditor): BaseSelection | null {
  return editor.getEditorState().read(() => $getSelection()?.clone() ?? null);
}

/** Puts a saved selection back if what it points at is still there (a
 * selected chip: the caret after it); else the caret goes to the end of the
 * note. Call inside editor.update. */
export function $restoreSelection(saved: BaseSelection | null): void {
  if ($isRangeSelection(saved)) {
    const ok = [saved.anchor, saved.focus].every((p) => {
      const node = $getNodeByKey(p.key);
      if (!node || !node.isAttached()) return false;
      const size = $isTextNode(node) ? node.getTextContentSize() : $isElementNode(node) ? node.getChildrenSize() : 0;
      return p.offset <= size;
    });
    if (ok) {
      const sel = $createRangeSelection();
      sel.anchor.set(saved.anchor.key, saved.anchor.offset, saved.anchor.type);
      sel.focus.set(saved.focus.key, saved.focus.offset, saved.focus.type);
      $setSelection(sel);
      return;
    }
  } else if ($isNodeSelection(saved)) {
    // A selected chip: the caret right after it (typing goes on from there)
    const last = saved.getNodes().filter((n) => n.isAttached()).at(-1);
    if (last) {
      last.selectNext(0, 0);
      return;
    }
  }
  $getRoot().selectEnd();
}

/** Selects one chip (Backspace's first press, a click's target). */
export function $selectChip(node: LexicalNode): void {
  const sel = $createNodeSelection();
  sel.add(node.getKey());
  $setSelection(sel);
}
