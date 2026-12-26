import { formatScriptureHref, parseScriptureHref } from "@biblestdy/shared";
import { markdown$, rootEditor$, useCellValue, useRealm } from "@mdxeditor/editor";
import {
  $getNodeByKey,
  $getRoot,
  $getSelection,
  $isElementNode,
  $isRangeSelection,
  HISTORY_PUSH_TAG,
  SKIP_DOM_SELECTION_TAG,
  UNDO_COMMAND,
  type BaseSelection,
  type LexicalNode,
  type NodeKey,
} from "lexical";
import { useContext, useEffect } from "react";
import { scrollWithin } from "~/lib/scroll-within";
import { ADD_REF, INSERT_REF, REMOVE_REF, SHOW_REF, TAKE_CARET, type AddRefDetail, type RefEventDetail, type TakeCaretDetail } from "./dialog-events";
import { focusEditor, mergeRegister } from "./lexical-util";
import { keepPlace, readPlace, type NotePlace } from "./note-place";
import { $isClippingNode, $removeClippings } from "./clipping-node";
import { ScriptureRefContext } from "./ref-context";
import { $removeChipTidy } from "./ref-tidy-lexical";
import { $insertScriptureRef, $isScriptureRefNode, $restoreSelection, $selectChip } from "./scripture-ref-node";
import { endsSpotlight } from "./spotlight";
import { letGo, noteScroller } from "./note-scroll";
import { $blockAt, $caretTo, $insertVerse, $placeOf } from "./verse-insert";

const canonical = (href: string) => {
  const ref = parseScriptureHref(href);
  return (ref && formatScriptureHref(ref)) ?? href;
};

/** The first chip citing `href`, in text order. */
function $firstChip(href: string): NodeKey | null {
  const walk = (node: LexicalNode): NodeKey | null => {
    if ($isScriptureRefNode(node) || $isClippingNode(node)) return canonical(node.getHref()) === href ? node.getKey() : null;
    if (!$isElementNode(node)) return null;
    for (const c of node.getChildren()) {
      const hit = walk(c);
      if (hit) return hit;
    }
    return null;
  };
  return walk($getRoot());
}

/** Every chip citing `href`. */
function $chips(href: string): LexicalNode[] {
  const out: LexicalNode[] = [];
  const walk = (node: LexicalNode) => {
    if ($isScriptureRefNode(node) || $isClippingNode(node)) {
      if (canonical(node.getHref()) === href) out.push(node);
    } else if ($isElementNode(node)) for (const c of node.getChildren()) walk(c);
  };
  walk($getRoot());
  return out;
}

/**
 * The references overview's hands in the editor (#161): "Show in text"
 * selects the reference's first chip, scrolls it into view and tints it
 * until the next click or Escape (#190)
 * (focus moves there, in the editor); "Insert in text" puts a chip where the
 * caret last was; its × on a text reference (#214) takes every chip of it
 * out (one step, so the removal notice's Undo puts them all back). A verse marked
 * in the text (ADD_REF) goes in where the caret last stood, and that place is kept
 * for when the note isn't on screen (note-place.ts). Listens on the note panel's <aside>, so a second editor
 * elsewhere never answers.
 */
const asIs = (s: string) => s;

