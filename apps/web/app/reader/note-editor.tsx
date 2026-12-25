import {
  BlockTypeSelect,
  BoldItalicUnderlineToggles,
  CreateLink,
  InsertTable,
  InsertThematicBreak,
  ListsToggle,
  MDXEditor,
  toolbarPlugin,
  UndoRedo,
  type MDXEditorMethods,
} from "@mdxeditor/editor";
import "@mdxeditor/editor/style.css";
import type { NoteRef } from "@biblestdy/shared";
import { useCallback, useEffect, useMemo, useRef, useState, type Ref } from "react";
import { useTranslation } from "react-i18next";
import { isNativeShell } from "~/lib/api-base";
import { caretDelta, KEYBOARD_MS } from "~/lib/keyboard-native";
import { lightTap, preloadTap } from "~/lib/native-touch";
import { editorIcon } from "./editor-icons";
import { editorTranslation } from "./editor-strings";
import { ScriptureRefContext, type EditorKit, type PagePlace, type ReadRef } from "./ref-context";
import { FromPaperTool } from "./from-paper-tool";
import { notePlugins } from "./note-plugins";
import { openedBody } from "./opened-body";
import type { PaperTextHandle } from "./paper-bridge";
import { DockBar } from "./dock-bar";
import { VerseButton } from "./verse-button";

/**
 * A tap in the empty space under the last line (the editable fills the
 * note's area, app.css, #262) puts the caret at the very end, as a notes app
 * does — not on the last line at the tap's x. Synchronous, inside the tap:
 * iOS keeps the keyboard only for a focus/selection made in the gesture, and
 * Lexical takes the DOM selection from selectionchange (Jonas F2).
 */
function caretToEnd(e: React.PointerEvent) {
  const root = e.target as HTMLElement;
  if (root.getAttribute("contenteditable") !== "true") return; // a line, a chip, a toolbar
  const last = root.lastElementChild;
  if (!last || e.clientY <= last.getBoundingClientRect().bottom) return;
  const walk = document.createTreeWalker(last, NodeFilter.SHOW_TEXT);
  let text: Node | null = null;
  for (let n = walk.nextNode(); n; n = walk.nextNode()) text = n;
  const range = document.createRange();
  if (text) range.setStart(text, text.textContent?.length ?? 0);
  else range.selectNodeContents(last);
  range.collapse(!!text);
  const sel = window.getSelection();
  sel?.removeAllRanges();
  sel?.addRange(range);
}

/** The format bar's buttons (#273; the phone web's bar too, which goes when
 * the writing does): a tap keeps the keyboard up — no
 * focus move, so iOS doesn't drop it with the editor's focus — and, in the
 * app, ticks under the finger. */
const DOCK_TAPS = ".note-dock button, .note-bar button, [data-dock-panel] button, [data-verse-row] button, [data-verse-option]";
function keepFocus(e: React.MouseEvent) {
  if ((e.target as Element).closest(DOCK_TAPS)) e.preventDefault();
}
function tick(e: React.MouseEvent) {
  const el = (e.target as Element).closest<HTMLElement>(DOCK_TAPS);
  if (!el || (el instanceof HTMLButtonElement && el.disabled) || el.matches("[aria-disabled=true], [data-hide-keyboard], [data-no-tick]")) return;
  lightTap();
}

/** The caret shows above the docked bar once the keyboard is up (#273):
 * nothing scrolls it there by itself when the writing area shrinks under
 * it (Lexical only does as you type). */
