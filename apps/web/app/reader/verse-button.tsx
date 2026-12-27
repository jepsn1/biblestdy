import { formatScriptureHref, type MarkLink, type ScriptureRef } from "@biblestdy/shared";
import { rootEditor$, useCellValue } from "@mdxeditor/editor";
import { COMMAND_PRIORITY_HIGH, KEY_DOWN_COMMAND, type BaseSelection } from "lexical";
import { BookPlus } from "lucide-react";
import { useContext, useEffect, useRef, useState } from "react";
import { createPortal, flushSync } from "react-dom";
import { useTranslation } from "react-i18next";
import { bookLocale } from "~/lib/book-name";
import { chipLabel } from "~/lib/reference-label";
import { INSERT_VERSE, noteEditorMounted } from "./dialog-events";
import { focusEditor } from "./lexical-util";
import { caretLine, noteScroller } from "./note-scroll";
import { ScriptureRefContext } from "./ref-context";
import { useLinkable } from "./link-pill";
import { $insertScriptureRef, $linkWords, $restoreSelection, $wordsToLink, saveSelection } from "./scripture-ref-node";
import { useMarkKind, usePageMarks } from "./use-page-marks";
import { VerseRow } from "./verse-row";

/** Mod+Shift+E (Kasper): free in MDXEditor and the browsers' page keys. By
 * physical key, so any layout's E works. */
export function isVerseShortcut(e: Pick<KeyboardEvent, "code" | "ctrlKey" | "metaKey" | "shiftKey" | "altKey">): boolean {
  return e.code === "KeyE" && e.shiftKey && !e.altKey && (e.metaKey || e.ctrlKey);
}

/**
 * "Insert verse" (#160): the word-labelled way to put a
 * reference in the text, first after undo/redo on every screen (`@` is the
 * shortcut, said in its tooltip). A ghost button — "+ Ny note" owns the only
 * fill. Opens the forgiving verse input in a dialog (a drawer on phones;
 * verse-picker.tsx),
 * keeping the editor's selection across the trip (iOS drops focus on a
 * toolbar tap): the chip lands where the caret was, else at the end. Also
 * opened by Mod+Shift+E in the editor and the palette's "Insert verse".
 * With words selected it links them to the verse instead of replacing them.
 */