export function RefBridge() {
  const editor = useCellValue(rootEditor$);
  const realm = useRealm();
  const { noteId, bodyOf = asIs } = useContext(ScriptureRefContext);
  useEffect(() => {
    if (!editor) return;
    const textNow = () => bodyOf(realm.getValue(markdown$));
    // The caret as it last stood: clicking the overview takes focus away
    let last: BaseSelection | null = null;
    /** After a verse just added, until the note is gone to. */
    let fresh: BaseSelection | null = null;
    let aside: HTMLElement | null = null;
    let lit: HTMLElement | null = null;
    const unlight = () => {
      lit?.classList.remove("chip-flash");
      lit = null;
      document.removeEventListener("click", onEnd, true);
      document.removeEventListener("keydown", onEnd, true);
    };
    // Added mid-click: this click's capture phase is past, so it can't end it
    const onEnd = (e: Event) => {
      if (endsSpotlight(e as KeyboardEvent, document)) unlight();
    };

    const onShow = (e: Event) => {
      const detail = (e as CustomEvent<RefEventDetail>).detail;
      const key = editor.getEditorState().read(() => $firstChip(detail.href));
      if (!key) return;
      detail.done = true;
      focusEditor(editor, () => {
        const node = $getNodeByKey(key);
        if ($isScriptureRefNode(node) || $isClippingNode(node)) $selectChip(node);
      });
      light(key);
    };
    const onInsert = (e: Event) => {
      const detail = (e as CustomEvent<RefEventDetail>).detail;
      detail.done = true;
      const at = last;
      focusEditor(editor, () => {
        $restoreSelection(at);
        $insertScriptureRef(detail.href, detail.text);
      });
    };
    const onRemove = (e: Event) => {
      const detail = (e as CustomEvent<RefEventDetail>).detail;
      detail.done = true;
      // Its separators go with it (#226), in the same edit
      editor.update(
        () => {
          for (const chip of $chips(detail.href)) {
            if ($isClippingNode(chip)) $removeClippings([chip], false);
            else $removeChipTidy(chip);
          }
        },
        { tag: HISTORY_PUSH_TAG },
      );
    };
    let keeps = 0;
    const keepNow = () => {
      if (!keeps) return;
      window.clearTimeout(keeps);
      keeps = 0;
      keepPlace(noteId, editor.getEditorState().read(() => $placeOf(last)));
    };
    /** In view, and tinted: CSS .chip-flash, no timer (#190). */
    const light = (key: NodeKey) => {
      const el = editor.getElementByKey(key);
      if (!el) return;
      scrollWithin(el, "nearest");
      unlight();
      el.classList.add("chip-flash");
      lit = el;
      document.addEventListener("click", onEnd, true);
      document.addEventListener("keydown", onEnd, true);
    };
    const onAdd = (e: Event) => {
      const detail = (e as CustomEvent<AddRefDetail>).detail;
      const before = textNow();
      // A verse number takes the focus but leaves the browser's own caret in the
      // note (words being marked move it). The insert would shift that one to the
      // line's start, and the next verse went in there
      const root = editor.getRootElement();
      const caret = window.getSelection();
      if (root && !root.contains(document.activeElement) && root.contains(caret?.anchorNode ?? null)) caret?.removeAllRanges();
      let chip: NodeKey | null = null;
      editor.update(
        () => {
          if (last) $restoreSelection(last);
          else $caretTo(readPlace(noteId));
          chip = $insertVerse($getSelection(), detail)?.getKey() ?? null;
        },
        { discrete: true, tag: [HISTORY_PUSH_TAG, SKIP_DOM_SELECTION_TAG] },
      );
      if (!chip) {
        detail.result = "there";
        return;
      }
      letGo(noteScroller(aside));
      light(chip);
      // Again once its message stands over the text, which is shorter by then
      const el = lit;
      window.setTimeout(() => el?.isConnected && scrollWithin(el, "nearest"), 100);
      const after = textNow();
      fresh = editor.getEditorState().read(() => $getSelection()?.clone() ?? null);
      const undo = () => {
        if (textNow() !== after) return false;
        editor.dispatchCommand(UNDO_COMMAND, undefined);
        editor.update(() => undefined, { discrete: true }); // done now, not a moment later
        return textNow() === before;
      };
      detail.result = { before, after, undo };
    };
    /** That place comes into view, with no caret in it. */
    const sightOf = (place: NotePlace) => {
      const root = editor.getRootElement();
      const spot = editor.getEditorState().read(() => $blockAt(place));
      const el = spot && editor.getElementByKey(spot.key);
      if (!root || !el) return;
      // Its line, not its paragraph: that can be taller than the page
      const range = document.createRange();
      const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      let left = spot.at;
      let words: Node | null = null;
      for (let n = walk.nextNode(); n; n = walk.nextNode()) {
        words = n;
        const { length } = n.textContent!;
        if (left <= length) break;
        left -= length;
      }
      if (words) {
        range.setStart(words, Math.min(left, words.textContent!.length));
        range.collapse(true);
      }
      letGo(noteScroller(root));
      scrollWithin(el, "nearest", words && range.getClientRects().length ? range : el);
    };
    const onTake = (e: Event) => {
      const { detail } = e as CustomEvent<TakeCaretDetail>;
      detail.done = true;
      const place = readPlace(noteId);
      if (detail.quiet) return void requestAnimationFrame(() => place && sightOf(place));
      const $select = () => {
        // No place kept: the end, as ever; under the verse a note began with
        const [first, more] = $getRoot().getChildren();
        const chip = !more && $isElementNode(first) && first.getChildrenSize() === 1 && $isScriptureRefNode(first.getFirstChild());
        if (place || chip) $caretTo(place);
        else $getRoot().selectEnd();
      };
      focusEditor(editor, $select);
      requestAnimationFrame(() => {
        const root = editor.getRootElement();
        const caret = window.getSelection();
        const at = caret?.anchorNode;
        // The caret's own line, not its paragraph: that can be taller than the page.
        // Beside a verse it has no place of its own: the verse's
        const beside = at instanceof Element && at !== root ? at.childNodes[Math.max(0, caret!.anchorOffset - 1)] : null;
        const line = beside instanceof Element ? beside : at instanceof Element ? at : at?.parentElement;
        if (!root || !line || !root.contains(line)) return;
        letGo(noteScroller(root));
        const words = caret!.getRangeAt(0);
        const el = line === root ? (root.lastElementChild ?? root) : line;
        scrollWithin(el, "nearest", words.getClientRects().length ? words : el);
      });
    };
    // Come to by the keys after a verse was added: writing goes on after it,
    // where the browser would start at the top
    const onPress = () => (fresh = null);
    const onFocus = () => {
      const at = fresh;
      fresh = null;
      if (at) editor.update(() => void $restoreSelection(at));
    };
    const unlisten = () => {
      aside?.removeEventListener("pointerdown", onPress, true);
      aside?.removeEventListener(ADD_REF, onAdd);
      aside?.removeEventListener(TAKE_CARET, onTake);
      aside?.removeEventListener(SHOW_REF, onShow);
      aside?.removeEventListener(INSERT_REF, onInsert);
      aside?.removeEventListener(REMOVE_REF, onRemove);
      aside = null;
    };
    return mergeRegister(
      editor.registerUpdateListener(({ editorState }) =>
        editorState.read(() => {
          const sel = $getSelection();
          if (!$isRangeSelection(sel)) return;
          last = sel.clone();
          window.clearTimeout(keeps);
          keeps = window.setTimeout(keepNow, 250);
        }),
      ),
      keepNow,
      editor.registerRootListener((root) => {
        unlisten();
        aside = root?.closest("aside") ?? null;
        aside?.addEventListener(SHOW_REF, onShow);
        aside?.addEventListener(INSERT_REF, onInsert);
        aside?.addEventListener(REMOVE_REF, onRemove);
        aside?.addEventListener(ADD_REF, onAdd);
        aside?.addEventListener(TAKE_CARET, onTake);
        aside?.addEventListener("pointerdown", onPress, true);
        root?.addEventListener("focusin", onFocus);
      }),
      unlisten,
      unlight,
    );
  }, [editor, realm, noteId, bodyOf]);
  return null;
}