function revealCaret(box: HTMLElement | null) {
  const sel = window.getSelection();
  if (!box || !sel?.rangeCount || !box.contains(sel.anchorNode)) return;
  const rects = sel.getRangeAt(0).getClientRects();
  // A caret on an empty line has no rect of its own: its line's
  const node = sel.anchorNode;
  const line = node instanceof Element ? node : node?.parentElement;
  const r = rects.length ? rects[rects.length - 1] : line && line !== box ? line.getBoundingClientRect() : null;
  if (!r) return;
  // Clear of the fade over a phone's tools (app.css: the box's scroll padding,
  // less where large text leaves the box a line or two)
  const area = box.getBoundingClientRect();
  const fade = parseFloat(getComputedStyle(box).scrollPaddingBottom) || 0;
  const d = caretDelta(r, area, Math.max(8, Math.min(fade, area.height * 0.12)));
  if (d) box.scrollTop += d;
}

/**
 * The note body's WYSIWYG markdown editor (MDXEditor / Lexical) — its own
 * chunk (M8): ~270KB gz that most reading sessions never need. Load it via
 * `noteEditor` (note-editor-loader.ts), which sets up the Prism global first.
 * Inline scripture references (#160) live here too: the chip node, the `@`
 * typeahead and the "+ Verse" button — all in this chunk.
 */