export function VerseButton({ dock = false, onDockOpen }: { dock?: boolean; onDockOpen?: () => void } = {}) {
  const editor = useCellValue(rootEditor$);
  const { t, i18n } = useTranslation();
  const locale = bookLocale(i18n.language);
  const { mobile, kit } = useContext(ScriptureRefContext);
  const { Hint, VersePicker } = kit;
  const [open, setOpen] = useState(false);
  // Beside the reader: the page's marks, listed in the dialog (#191)
  const marks = usePageMarks();
  const markKind = useMarkKind();
  const saved = useRef<BaseSelection | null>(null);
  const linkable = useLinkable(editor);
  /** The words being linked, while the verse is chosen. */
  const [words, setWords] = useState<string>();
  // Docked (the app, keyboard up): the bar's own verse search, in the
  // note's column (#277 V-A)
  const [row, setRow] = useState<HTMLElement | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const field = useRef<HTMLInputElement>(null);

  /** `pressed`: the button, which kept the selection before it took the focus. */
  const start = (pressed = false) => {
    if (!editor) return;
    if (!pressed || !saved.current) saved.current = saveSelection(editor);
    const sel = saved.current;
    setWords(editor.getEditorState().read(() => $wordsToLink(sel)?.words));
    // The bar is there only with the keyboard: else asked for from the note's
    // foot, in the drawer
    if (dock && button.current?.getClientRects().length) openRow();
    else setOpen(true);
  };

  /** Into the verse search in the same tap: iOS keeps the keyboard only for
   * a field focused inside the gesture (Jonas F2) — so mounted at once
   * (flushSync) and focused here, not after a render. */
  function openRow() {
    const host = button.current?.closest<HTMLElement>(".note-docked");
    if (!host) return;
    onDockOpen?.();
    const text = editor?.getRootElement();
    const page = noteScroller(text);
    const line = text && caretLine(text);
    const caret = page && line && line.bottom - page.getBoundingClientRect().top + page.scrollTop;
    flushSync(() => setRow(host));
    field.current?.focus({ preventScroll: true });
    // The list above the field takes room from the note: its caret's line
    // stays in sight (Elias F1)
    if (page && caret) page.scrollTop = Math.max(page.scrollTop, caret - page.clientHeight + 24);
  }

  /** The verse at the caret, or on the selected words. */
  function $put(ref: ScriptureRef, mark?: MarkLink) {
    const href = formatScriptureHref(ref);
    if (!href) return;
    if (words) $linkWords(href);
    else $insertScriptureRef(href, chipLabel(ref, locale).replace(/\u00a0/g, " "), mark ?? null);
  }

  /** Back in the text in the same tap, the chip (if any) at the caret. */
  function closeRow(ref?: ScriptureRef, mark?: MarkLink) {
    if (editor) {
      const sel = saved.current;
      saved.current = null;
      focusEditor(editor, () => {
        $restoreSelection(sel);
        if (ref) $put(ref, mark);
      });
    }
    setRow(null);
  }

  useEffect(() => {
    if (!row) return;
    row.setAttribute("data-dock", "verse");
    return () => row.removeAttribute("data-dock");
  }, [row]);
  const startRef = useRef(start);
  useEffect(() => {
    startRef.current = start;
  });

  useEffect(() => {
    if (!editor) return;
    return editor.registerCommand(
      KEY_DOWN_COMMAND,
      (e) => {
        if (!isVerseShortcut(e)) return false;
        e.preventDefault();
        startRef.current();
        return true;
      },
      COMMAND_PRIORITY_HIGH,
    );
  }, [editor]);

  // The palette's "Insert verse" (offered while a note editor is open)
  useEffect(() => {
    const on = () => startRef.current();
    window.addEventListener(INSERT_VERSE, on);
    const unmount = noteEditorMounted();
    return () => {
      window.removeEventListener(INSERT_VERSE, on);
      unmount();
    };
  }, []);

  /** Back to the note: the caret where it was, or after the new chip. */
  function close(ref?: ScriptureRef, mark?: MarkLink) {
    setOpen(false);
    if (!editor) return;
    const sel = saved.current;
    saved.current = null;
    // After the dialog has let go of focus
    requestAnimationFrame(() =>
      focusEditor(editor, () => {
        $restoreSelection(sel);
        if (ref) $put(ref, mark);
      }),
    );
  }

  if (dock)
    return (
      <>
        <button
          ref={button}
          type="button"
          data-tour="note-verse"
          className="dock-button"
          aria-label={linkable ? t("noteLinks.toVerse") : t("note.insertVerseTitle")}
          onPointerDown={() => editor && (saved.current = saveSelection(editor))}
          onClick={() => start(true)}
        >
          <BookPlus aria-hidden className="dock-glyph" />
        </button>
        {row &&
          createPortal(
            <VerseRow linking={!!words} inputRef={field} marks={marks} describe={markKind} onPick={closeRow} onCancel={() => closeRow()} />,
            row,
          )}
        <VersePicker open={open} mobile={mobile} onClose={close} words={words} marks={marks} describe={markKind} />
      </>
    );

  return (
    <>
      <Hint label={t("note.verseHint")} shortcut="mod+Shift+E">
        {/* Its own tab stop (not in the toolbar's arrow-key group): the
            one control here with a word, found by Tab from the note */}
        <button
          type="button"
          data-tour="note-verse"
          // Before the click moves focus: the caret as it stood
          onPointerDown={() => editor && (saved.current = saveSelection(editor))}
          onClick={() => start(true)}
          className="note-tool row-answers"
        >
          <BookPlus aria-hidden />
          {/* As wide either way: the tools beside it stay where they are */}
          <span className="grid text-start *:[grid-area:1/1]">
            <span className={linkable ? "invisible" : undefined}>{t("note.insertVerseTitle")}</span>
            <span className={linkable ? undefined : "invisible"}>{t("noteLinks.toVerse")}</span>
          </span>
        </button>
      </Hint>
      <VersePicker open={open} mobile={mobile} onClose={close} words={words} marks={marks} describe={markKind} />
    </>
  );
}
