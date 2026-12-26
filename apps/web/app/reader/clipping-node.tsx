import { addExportVisitor$, addImportVisitor$, addLexicalNode$, createRootEditorSubscription$, realmPlugin, type NodeRef } from "@mdxeditor/editor";
import {
  $createParagraphNode,
  $createTextNode,
  $getRoot,
  $isElementNode,
  $isParagraphNode,
  $isRangeSelection,
  $isRootNode,
  $isRootOrShadowRoot,
  COMMAND_PRIORITY_HIGH,
  DecoratorNode,
  SELECTION_INSERT_CLIPBOARD_NODES_COMMAND,
  type DOMExportOutput,
  type LexicalEditor,
  type LexicalNode,
  type NodeKey,
  type RangeSelection,
  type SerializedLexicalNode,
  type Spread,
} from "lexical";
import type { ReactNode } from "react";
import { clippingOfMd, clippingText, clippingToMd, type Clipping } from "./clipping";
import { ClippingView } from "./clipping-view";

export type SerializedClippingNode = Spread<{ clipping: Clipping }, SerializedLexicalNode>;

/** An annotation or a highlight torn out of the Bible page (clipping.ts): one block in a note. */
export class ClippingNode extends DecoratorNode<ReactNode> {
  __clipping: Clipping;

  static getType(): string {
    return "clipping";
  }
  static clone(node: ClippingNode): ClippingNode {
    return new ClippingNode(node.__clipping, node.__key);
  }
  static importJSON({ clipping }: SerializedClippingNode): LexicalNode {
    // Through the markdown's own checks: a paste is only what a note could hold
    const read = clippingOfMd(clippingToMd(clipping));
    return read ? $createClippingNode(read) : $createParagraphNode().append($createTextNode(clippingText(clipping)));
  }

  constructor(clipping: Clipping, key?: NodeKey) {
    super(key);
    this.__clipping = clipping;
  }

  exportJSON(): SerializedClippingNode {
    return { ...super.exportJSON(), type: ClippingNode.getType(), version: 1, clipping: this.__clipping };
  }
  createDOM(): HTMLElement {
    const el = document.createElement("div");
    el.dataset.clippingBlock = "";
    return el;
  }
  updateDOM(): false {
    return false;
  }
  static importDOM(): null {
    return null;
  }
  /** Outside the app: where it stands and what was written, never the verse. */
  exportDOM(): DOMExportOutput {
    const element = document.createElement("blockquote");
    for (const line of this.getTextContent().split("\n")) element.append(Object.assign(document.createElement("p"), { textContent: line }));
    return { element };
  }
  isInline(): false {
    return false;
  }
  getTextContent(): string {
    return clippingText(this.getClipping());
  }
  getClipping(): Clipping {
    return this.getLatest().__clipping;
  }
  /** As a chip has it: the reference it stands for ("": none). */
  getHref(): string {
    return this.getClipping().href;
  }
  decorate(editor: LexicalEditor): ReactNode {
    return <ClippingView editor={editor} nodeKey={this.__key} clipping={this.__clipping} />;
  }
}

export const $createClippingNode = (clipping: Clipping) => new ClippingNode(clipping);
export const $isClippingNode = (node: LexicalNode | null | undefined): node is ClippingNode => node instanceof ClippingNode;

/** A line to write on right after it: the empty one that is there, or a new one. */
export function $lineAfter(node: LexicalNode): void {
  const next = node.getNextSibling();
  if ($isParagraphNode(next) && next.isEmpty()) next.select();
  else {
    const line = $createParagraphNode();
    node.insertAfter(line);
    line.select();
  }
}

/** Under the line, list or quote the caret is in, never inside it; the caret on
 * a line after them. */
export function $putClippings({ anchor }: RangeSelection, strips: ClippingNode[]): void {
  const at = anchor.getNode();
  const line = $isRootNode(at) ? at.getChildAtIndex(anchor.offset - 1) : at.getTopLevelElement();
  if (line) for (const strip of [...strips].reverse()) line.insertAfter(strip);
  else $getRoot().splice(0, 0, strips);
  if ($isParagraphNode(line) && line.isEmpty()) line.remove();
  $lineAfter(strips.at(-1)!);
}

/** Out of the text, the caret where they stood (`caret`: false leaves it). */
export function $removeClippings(all: ClippingNode[], caret = true): void {
  const [first] = all;
  const before = first.getPreviousSibling();
  const after = all.at(-1)!.getNextSibling();
  for (const c of all) c.remove();
  if (!$getRoot().getFirstChild()) $getRoot().append($createParagraphNode());
  if (!caret) return;
  if ($isElementNode(after)) after.selectStart();
  else if ($isElementNode(before)) before.selectEnd();
  else if (before) $lineAfter(before);
  else $getRoot().selectStart();
}

type ImportVisitor = typeof addImportVisitor$ extends NodeRef<infer T> ? Exclude<T, unknown[]> : never;
type ExportVisitor = typeof addExportVisitor$ extends NodeRef<infer T> ? Exclude<T, unknown[]> : never;

const MdastClippingVisitor: ImportVisitor = {
  testNode: (node) => clippingOfMd(node as never) !== null,
  visitNode({ mdastNode, lexicalParent }) {
    if ($isElementNode(lexicalParent)) lexicalParent.append($createClippingNode(clippingOfMd(mdastNode as never)!));
  },
  // Before quotePlugin's: it is a quote that says more
  priority: 100,
};

const LexicalClippingVisitor: ExportVisitor = {
  testLexicalNode: $isClippingNode,
  visitLexicalNode({ lexicalNode, mdastParent, actions }) {
    actions.appendToParent(mdastParent, clippingToMd((lexicalNode as ClippingNode).getClipping()) as never);
  },
};

export const clippingPlugin = realmPlugin({
  init(realm) {
    realm.pubIn({
      [addLexicalNode$]: ClippingNode,
      [addImportVisitor$]: MdastClippingVisitor,
      [addExportVisitor$]: LexicalClippingVisitor,
      // Pasted into a list or a quote: on its own, after it
      [createRootEditorSubscription$]: [
        (editor: LexicalEditor) =>
          editor.registerCommand(
            SELECTION_INSERT_CLIPBOARD_NODES_COMMAND,
            ({ nodes, selection }) => {
              if (!$isRangeSelection(selection) || !nodes.length || !nodes.every($isClippingNode)) return false;
              if (!selection.isCollapsed()) selection.removeText();
              $putClippings(selection, nodes);
              return true;
            },
            COMMAND_PRIORITY_HIGH,
          ),
        // …among other things pasted
        (editor: LexicalEditor) =>
          editor.registerNodeTransform(ClippingNode, (node) => {
            const parent = node.getParent();
            if (parent && !$isRootOrShadowRoot(parent)) node.getTopLevelElementOrThrow().insertAfter(node);
          }),
      ],
    });
  },
});