export function NoteEditor({
  editorRef,
  markdown,
  onChange,
  onReady,
  placeholder,
  dark,
  mobile,
  tight = false,
  onReadRef,
  kit,
  page,
  noteRefs,
  onPaperText,
  onFromPaper,
}: {
  editorRef: Ref<MDXEditorMethods>;
  markdown: string;
  /** Only for what the user did: opening a text is never a change. */
  onChange: (markdown: string) => void;
  /** After mount: the panel can hand focus over now. */
  onReady?: () => void;
  placeholder: string;
  dark: boolean;
  mobile: boolean;
  /** Large text on a desktop: one row of tools. */
  tight?: boolean;
  /** A chip's "Show in Bible" (in another translation for "Read in WEB"). */
  onReadRef?: ReadRef;
  /** Dialogs, popovers, tooltips — from the panel (see EditorKit). */
  kit: EditorKit;
  /** The chapter open in the reader beside the note (#191). */
  page?: PagePlace;
  /** The note's saved refs: where tagged chips' marks live (#216). */
  noteRefs?: readonly NoteRef[];
  /** Paper's hands in the text while it is open; keep it stable. */
  onPaperText?: (text: PaperTextHandle | null) => void;
  /** Photographs a page into the note; absent where that isn't possible. */
  onFromPaper?: () => void;
}) {
  const { i18n } = useTranslation();
  const translation = useMemo(() => editorTranslation(i18n.language, mobile), [i18n.language, mobile]);
  const pageTid = page?.translationId;
  const pageBook = page?.book;
  const pageCh = page?.chapter;
  // Phones, and the app (#273): the format bar docks on the keyboard and is
  // there only while writing. A narrow window with a mouse has no such keyboard,
  // and keeps it above the text
  const [touchPhone] = useState(() => window.matchMedia("(width < 640px) and (pointer: coarse)").matches);
  const dock = mobile && (touchPhone || isNativeShell());
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const vv = window.visualViewport;
    const box = wrap.current?.querySelector<HTMLElement>('.mdxeditor-root-contenteditable [contenteditable="true"]');
    if (!dock || !vv || !box) return;
    // The first tick shouldn't wait for its chunk (Jonas F6)
    preloadTap();
    box.closest(".mdxeditor")?.querySelector(".note-dock")?.setAttribute("aria-label", translation("dock.label", "Formatting"));
    let timer = 0;
    const settle = () => {
      window.clearTimeout(timer);
      // After the sheet has fitted itself to the keyboard (its slide)
      timer = window.setTimeout(() => revealCaret(box), KEYBOARD_MS + 30);
    };
    vv.addEventListener("resize", settle);
    // The format panel or the verse list taking room: the caret stays in
    // sight above them (Jonas F6)
    let frame = 0;
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => revealCaret(box));
    });
    ro.observe(box);
    // As you type Lexical brings the caret just inside the box: on out of the fade
    const moved = () => {
      if (!window.getSelection()?.isCollapsed) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => revealCaret(box));
    };
    document.addEventListener("selectionchange", moved);
    return () => {
      document.removeEventListener("selectionchange", moved);
      window.clearTimeout(timer);
      cancelAnimationFrame(frame);
      ro.disconnect();
      vv.removeEventListener("resize", settle);
    };
  }, [dock, translation]);
  const [asBody] = useState(() => openedBody(markdown));
  const bodyOf = useCallback((value: string) => asBody(value, false), [asBody]);
  const refs = useMemo(
    () => ({
      onRead: onReadRef,
      mobile,
      kit,
      page: pageTid && pageBook && pageCh ? { translationId: pageTid, book: pageBook, chapter: pageCh } : undefined,
      noteRefs,
      onPaperText,
      bodyOf,
      onFromPaper,
    }),
    [onReadRef, mobile, kit, pageTid, pageBook, pageCh, noteRefs, onPaperText, bodyOf, onFromPaper],
  );
  useEffect(() => {
    onReady?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on mount
  }, []);
  return (
    // The chips' popovers reach "Read here" through this (decorators render
    // inside the editor's React tree)
    <ScriptureRefContext value={refs}>
    {/* contents: no box of its own, the editor's layout is unchanged */}
    {/* eslint-disable-next-line jsx-a11y/no-static-element-interactions, jsx-a11y/click-events-have-key-events -- listens only: the bar's buttons are the controls */}
    <div ref={wrap} className="contents" onPointerUp={caretToEnd} onMouseDown={mobile ? keepFocus : undefined} onClick={dock ? tick : undefined}>
    <MDXEditor
      ref={editorRef}
      iconComponentFor={editorIcon}
      markdown={markdown}
      onChange={(value, opening) => {
        const body = asBody(value, opening);
        if (!opening) onChange(body);
      }}
      placeholder={placeholder}
      translation={translation}
      // relative: the `@` menu's place outside a note panel (ref-typeahead)
      className={`relative min-h-0 flex-1 ${dock ? "note-docked" : "overflow-y-auto"} ${dark ? "dark-theme" : ""}`}
      // A readable line (42rem) beside a photo on a wide screen; the area stays all its width
      contentEditableClassName="font-serif text-reading leading-relaxed [&>*]:max-w-[42rem] [&_a]:underline [&_blockquote]:italic [&_h1]:mb-2 [&_h1]:text-title [&_h1]:font-medium [&_h2]:mb-1.5 [&_h2]:text-lead [&_h2]:font-medium [&_h3]:mb-1 [&_h3]:text-reading [&_h3]:font-bold [&_h4]:font-medium [&_hr]:my-3 [&_hr]:border-hair [&_li]:mb-0.5 [&_ol]:mb-2 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:mb-2 [&_ul]:mb-2 [&_ul]:list-disc [&_ul]:pl-5"
      plugins={[
        ...notePlugins(),
        toolbarPlugin({
          toolbarPosition: dock ? "bottom" : "top",
          // Desktop: every tool in sight, on two rows where the panel is narrow
          toolbarClassName: dock ? "note-dock" : mobile ? "note-bar" : tight ? "note-bar-row" : "!flex-wrap !overflow-visible",
          toolbarContents: () =>
            dock ? (
              // On the keyboard (#277 panel): Aa · Verse ··· ↶ ↷ · ⌄
              <DockBar />
            ) : mobile ? (
              // Thumb-width toolbar: the essentials, one row
              <>
                <UndoRedo />
                <VerseButton />
                <BoldItalicUnderlineToggles />
                <ListsToggle />
              </>
            ) : (
              <>
                <UndoRedo />
                <div>
                  <VerseButton />
                  <FromPaperTool />
                </div>
                <BoldItalicUnderlineToggles />
                <BlockTypeSelect />
                <ListsToggle />
                <div>
                  <CreateLink />
                  <InsertTable />
                  <InsertThematicBreak />
                </div>
              </>
            ),
        }),
      ]}
    />
    </div>
    </ScriptureRefContext>
  );
}
