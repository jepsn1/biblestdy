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
import { caretDelta, KEYBOARD_MS } from "~/lib/keyboard-native";
import { lightTap, preloadTap } from "~/lib/native-touch";
import { editorIcon } from "./editor-icons";
import { editorTranslation } from "./editor-strings";
import { caretLine, caretToEndOf, clearArea, isHeld, noteScroller } from "./note-scroll";
import { scrollWithin } from "~/lib/scroll-within";
import { ScriptureRefContext, type EditorKit, type PagePlace, type ReadRef } from "./ref-context";
import { FromPaperTool } from "./from-paper-tool";
import { notePlugins } from "./note-plugins";
import { openedBody } from "./opened-body";
import type { PaperTextHandle } from "./paper-bridge";
import { DockBar } from "./dock-bar";
import { VerseButton } from "./verse-button";

/**
 * A tap in the empty space under the last line (the editable has some of its
 * own, app.css, #262) puts the caret at the very end, as a notes app does — not
 * on the last line at the tap's x.
 */
function caretToEnd(e: React.PointerEvent) {
  const root = e.target as HTMLElement;
  if (root.getAttribute("contenteditable") !== "true") return; // a line, a chip, a toolbar
  const last = root.lastElementChild;
  if (last && e.clientY > last.getBoundingClientRect().bottom) caretToEndOf(root);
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

/** The caret's line shows, clear of what floats over the page: the tools stuck
 * at its top, the keyboard's under it (#273). Lexical scrolls it only as you
 * type, and only to the page's bare edge. */
function revealCaret(text: HTMLElement) {
  const vp = noteScroller(text);
  if (!vp || isHeld(vp) || !text.contains(document.activeElement)) return;
  const line = caretLine(text);
  if (!line) return;
  const area = clearArea(vp);
  const d = caretDelta(line, area, Math.max(8, Math.min(24, (area.bottom - area.top) * 0.12)));
  if (d) vp.scrollTop += d;
}

/**
 * The note body's WYSIWYG markdown editor (MDXEditor / Lexical) — its own
 * chunk (M8): ~270KB gz that most reading sessions never need. Load it via
 * `noteEditor` (note-editor-loader.ts), which sets up the Prism global first.
 * Inline scripture references (#160) live here too: the chip node, the `@`
 * typeahead and the "Insert verse" button — all in this chunk.
 */
export { verseInto } from "./headless-note";

export function NoteEditor({
  noteId,
  editorRef,
  markdown,
  onChange,
  onReady,
  placeholder,
  dark,
  mobile,
  dock,
  tight = false,
  onReadRef,
  kit,
  page,
  noteRefs,
  onPaperText,
  onFromPaper,
}: {
  noteId: string;
  editorRef: Ref<MDXEditorMethods>;
  markdown: string;
  /** Only for what the user did: opening a text is never a change. */
  onChange: (markdown: string) => void;
  /** After mount: the panel can hand focus over now. */
  onReady?: () => void;
  placeholder: string;
  dark: boolean;
  mobile: boolean;
  /** The tools stand on the keyboard, outside the page (a phone, the app). */
  dock: boolean;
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
  /** Scans a page into the note; absent where that isn't possible. */
  onFromPaper?: () => void;
}) {
  const { i18n } = useTranslation();
  const translation = useMemo(() => editorTranslation(i18n.language, mobile), [i18n.language, mobile]);
  const pageTid = page?.translationId;
  const pageBook = page?.book;
  const pageCh = page?.chapter;
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const text = wrap.current?.querySelector<HTMLElement>('.mdxeditor-root-contenteditable [contenteditable="true"]');
    const vp = noteScroller(text);
    if (!text || !vp) return;
    let frame = 0;
    const soon = (show: () => void) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(show);
    };
    const caret = () => revealCaret(text);
    // A pressed mouse holds the page still: moved under it, the press selects
    let pressed = false;
    let waits = false;
    const moved = () => {
      if (pressed) waits = true;
      else if (window.getSelection()?.isCollapsed) soon(caret);
    };
    const press = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      pressed = e.type === "pointerdown";
      if (pressed) waits = false;
      else if (waits) moved();
    };
    const presses = ["pointerdown", "pointerup", "pointercancel"] as const;
    document.addEventListener("selectionchange", moved);
    for (const e of presses) window.addEventListener(e, press, true);
    // The keyboard, the format panel or the verse list taking room (Jonas F6):
    // what is written in stays in sight, a topic's field too. On a desktop the
    // page may be read far from its caret, so there it stays
    const room = () => {
      const at = document.activeElement;
      if (at instanceof HTMLInputElement && vp.contains(at)) scrollWithin(at, "nearest");
      else caret();
    };
    const ro = new ResizeObserver(() => soon(room));
    if (dock) ro.observe(vp);
    let timer = 0;
    const vv = dock ? window.visualViewport : null;
    // After the sheet has fitted itself to the keyboard (its slide)
    const settle = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(room, KEYBOARD_MS + 30);
    };
    vv?.addEventListener("resize", settle);
    // The first tick shouldn't wait for its chunk (Jonas F6)
    if (dock) preloadTap();
    return () => {
      document.removeEventListener("selectionchange", moved);
      for (const e of presses) window.removeEventListener(e, press, true);
      window.clearTimeout(timer);
      cancelAnimationFrame(frame);
      ro.disconnect();
      vv?.removeEventListener("resize", settle);
    };
  }, [dock]);
  const [asBody] = useState(() => openedBody(markdown));
  const bodyOf = useCallback((value: string) => asBody(value, false), [asBody]);
  const refs = useMemo(
    () => ({
      onRead: onReadRef,
      mobile,
      kit,
      noteId,
      page: pageTid && pageBook && pageCh ? { translationId: pageTid, book: pageBook, chapter: pageCh } : undefined,
      noteRefs,
      onPaperText,
      bodyOf,
      onFromPaper,
    }),
    [onReadRef, mobile, kit, noteId, pageTid, pageBook, pageCh, noteRefs, onPaperText, bodyOf, onFromPaper],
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
      // Names and references no dictionary knows, in two languages: more red
      // lines than typos (owner, 2026-12-27)
      spellCheck={false}
      placeholder={placeholder}
      translation={translation}
      // relative: the `@` menu's place outside a note panel (ref-typeahead)
      className={dark ? "relative dark-theme" : "relative"}
      // Headings are the heaviest and stand nearer to what is under them; bold
      // words are a step lighter, so they don't outrank the heading above
      // A readable line (42rem) beside a photo on a wide screen; the area stays all its width
      contentEditableClassName="font-serif text-reading leading-relaxed [&>*]:max-w-[42rem] [&_a]:underline [&_blockquote]:italic [&_h1]:mb-2 [&_h1]:text-title [&_h1]:font-bold [&_h1:not(:first-child)]:mt-7 [&_h2]:mb-1.5 [&_h2]:text-lead [&_h2]:font-bold [&_h2:not(:first-child)]:mt-6 [&_h3]:mb-1 [&_h3]:text-reading [&_h3]:font-bold [&_h3:not(:first-child)]:mt-5 [&_h4]:font-bold [&_h4:not(:first-child)]:mt-4 [&_:is(p,li,blockquote,td,th)_strong]:font-semibold! [&_hr]:my-3 [&_hr]:border-hair [&_li]:mb-0.5 [&_ol]:mb-2 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:mb-2 [&_ul]:mb-2 [&_ul]:list-disc [&_ul]:pl-5"
      plugins={[
        ...notePlugins(),
        toolbarPlugin({
          toolbarPosition: dock ? "bottom" : "top",
          // Desktop: every tool in sight, on two rows where the panel is narrow
          toolbarClassName: dock ? "hidden!" : mobile ? "note-bar" : tight ? "note-bar-row" : "!flex-wrap !overflow-visible",
          toolbarContents: () =>
            dock ? (
              // On the keyboard (#277 panel): Aa · Verse ··· ↶ ↷ · ⌄
              <DockBar label={translation("dock.label", "Formatting")} />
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
