import { useTranslation } from "react-i18next";
import type { Anchor, Note, NoteAbout, NoteAnchor, ScriptureRef } from "@biblestdy/shared";
import { formatScriptureHref, sameAbout, scriptureLinkMarkdown, scriptureLinks } from "@biblestdy/shared";
import { isNativeShell } from "~/lib/api-base";
import { cn } from "~/lib/utils";
import type { MDXEditorMethods } from "@mdxeditor/editor";
import { ScanText, Ellipsis, Library, Maximize2, Tag, Trash2 } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "~/components/ui/dropdown-menu";
import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { announce } from "~/lib/announce";
import { Button } from "~/components/ui/button";
import { Hint, modKey } from "~/components/hint";
import { spotlightsChip } from "~/lib/shortcuts";
import { Popover, PopoverContent } from "~/components/ui/popover";
import { ScrollArea, ScrollContent } from "~/components/ui/scroll-area";
import { TextField } from "~/components/text-field";
import { Drawer, DrawerContent, DrawerTitle, preloadDrawer } from "~/components/lazy-drawer";
import type { EditorKit, PagePlace, ReadRef } from "./ref-context";
import type { VersePickerProps } from "./verse-picker";
import type { DeleteConfirmProps } from "./delete-confirm";
import { bookLocale, useBookName } from "~/lib/book-name";
import { chipLabel } from "~/lib/reference-label";
import { notifyError, notifyUndo } from "~/lib/notify";
import { scrollWithin } from "~/lib/scroll-within";
import { dismissNotice } from "~/lib/notices";
import { InlineNotice } from "~/components/inline-notice";
import { setOpenNote } from "~/lib/next-path";
import { clearDraft, draftDecision, keepDraftThroughDelete, noteHasContent, type NoteDraft, readDraft, shouldKeepDraft, writeDraft } from "~/lib/note-drafts";
import { NoteChanged, noteSync } from "./note-sync";
import { noteTitle } from "../notes/note-title";
import { readPlace } from "./note-place";
import { closeTheNote, dropUntouched, leftAt, noteIsLive, openTheNote, peekOpenNote, stoodAt, takeCaret } from "./open-note";
import { freshNotes, isUntouched, type EditOptions, type NoteEdit } from "./use-notes";
import { useIsDark } from "~/lib/theme";
import { useViewportFits } from "~/lib/text-size";
import { PanelHeader } from "./panel-header";
import { chapterQuery, retryWhenLimited } from "./chapter-cache";
import { lineRuns } from "./ink-geometry";
import { wordRects } from "./word-rects";
import { showVerses } from "~/lib/print-limit";
import { ADD_REF, INSERT_REF, INSERT_VERSE, REMOVE_REF, SHOW_REF, TAKE_CARET, type AddRefDetail, type RefEventDetail, type TakeCaretDetail } from "./dialog-events";
import type { ReferencesOverviewProps } from "./references-overview";
import type { RefLocator } from "./ref-location";
import { caretToEndOf, holdPlace, noteScroller } from "./note-scroll";
import { noteEditor, referencesOverview } from "./note-editor-loader";
import { VERSE_FOCUS } from "./keyboard-selection";
import { LoadError } from "./marks-load-error";
import { lazyModule, preloadWhenIdle, useLazyModule } from "~/lib/lazy-module";
import { NoteTourHost } from "../notes/tour-host";
import { underBook } from "../notes/under-book";
import type { ComparePaneProps, NotePaperProps } from "../paper/contracts";
import { hasHandCamera } from "../paper/camera";
import { usePaperOffered, usePaperStatus } from "../paper/open-paper";
import { useScan } from "../paper/scan";
import { usePaperCompare } from "../paper/use-paper-compare";
import type { PaperTextHandle } from "./paper-bridge";
import { MARKER } from "./note-markers";
import { TOUR_KIT, type NotePanelProps, useWayOut } from "./note-panel";
import { TitleField } from "./title-field";
import { useKeyboardCover } from "../tabs/bar-state";
import { usePaperBridge } from "./use-paper-bridge";

/** "Insert verse"'s dialog/drawer: its own chunk, fetched when idle. */
const versePicker = lazyModule(() => import("./verse-picker"));
function VersePicker(props: VersePickerProps) {
  useEffect(() => preloadWhenIdle(versePicker), []);
  const { value } = useLazyModule(versePicker, props.open);
  return value ? <value.VersePicker {...props} /> : null;
}

const MENU_KIT = { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger };

/** The references overview (#161), a chunk of its own. */
function ReferencesOverview(props: ReferencesOverviewProps) {
  const { value } = useLazyModule(referencesOverview);
  return value ? <value.ReferencesOverview {...props} /> : null;
}

/** "Saved", the note's end, the book picker: a chunk of its own, fetched with the note. */
const noteExtras = lazyModule(() => import("./note-extras"));

/** The note's photos and checks, and the compare view (paper/): only where
 * there is paper. */
const notePaper = lazyModule(() => import("../paper/note-paper"));
function NotePaper(props: NotePaperProps) {
  const { value } = useLazyModule(notePaper);
  return value ? <value.NotePaper {...props} /> : null;
}
const comparePane = lazyModule(() => import("../paper/compare-pane"));
function ComparePane(props: ComparePaneProps) {
  const { value } = useLazyModule(comparePane);
  return value ? <value.ComparePane {...props} /> : null;
}

/** Where the note is written, and the tools it is written with. */
const WRITES = '[data-tour="note-editor"], .note-dock, [data-dock-panel], [data-verse-row]';

/** A window ≥ 40rem tall (a phone at
 * 100–125% text; not at 150%+, nor in landscape). */
const roomyFits = (heightRem: number) => heightRem >= 40;

/** What the editor chunk borrows from here (ref-context.ts: EditorKit). */
const EDITOR_KIT: EditorKit = { Button, TextField, Popover, PopoverContent, Hint, modKey, VersePicker, ScrollArea, spotlightsChip, Drawer, DrawerContent, DrawerTitle, preloadDrawer, bible: { chapterQuery, retryWhenLimited, showVerses, wordRects, lineRuns } };
/**
 * A newer text than the one in the editor: one row above it, until chosen —
 * "Use newer" puts it in the editor, "Keep current" drops it. An unsaved
 * draft on this device (#257 panel C4), shown when the note opens; or what
 * another device saved while there were unsaved words here (`elsewhere`).
 * Ignored, it's offered next time (nothing is lost). Real buttons, in the
 * tab order before the editor.
 */
function DraftOffer({ at, elsewhere = false, onUse, onKeep }: { at: number; elsewhere?: boolean; onUse: () => void; onKeep: () => void }) {
  const { t, i18n } = useTranslation();
  const when = new Date(at);
  const today = when.toDateString() === new Date().toDateString();
  const time = new Intl.DateTimeFormat(i18n.language, today ? { timeStyle: "short" } : { dateStyle: "medium", timeStyle: "short" }).format(when);
  const said = t(elsewhere ? "note.newerElsewhere" : "note.draftNewer", { time });
  // A row born with its text isn't read out: say it once
  useEffect(() => announce(said), []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="note-edge pb-2">
      <div className="note-strip">
        <p className="min-w-0 flex-1 basis-40">{said}</p>
        <Button variant="soft" size="compact" onClick={onUse}>
          {t("note.draftUse")}
        </Button>
        <Button variant="ghost" size="compact" onClick={onKeep}>
          {t("note.draftKeep")}
        </Button>
      </div>
    </div>
  );
}

/**
 * Plain-text stand-in while the rich editor's chunk loads (M8): the note's
 * markdown in a real textarea, styled like the editor body — readable at
 * once and writable (the same body buffer, so autosave covers it). The
 * toolbar row is a placeholder. A failed load keeps it as a plain-text
 * editor and offers Retry (then Reload page — a deploy renames chunks).
 */
function FallbackEditor({
  ref,
  value,
  onChange,
  onActivity,
  onComposing,
  failed,
  onRetry,
  reload,
  mobile,
}: {
  ref: React.Ref<HTMLTextAreaElement>;
  value: string;
  onChange: (value: string) => void;
  /** Any input — the hand-over waits for a pause. */
  onActivity: () => void;
  onComposing: (composing: boolean) => void;
  failed: boolean;
  onRetry: () => void;
  /** Retried already: offer a page reload instead. */
  reload: boolean;
  mobile: boolean;
}) {
  const { t } = useTranslation();
  // As high as its words, like the editor: the page scrolls, not this
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = box.current?.querySelector("textarea");
    if (!el) return;
    const page = noteScroller(el);
    const fit = () => {
      const place = page?.scrollTop ?? 0;
      el.style.height = "auto";
      el.style.height = `${el.scrollHeight}px`;
      if (page) page.scrollTop = place;
    };
    fit();
    let width = el.clientWidth;
    const ro = new ResizeObserver(() => {
      if (el.clientWidth === width) return;
      width = el.clientWidth;
      fit();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [value]);
  return (
    <div ref={box} className="flex flex-col">
      {!mobile && (
        <div aria-hidden className="note-edge flex h-[44px] shrink-0 items-center gap-2">
          {Array.from({ length: 6 }, (_, i) => (
            <span key={i} className="h-5 w-12 rounded-chip bg-wash-fill" />
          ))}
        </div>
      )}
      {failed ? (
        <div role="status" className="note-edge pb-2">
          <div className="note-strip">
            <p className="min-w-0 flex-1 basis-40">{t("note.editorFailed")}</p>
            <Button variant="soft" size="compact" onClick={onRetry}>
              {reload ? t("note.reloadPage") : t("note.retry")}
            </Button>
          </div>
        </div>
      ) : (
        <span role="status" className="sr-only">
          {t("note.editorLoading")}
        </span>
      )}
      <textarea
        spellCheck={false}
        ref={ref}
        value={value}
        onChange={(e) => {
          onActivity();
          onChange(e.target.value);
        }}
        onKeyDown={onActivity}
        onCompositionStart={() => onComposing(true)}
        onCompositionEnd={() => {
          onComposing(false);
          onActivity();
        }}
        placeholder={t("note.bodyPlaceholder")}
        aria-label={t("note.bodyLabel")}
        data-tour="note-body"
        className="note-edge min-h-[160px] resize-none overflow-hidden bg-transparent pt-3 pb-[40px] font-serif text-reading leading-relaxed outline-none placeholder:text-muted-foreground"
      />
    </div>
  );
}

/** Open note panels per note id: a StrictMode/switch re-mount is not a close. */
const mounted = new Map<string, number>();

/** The delete confirm row (#261): its own chunk, fetched when idle. */
const deleteConfirm = lazyModule(() => import("./delete-confirm"));
function DeleteConfirm(props: DeleteConfirmProps) {
  const { value } = useLazyModule(deleteConfirm);
  return value ? <value.DeleteConfirm {...props} /> : null;
}

/**
 * Side-by-side editor for a full note (issue #7): the title on its own row,
 * its photos if it came from paper, then a WYSIWYG
 * markdown body (MDXEditor — markdown stays the DB format, users never have to see
 * syntax; toolbar + Obsidian-style markdown shortcuts + source-mode toggle).
 * Autosaves (debounced) — closing flushes a pending save, so it never loses
 * work. Saving is silent (#262: the owner cut the footer row — Close is in
 * the header, and "Saved" beside it after a visit's first save); a failed
 * save shows "Not saved · Retry" in the note's notice line, by the text.
 *
 * It is one page that scrolls (panel, December 2026): title, photos, text,
 * then the line with the note's verses and its topics, pushed down as it grows. What stands
 * still is the way out over it, its messages, and the tools: stuck to its top
 * on a desktop, on the keyboard on a phone.
 */
export function NotePanelBody({
  note,
  onEdit,
  onRemove,
  onDetach,
  onAttach,
  onShowAnchor,
  onReadRef,
  spot,
  onClose,
  onOpenInNotes,
  page = false,
  place,
  locator,
  mobile = false,
  way,
  still = false,
}: NotePanelProps) {
  const { t, i18n } = useTranslation();
  const locale = bookLocale(i18n.language);
  const nameOf = useBookName();
  // Unsaved text kept on this device (a failed save, an expired session's
  // trip to sign-in): reopening the note puts it back and autosave sends it
  const opened = useMemo(() => {
    const draft = readDraft(note.id);
    const decision = draftDecision(note, draft);
    return decision === "restore" && draft
      ? { title: draft.title, body: draft.body, decision }
      : { title: note.title, body: note.body, decision, draft };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per opened note
  }, [note.id]);
  // What the text here was written on: the note can change on another device
  // while it stands open (`redraw`: it did, or a save landed)
  // eslint-disable-next-line react-hooks/exhaustive-deps -- once per opened note
  const sync = useMemo(() => noteSync(note), [note.id]);
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const base = sync.base();
  const theirs = sync.theirs();
  const [title, setTitle] = useState(opened.title);
  const [body, setBody] = useState(opened.body);
  // Whose text the buffers hold: switching notes, they keep the previous
  // note's for a render — never to be saved or kept as this one's
  const [owner, setOwner] = useState(note.id);
  // The editor is uncontrolled: a restore it didn't start with remounts it
  const [editorKey, setEditorKey] = useState(0);
  // The live buffer — never the previous note's text during a switch
  const liveBody = owner === note.id ? body : opened.body;
  const dark = useIsDark();
  const titleRef = useRef<HTMLTextAreaElement>(null);

  const editorRef = useRef<MDXEditorMethods>(null);
  // The editor is its own chunk (M8) — usually here already (idle preload)
  const { value: Editor, error: editorError, retry: retryEditor } = useLazyModule(noteEditor);
  const fallbackRef = useRef<HTMLTextAreaElement>(null);
  const focusBody = () =>
    editorRef.current?.focus(undefined, { defaultSelection: "rootEnd", preventScroll: true });
  const focusFallback = () => {
    const el = fallbackRef.current;
    if (!el) return;
    el.focus({ preventScroll: true });
    el.setSelectionRange(el.value.length, el.value.length);
  };
  // Plain textarea until the editor is here AND the writer pauses (~400ms,
  // no IME composition) — then the editor takes over with the live text
  const [handedOver, setHandedOver] = useState(() => !!noteEditor.peek());
  const lastInput = useRef(0);
  const composing = useRef(false);
  const focusOnReady = useRef(false);
  /** Where the page stood when the editor (re)started. */
  const placeOnReady = useRef(0);
  const markPlace = () => {
    placeOnReady.current = noteScroller(titleRef.current)?.scrollTop ?? 0;
  };
  useEffect(() => {
    if (!Editor || handedOver) return;
    let timer = 0;
    const check = () => {
      const quiet = Date.now() - lastInput.current;
      if (composing.current || quiet < 400) {
        timer = window.setTimeout(check, composing.current ? 200 : 410 - quiet);
        return;
      }
      // Writing in the textarea: the editor gets the focus (caret at the end)
      focusOnReady.current = document.activeElement === fallbackRef.current;
      markPlace();
      setHandedOver(true);
    };
    timer = window.setTimeout(check, 0);
    return () => window.clearTimeout(timer);
  }, [Editor, handedOver]);
  /** The caret was asked for (open-note's askCaret): given once the text is
   * here, where its writer stopped, and the phone's keyboard with it. */
  const caretAsked = useRef<ReturnType<typeof takeCaret>>(null);
  function giveCaret(tries = 20) {
    const detail: TakeCaretDetail = { done: false, quiet: caretAsked.current?.quiet };
    asideRef.current?.dispatchEvent(new CustomEvent(TAKE_CARET, { detail }));
    if (!detail.done && tries) return void requestAnimationFrame(() => giveCaret(tries - 1));
    caretAsked.current?.keyboard();
    caretAsked.current = null;
  }
  const askedAgain = () => {
    caretAsked.current ??= takeCaret(note.id);
    if (caretAsked.current && editorRef.current) giveCaret();
  };
  useEffect(() => {
    askedAgain();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per opened note
  }, [note.id]);
  function onEditorReady() {
    if (caretAsked.current) return giveCaret();
    if (!focusOnReady.current) return;
    focusOnReady.current = false;
    // The textarea is gone, so focus fell to <body>: move it on. Anything
    // the reader chose meanwhile keeps it.
    requestAnimationFrame(() => {
      const active = document.activeElement;
      if (active && active !== document.body) return;
      const vp = noteScroller(titleRef.current);
      if (vp) holdPlace(vp, placeOnReady.current);
      focusBody();
    });
  }
  // A failed editor download: Retry, then (a deploy renamed the chunk) a
  // page reload — after saving what's written
  const [editorRetries, setEditorRetries] = useState(0);
  function retryOrReload() {
    if (editorRetries === 0) {
      setEditorRetries(1);
      retryEditor();
      return;
    }
    const l = latest.current;
    const reload = () => window.location.reload();
    if (l.dirty) void saveRef.current(l.id, { title: l.title, body: l.body }).finally(reload);
    else reload();
  }

  // Desktop side panel: focus moves to the note body on open (#65), ready to
  // write; closing returns it to what opened it — a note icon, or the verse
  // the note was made from (n / Create note). Drawers manage their own focus.
  // The opener is kept as a selector in a ref: a re-run (StrictMode, note
  // switch) finds focus already in the note, and the reader may re-create
  // the element meanwhile.
  const openerSel = useRef<string | null>(null);
  useEffect(() => {
    if (mobile) return;
    const active = document.activeElement;
    const icon = active?.closest<HTMLElement>(`[${MARKER}]`);
    const verse = active?.closest<HTMLElement>(`[${VERSE_FOCUS}]`);
    if (icon) openerSel.current = `[${MARKER}="${icon.getAttribute(MARKER)}"]`;
    else if (verse) openerSel.current = `[${VERSE_FOCUS}="${verse.getAttribute(VERSE_FOCUS)}"]`;
    const aside = titleRef.current?.closest("aside");
    // A blank note starts at its title; one with words, at the end of them
    const blank = !note.title && !note.body;
    if (!still && !caretAsked.current && !aside?.contains(document.activeElement))
      requestAnimationFrame(() => {
        const vp = noteScroller(titleRef.current);
        const kept = readPlace(note.id);
        if (vp && !kept) holdPlace(vp, 0);
        if (blank) titleRef.current?.focus({ preventScroll: true });
        // Where it was written last
        else if (editorRef.current && (kept || isUntouched(note))) giveCaret();
        else if (editorRef.current) focusBody();
        // Editor chunk still loading: its plain-text stand-in, caret at the end
        else focusFallback();
      });
    if (!openerSel.current) return;
    const sel = openerSel.current;
    return () => {
      const active = document.activeElement;
      if (active !== document.body && !aside?.contains(active)) return;
      // By id, not element: the reader re-lays out without the panel and the
      // ink re-measures (~340ms) — the icon may be re-created meanwhile
      const refocus = () => {
        if (!document.activeElement || document.activeElement === document.body)
          document.querySelector<HTMLElement>(sel)?.focus({ preventScroll: true });
      };
      requestAnimationFrame(refocus);
      window.setTimeout(refocus, 450);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per opened note
  }, [mobile, note.id]);

  const dirty = sync.unsaved({ title, body });

  // Latest buffers + save for the unmount flush and the Retry action
  const latest = useRef({ id: note.id, title, body, dirty });
  useEffect(() => {
    latest.current = { id: note.id, title, body, dirty };
  });

  /** The "Couldn't save · Retry" on show, dropped once a save lands. */
  const saveNotice = useRef<number | null>(null);
  /** A newer unsaved draft on this device (#257 panel C4): offered in a row
   * above the text when the note opens, until chosen. */
  const [offer, setOffer] = useState<NoteDraft | null>(null);
  /** Something was saved in this visit: the header says so from then on. */
  const [saved, setSaved] = useState(false);
  /** Saves; rejects when it can't. */
  async function send(id: string, patch: { title: string; body: string }, opts?: EditOptions): Promise<Note> {
    let note: Note;
    try {
      note = await sync.save(patch, (baseUpdatedAt) => onEdit(id, { ...patch, baseUpdatedAt }, opts), opts?.keepalive);
    } finally {
      redraw();
    }
    if (saveNotice.current !== null) dismissNotice(saveNotice.current);
    saveNotice.current = null;
    setSaved(true);
    // Saved what's on screen: nothing left to keep
    const l = latest.current;
    if (l.id === id && l.title === patch.title && l.body === patch.body) clearDraft(id);
    return note;
  }
  async function save(id: string, patch: { title: string; body: string }, opts?: EditOptions) {
    try {
      await send(id, patch, opts);
    } catch (e) {
      if (e instanceof NoteChanged) return; // asked in a row above the text
      saveNotice.current = notifyError(e, {
        place: "note",
        retry: () => {
          const l = latest.current;
          if (l.id === id) void save(id, { title: l.title, body: l.body });
        },
      });
    }
  }
  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  });

  // Fresh note -> fresh buffers (the editor itself resets via key={note.id})
  useEffect(() => {
    setSaved(false);
    setTitle(opened.title);
    setBody(opened.body);
    setOwner(note.id);
    // The text itself shows it (no toast, #257); read out
    if (opened.decision === "restore") announce(t("note.draftRestored"));
    // Changed on another device since: offer, never overwrite — a row above
    // the text, shown on open only (the text never shifts while typing)
    setOffer(opened.decision === "offer" && "draft" in opened ? (opened.draft ?? null) : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [note.id]);

  /** Another device's text, in the editor. */
  function load(text: { title: string; body: string }) {
    setTitle(text.title);
    setBody(text.body);
    if (!offer) clearDraft(note.id); // else it waits for its answer
    // The editor starts again: whoever was in it still is
    focusOnReady.current = !!document.activeElement?.closest('[data-tour="note-editor"]');
    markPlace();
    setEditorKey((k) => k + 1);
  }

  // The note was heard of again (a list, a save): newer words from another
  // device come into an editor with nothing unsaved; else they are offered
  useEffect(() => {
    if (owner !== note.id) return;
    if (sync.arrived(note, { title, body }) === "load") load(note);
    redraw();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- note's fields listed
  }, [owner, sync, note.title, note.body, note.updatedAt, dirty]);

  // While unsaved, keep the text on this device too (sync, every change):
  // a full-page trip to sign-in runs no unmount flush
  useEffect(() => {
    if (shouldKeepDraft(owner, { id: note.id, ...base }, { title, body })) writeDraft(note.id, { title, body, base: base.updatedAt });
  }, [owner, note.id, base, title, body]);

  // The note you are working in (open-note.ts), by the name it has now
  const name = owner === note.id ? noteTitle({ title, body }, "") : null;
  useEffect(() => {
    if (name !== null) openTheNote({ id: note.id, title: name });
  }, [note.id, name]);

  // A verse marked in the text beside it goes into the text here
  useEffect(
    () =>
      noteIsLive({
        id: note.id,
        text: () => ({ title: latest.current.title, body: latest.current.body }),
        add(chip) {
          const detail: AddRefDetail = { ...chip };
          asideRef.current?.dispatchEvent(new CustomEvent(ADD_REF, { detail }));
          if (detail.result) return detail.result;
          // The plain-text stand-in: at its caret, else the end
          const before = latest.current.body;
          let at = lastInput.current && fallbackRef.current ? fallbackRef.current.selectionEnd : before.length;
          if (chip.clipping) {
            // On lines of its own, under the one the caret is in
            const end = before.indexOf("\n", at);
            at = end < 0 ? before.length : end;
          }
          const gap = at === before.length && !lastInput.current && before ? "\n\n" : /\S$/.test(before.slice(0, at)) ? " " : "";
          const after = chip.clipping
            ? [before.slice(0, at).trimEnd(), chip.markdown, before.slice(at).trimStart()].filter(Boolean).join("\n\n")
            : `${before.slice(0, at)}${gap}${chip.markdown}${/^\S/.test(before.slice(at)) ? " " : ""}${before.slice(at)}`;
          setBody(after);
          latest.current = { ...latest.current, body: after, dirty: true };
          return { before, after, undo: () => false };
        },
        put: (text) => load({ title: latest.current.title, body: text }),
        takeCaret: askedAgain,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per opened note: the rest is read as it is then
    [note.id],
  );

  // An open reader note comes back after sign-in (?note=); the Notes page
  // has it in its path already
  useEffect(() => {
    if (page) return;
    setOpenNote(note.id);
    return () => setOpenNote(null);
  }, [note.id, page]);

  // Debounced autosave
  useEffect(() => {
    if (theirs || !shouldKeepDraft(owner, { id: note.id, ...base }, { title, body })) return;
    const timer = setTimeout(() => void save(note.id, { title, body }), 800);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title, body]);

  // Closing (or switching notes) with a save still pending: flush it now.
  // A note begun here and left untouched is discarded instead (#261) —
  // once it's really gone (a StrictMode re-mount comes straight back)
  useEffect(() => {
    const id = note.id;
    mounted.set(id, (mounted.get(id) ?? 0) + 1);
    return () => {
      mounted.set(id, (mounted.get(id) ?? 1) - 1);
      const l = latest.current;
      if (l.id === id && isUntouched(l)) {
        window.setTimeout(() => {
          // Away to the text it is still the note you are working in
          if (mounted.get(id) || (peekOpenNote()?.id === id && window.location.pathname.startsWith("/read"))) return;
          closeTheNote(id);
          dropUntouched(id);
        }, 0);
        return;
      }
      if (l.dirty) void saveRef.current(l.id, { title: l.title, body: l.body });
    };
  }, [note.id]);

  // Screen off, app switch, tab closed (#261): what's typed goes now, in a
  // request that outlives the page — not after the 800ms pause, which a
  // locked phone may never get to. (The device copy is written already.)
  useEffect(() => {
    const flush = () => {
      const l = latest.current;
      if (l.dirty) void saveRef.current(l.id, { title: l.title, body: l.body }, { keepalive: true });
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flush();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", flush);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", flush);
    };
  }, []);

  /** "Delete note…" (#261 panel Q3): a note with words asks first, in a
   * row under the header; an empty one goes at once. */
  const [confirming, setConfirming] = useState(false);
  useEffect(() => preloadWhenIdle(deleteConfirm), []);
  const hasContent = noteHasContent({ title, body: liveBody });
  function askDelete() {
    if (hasContent) setConfirming(true);
    else void deleteNote();
  }

  /** Deletes the note (#261): what's typed is saved first, so the copy kept
   * for restoring (TRASH_DAYS) is complete — and the device copy of any
   * unsaved words stays until the note can no longer come back. */
  async function deleteNote() {
    const l = latest.current;
    const id = note.id;
    const pending = l.dirty ? saveRef.current(id, { title: l.title, body: l.body }) : null;
    latest.current = { ...l, dirty: false }; // saved here, not by the unmount flush
    freshNotes.delete(id); // deleted, not abandoned
    keepDraftThroughDelete(id);
    closeTheNote(id);
    onClose();
    if (pending) await pending;
    onRemove(id);
  }

  // Keys inside the panel (#65): Esc closes it — not when something in it
  // already used the Esc (an editor popup, the tag input); ⌘/Ctrl+Enter
  // closes from anywhere in it, the editor included. Drawers own their Esc.
  const asideRef = useRef<HTMLElement>(null);
  const tourRoot = useCallback(() => asideRef.current, []);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });
  useEffect(() => {
    const aside = asideRef.current;
    if (mobile || page || !aside) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing) return;
      const closeKey =
        (e.key === "Escape" && !(e.target as HTMLElement | null)?.closest?.("[role=dialog], [role=listbox], [role=menu]")) ||
        (e.key === "Enter" && (e.metaKey || e.ctrlKey));
      if (!closeKey) return;
      e.preventDefault();
      onCloseRef.current();
    };
    aside.addEventListener("keydown", onKey);
    return () => aside.removeEventListener("keydown", onKey);
  }, [mobile, page]);

  // The overview's hands in the text (#161): the rich editor answers on this
  // panel's <aside> (ref-bridge.tsx); its plain-text stand-in is served here
  const editorLive = !!Editor && handedOver;
  const sendRef = (type: string, ref: ScriptureRef): boolean => {
    const href = formatScriptureHref(ref);
    if (!href) return false;
    const detail: RefEventDetail = { href, text: chipLabel(ref, locale).replace(/\u00a0/g, " "), done: false };
    asideRef.current?.dispatchEvent(new CustomEvent(type, { detail }));
    return detail.done;
  };
  /** Plain-text stand-in: the markdown goes in at its caret. */
  const insertPlain = (ref: ScriptureRef) => {
    const md = scriptureLinkMarkdown(ref, chipLabel(ref, locale).replace(/\u00a0/g, " "));
    const el = fallbackRef.current;
    if (!md) return;
    const at = el ? el.selectionEnd : liveBody.length;
    setBody(liveBody.slice(0, at) + md + liveBody.slice(at));
    requestAnimationFrame(() => {
      el?.focus({ preventScroll: true });
      el?.setSelectionRange(at + md.length, at + md.length);
    });
  };
  function showInText(ref: ScriptureRef): boolean {
    if (sendRef(SHOW_REF, ref)) return true;
    const href = formatScriptureHref(ref);
    const link = scriptureLinks(liveBody).find((l) => l.href === href);
    const el = fallbackRef.current;
    if (!link || !el) return false;
    el.focus({ preventScroll: true });
    el.setSelectionRange(link.start, link.end);
    return true;
  }
  /** `ref`: canonical numbers already (the overview maps them, #163). */
  function insertInText(ref: ScriptureRef) {
    if (!sendRef(INSERT_REF, ref)) insertPlain(ref);
  }
  /** The overview's × on a text reference (#214): its chips leave the
   * text (the editor's removal notice offers Undo); in the plain-text
   * stand-in its links go, with an Undo of their own. */
  function removeRef(ref: ScriptureRef) {
    if (sendRef(REMOVE_REF, ref)) return;
    const href = formatScriptureHref(ref);
    const links = scriptureLinks(liveBody).filter((l) => l.href === href);
    if (!links.length) return;
    const before = liveBody;
    // Its separators go too (#226); off the reader's first paint
    void import("./ref-tidy").then(({ removeLinksTidy }) => {
      setBody(removeLinksTidy(before, links));
      void notifyUndo(t("note.refRemoved", { ref: chipLabel(ref, locale) }), async () => setBody(before), { place: "note" });
    });
  }
  // "Insert verse" under the text: the toolbar button's dialog (verse-button),
  // or — editor not here yet — the same picker, into the stand-in
  const [picking, setPicking] = useState(false);
  function addVerse() {
    if (editorLive) window.dispatchEvent(new Event(INSERT_VERSE));
    else setPicking(true);
  }

  const [writing, setWriting] = useState(false);
  const stops = useRef(0);
  useEffect(() => () => window.clearTimeout(stops.current), []);
  // Short in rem (large text, #196; a desktop too): "Scan paper note" is in the
  // menu only, the photo's row is short words, the desktop's tools one row
  const roomy = useViewportFits(roomyFits, true, "height");
  const tight = !roomy;
  // Phones, and the app (#273): the format bar docks on the keyboard and is
  // there only while writing. A narrow window with a mouse has no such keyboard,
  // and keeps it above the text
  const [touchPhone] = useState(() => window.matchMedia("(width < 640px) and (pointer: coarse)").matches);
  const dock = mobile && (touchPhone || isNativeShell());

  // The book it was put under: shown as chosen at once, saved on its own
  const [aboutSaving, setAboutSaving] = useState<{ about: NoteAbout | null } | null>(null);
  const about = aboutSaving ? aboutSaving.about : (note.about ?? null);
  async function saveAbout(next: NoteAbout | null): Promise<Note> {
    const sending = { about: next };
    setAboutSaving(sending);
    try {
      const updated = await onEdit(note.id, { about: next });
      setSaved(true);
      return updated;
    } finally {
      setAboutSaving((s) => (s === sending ? null : s));
    }
  }
  /** Chosen here: a failure says so in the note's notice line. */
  async function chooseAbout(next: NoteAbout | null): Promise<boolean> {
    if (sameAbout(about, next)) return true;
    try {
      await saveAbout(next);
      return true;
    } catch (e) {
      notifyError(e, { place: "note", retry: () => void chooseAbout(next) });
      return false;
    }
  }
  const [pickingAbout, setPickingAbout] = useState(false);
  const picked = useRef<((about: NoteAbout | null | undefined) => void) | null>(null);
  function closeAbout(book?: string | null) {
    setPickingAbout(false);
    const tell = picked.current;
    picked.current = null;
    if (book === undefined) return tell?.(undefined);
    const choice = underBook(about, book);
    void chooseAbout(choice).then((done) => tell?.(done ? choice : undefined));
  }

  // Paper: pages into this note, its photos and checks (paper/)
  const paperOffered = usePaperOffered() === true;
  const hasPhotos = !!note.paper?.photos.length;
  const paperStatus = usePaperStatus();
  const mayRead = paperStatus?.consented === true;
  const paperHere = paperStatus?.available === true || hasPhotos;
  const compare = usePaperCompare(note, mobile);
  const [asking, setAsking] = useState(false);
  /** The photo (phone), or a question about the text (little room), is over
   * it: the rest steps aside. */
  const checkingText = mobile ? compare.open || asking : tight && asking;
  /** The Notes page on a phone: the text runs up under the floating buttons, as
   * under the tabs. Not while a row that must stay in sight stands below them. */
  const capsFloat = !!page && mobile && !checkingText && !confirming && !offer && !theirs;
  const besidePhoto = !mobile && compare.open;
  // Straight from paper: the header asks to have it read, for a while
  const { fresh } = compare;
  const [look, setLook] = useState(false);
  useEffect(() => {
    if (!fresh) return;
    // Once the paper sheet has let go of the focus, so it is read out
    const on = window.setTimeout(() => {
      setSaved(true);
      setLook(true);
    }, 150);
    const off = window.setTimeout(() => setLook(false), 20_000);
    return () => {
      window.clearTimeout(on);
      window.clearTimeout(off);
      setLook(false);
    };
  }, [fresh, note.id]);
  const scan = useScan();
  const fromPaper = useCallback(() => scan({ target: "insert", noteId: note.id }), [scan, note.id]);
  const [paperText, setPaperText] = useState<PaperTextHandle | null>(null);
  const bridge = usePaperBridge(paperText, !!editorError && !editorLive, {
    title: () => latest.current.title,
    body: () => latest.current.body,
    put(next, nextTitle = latest.current.title) {
      setBody(next);
      setTitle(nextTitle);
      // Saved or closed before the next render: with this text
      const l = latest.current;
      latest.current = { ...l, title: nextTitle, body: next, dirty: sync.unsaved({ title: nextTitle, body: next }) };
      if (latest.current.dirty) writeDraft(note.id, { title: nextTitle, body: next, base: sync.base().updatedAt });
    },
    save() {
      const l = latest.current;
      return send(l.id, { title: l.title, body: l.body });
    },
    setAbout: saveAbout,
    pickAbout() {
      picked.current?.(undefined);
      setPickingAbout(true);
      return new Promise((resolve) => {
        picked.current = resolve;
      });
    },
  });
  // The note closing answers a question still open
  useEffect(() => () => picked.current?.(undefined), []);
  const { value: extras } = useLazyModule(noteExtras);

  // The page that scrolls, and what is stuck to its top (the tools, a question
  // about the text): its scroll padding, so nothing is brought in under them
  const [vp, setVp] = useState<HTMLDivElement | null>(null);
  const [pillAt, setPillAt] = useState<HTMLElement | null>(null);
  // As it was left for the text: at the same line
  useLayoutEffect(() => {
    if (!vp) return;
    const id = note.id;
    const top = stoodAt(id);
    if (top) holdPlace(vp, top);
    return () => {
      if (peekOpenNote()?.id === id) leftAt(id, vp.scrollTop);
    };
  }, [vp, note.id]);
  const [stuck, setStuck] = useState(false);
  const editorLiveNow = !!Editor && handedOver;
  useLayoutEffect(() => {
    if (!vp) return;
    const over = asking ? vp.querySelector<HTMLElement>("[data-note-asks]") : dock ? null : vp.querySelector<HTMLElement>('.mdxeditor > [role="toolbar"]');
    if (!over) return;
    const fit = () => vp.style.setProperty("--note-over", `${over.offsetHeight}px`);
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(over);
    // Its line shows once it has stuck: the text then runs under it
    const root = vp;
    const seen = () =>
      setStuck(over.getBoundingClientRect().top <= root.getBoundingClientRect().top + (parseFloat(getComputedStyle(over).top) || 0) + 0.5 && root.scrollTop > 0);
    seen();
    root.addEventListener("scroll", seen, { passive: true });
    return () => {
      ro.disconnect();
      root.removeEventListener("scroll", seen);
      vp.style.removeProperty("--note-over");
      setStuck(false);
    };
  }, [vp, asking, dock, editorLiveNow, editorKey, tight, mobile]);
  /** The empty page under it all: on with the text. */
  function writeOn() {
    const text = vp?.querySelector<HTMLElement>('[data-tour="note-editor"] [contenteditable="true"]');
    if (!text) return focusFallback();
    text.focus({ preventScroll: true });
    caretToEndOf(text);
  }

  /** A topic being typed, at the note's end. */
  const [addingTopic, setAddingTopic] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  /** What the note's menu leads to: the focus goes there, not back to "…". */
  const leads = useRef<"topic" | "book" | "text" | null>(null);

  // A browser that shrinks the page for its keyboard, instead of laying it over
  // (lib/keyboard-fit sees only that): the tools come and the rest steps aside
  const shrunk = useKeyboardCover() === 0 && mobile;

  const wayOut = useWayOut({ mobile, way, onClose });

  return (
    // relative: the `@` menu is placed in here (ref-typeahead)
    <aside ref={asideRef} data-note-sheet="" data-caps-float={capsFloat ? "" : undefined} data-kb={shrunk ? "" : undefined} className="@container relative flex h-full w-full flex-col bg-background">
      {/* Panel heading (h2; its sections are h3) — the visible title is the
          field. Focusable from code: a note just made from paper opens on it,
          the phone's keyboard down */}
      <h2 tabIndex={-1} data-note-heading="" className="sr-only">
        {title || t("note.untitled")}
      </h2>
      <PanelHeader
        closeFirst
        {...wayOut}
        className={cn("note-head gap-1 border-b-0", page && mobile && "note-caps")}
        actions={
          // Delete lives here, away from the thumb (#261 panel Q2), last and
          // the only red item; "Open in Notes" with it (a lone ⤢ next to
          // Close read as "maybe this closes it")
          <DropdownMenu
            open={moreOpen}
            onOpenChange={(open) => {
              if (open) leads.current = null;
              setMoreOpen(open);
            }}
            // A dialog opens once the menu has let go of the focus
            onOpenChangeComplete={(open) => {
              if (open) return;
              if (leads.current === "book") setPickingAbout(true);
              if (leads.current === "text") giveCaret();
            }}
          >
            <DropdownMenuTrigger
              render={<Button variant="ghost" aria-label={t("note.moreLabel")} className="tab-label h-12 shrink-0 gap-1 px-2.5 font-medium text-foreground md:h-10" />}
            >
              <Ellipsis aria-hidden className="size-[1.125rem]" />
              <span>{t("note.more")}</span>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" finalFocus={() => leads.current !== "topic" && leads.current !== "text"}>
              {(mobile || besidePhoto || tight) && paperOffered && extras && (
                <DropdownMenuItem
                  onClick={() => {
                    // A computer asks the phone, and you write on
                    if (mayRead && !hasHandCamera()) leads.current = "text";
                    fromPaper();
                  }}
                >
                  <ScanText aria-hidden />
                  {t("notesHome.slab")}
                </DropdownMenuItem>
              )}
              {extras && (
                <>
                  {/* Its place is away beside a phone's photo */}
                  {!(mobile && checkingText) && (
                    <DropdownMenuItem
                      onClick={(e) => {
                        // Its own handler closes the menu, but takes the focus back
                        e.preventBaseUIHandler();
                        leads.current = "topic";
                        // In the tap itself, or an iPhone's keyboard stays down
                        flushSync(() => setMoreOpen(false));
                        flushSync(() => setAddingTopic(true));
                      }}
                    >
                      <Tag aria-hidden />
                      {t("noteEditor.addTopic")}
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem onClick={() => (leads.current = "book")}>
                    <Library aria-hidden />
                    {about ? `${t("notesHome.under", { book: nameOf(about.book) })} · ${t("noteEditor.changeBook")}` : t("noteEditor.putUnder")}
                  </DropdownMenuItem>
                </>
              )}
              {onOpenInNotes && (
                <>
                  <DropdownMenuItem onClick={onOpenInNotes}>
                    <Maximize2 aria-hidden />
                    {t("note.openInNotes")}
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                </>
              )}
              <DropdownMenuItem variant="destructive" onClick={askDelete}>
                <Trash2 aria-hidden />
                {hasContent ? t("note.deleteNoteAsk") : t("note.deleteNote")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        }
      >
        {/* The title's own row is away: which note this is */}
        {checkingText && (
          <span aria-hidden className="min-w-0 flex-1 truncate text-center font-serif text-phone font-medium">
            {title}
          </span>
        )}
        <span className={cn("flex min-w-0 flex-1 justify-end overflow-hidden", checkingText && "sr-only")} role="status">
          {saved && extras && <extras.SavedMark look={look} brief={tight} />}
        </span>
      </PanelHeader>
      {confirming && (
        <DeleteConfirm
          title={title.trim()}
          onKeep={() => setConfirming(false)}
          onDelete={() => {
            setConfirming(false);
            void deleteNote();
          }}
        />
      )}

      {/* The note's notices (#257): "Couldn't save · Retry", "John 3:16
          removed · Undo" — above the text */}
      <InlineNotice place="note" className="note-edge" lineClassName="note-strip mb-2 justify-start text-left" />
      {theirs && (
        <DraftOffer
          key={theirs.updatedAt}
          elsewhere
          at={Date.parse(theirs.updatedAt)}
          onUse={() => {
            const newer = sync.takeTheirs();
            if (newer) load(newer);
          }}
          onKeep={() => {
            sync.keepOurs();
            redraw();
            void save(note.id, { title, body });
          }}
        />
      )}
      {offer && !theirs && (
        <DraftOffer
          at={offer.at}
          onUse={() => {
            setTitle(offer.title);
            setBody(offer.body);
            setEditorKey((k) => k + 1);
            setOffer(null);
          }}
          onKeep={() => {
            clearDraft(note.id);
            setOffer(null);
          }}
        />
      )}

      {(() => {
        const editor = Editor && handedOver ? (
          <Editor.NoteEditor
            noteId={note.id}
            key={`${note.id}:${editorKey}`}
            editorRef={editorRef}
            // The live buffer: whatever was typed in the stand-in comes along
            markdown={liveBody}
            onChange={setBody}
            onReady={onEditorReady}
            onReadRef={onReadRef}
            kit={EDITOR_KIT}
            page={place}
            noteRefs={note.refs}
            onPaperText={setPaperText}
            // Beside the photo, or with large text, the bar has room for one
            // row: in the menu there
            onFromPaper={paperOffered && !besidePhoto && !tight ? fromPaper : undefined}
            placeholder={t("note.bodyPlaceholder")}
            dark={dark}
            mobile={mobile}
            dock={dock}
            tight={tight}
          />
        ) : (
          <FallbackEditor
            ref={fallbackRef}
            value={liveBody}
            onChange={setBody}
            onActivity={() => {
              lastInput.current = Date.now();
            }}
            onComposing={(c) => {
              composing.current = c;
            }}
            failed={!!editorError}
            onRetry={retryOrReload}
            reload={editorRetries > 0}
            mobile={mobile}
          />
        );
        const head = (
          <>
            <div className={cn("note-edge", mobile && compare.open && "hidden")}>
              <TitleField
                ref={titleRef}
                value={title}
                onChange={setTitle}
                onEnter={() => (editorRef.current ? focusBody() : focusFallback())}
                lines={tight ? 2 : 3}
                className={cn(page && !tight ? "text-display" : "text-title", tight && "hyphens-auto", checkingText && "hidden")}
              />
            </div>
            {/* Its photo; a question about the text stays over it */}
            {paperHere && (
              <div
                data-note-asks={asking ? "" : undefined}
                className={cn(
                  "note-edge flex flex-col pb-2 @min-[42rem]:flex-row @min-[42rem]:flex-wrap @min-[42rem]:items-center @min-[42rem]:gap-x-4 @min-[42rem]:gap-y-1.5",
                  tight ? "pt-1.5" : "@min-[42rem]:pt-2",
                  asking && "sticky top-0 z-10 bg-background",
                  mobile && compare.open && "hidden",
                )}
              >
                <div className="min-w-0 @min-[42rem]:contents">
                  <NotePaper note={note} bridge={bridge} mobile={mobile} tight={tight} compare={compare} undecided={!!offer || !!theirs || owner !== note.id} pillAt={pillAt} onAsking={setAsking} />
                </div>
              </div>
            )}
          </>
        );
        const text = (
          // The frame: the page that scrolls, and under it, with the keyboard up,
          // the tools (dock-bar.tsx puts them here). Listens only: focus in and out
          // eslint-disable-next-line jsx-a11y/no-static-element-interactions
          <div
            className={cn("note-frame relative flex min-h-0 min-w-0 flex-1 flex-col", dock && "note-docked")}
            data-writing={writing ? "" : undefined}
            data-stuck={stuck ? "" : undefined}
            onFocus={(e) => {
              // A verse opened from its chip is still reading; so is its
              // drawer, which is in here for React only
              const at = e.target;
              if (!e.currentTarget.contains(at) || !at.closest(WRITES) || at.closest("[data-scripture-ref]")) return;
              window.clearTimeout(stops.current);
              setWriting(true);
            }}
            onBlur={(e) => {
              const to = e.relatedTarget as Element | null;
              if (e.currentTarget.contains(to) && to?.closest(WRITES)) return;
              // The tools go after the tap that took the focus has landed: gone
              // under it, the page moves and the tap misses
              window.clearTimeout(stops.current);
              stops.current = window.setTimeout(() => setWriting(false), 120);
            }}
          >
            <ScrollArea
              viewportRef={setVp}
              className="note-page min-h-0 flex-1"
              // In the drawer: a drag in the text scrolls it, never puts it away
              {...(mobile && !page && { "data-base-ui-swipe-ignore": "" })}
            >
              <ScrollContent className="flex min-h-full flex-col">
                <div aria-hidden className="note-line" />
                {head}
                <div data-tour="note-editor" data-note-rest={mobile && !writing ? "" : undefined} className="shrink-0">
                  {editor}
                </div>
                {extras && (
                  // The text beside its photo gets the room
                  <div className={cn("shrink-0", mobile && checkingText && "hidden")}>
                    <extras.NoteEnd note={note} addingTopic={addingTopic} onAddingTopic={setAddingTopic}>
                      <ReferencesOverview
                        menuKit={MENU_KIT}
                        note={note}
                        body={liveBody}
                        onReadRef={onReadRef}
                        spot={spot}
                        onShowAnchor={onShowAnchor}
                        onDetach={onDetach}
                        onAttach={onAttach}
                        onAddVerse={addVerse}
                        onShowInText={showInText}
                        onInsertInText={insertInText}
                        onRemoveRef={removeRef}
                        locator={locator}
                        page={place}
                      />
                    </extras.NoteEnd>
                  </div>
                )}
                {/* The empty page under it: a tap writes on, as anywhere below
                    the last line (keys have the text itself) */}
                {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions */}
                <div data-note-rest-of-page="" className="note-rest grow cursor-text" onClick={writeOn} />
              </ScrollContent>
            </ScrollArea>
            {/* The phone at work for this note (paper/phone-pill.tsx) */}
            {paperHere && <div ref={setPillAt} data-note-pill="" />}
          </div>
        );
        // The photo and its copy together: side by side where the panel is
        // wide enough for both, else the photo above
        return (
          <div className={cn("note-body flex min-h-0 flex-1 flex-col", !mobile && "@min-[42rem]:flex-row")}>
            {compare.open && (
              <div
                className={cn(
                  "h-[45%] min-h-0 shrink-0",
                  !mobile && "border-hair @min-[42rem]:h-auto @min-[42rem]:w-[45%] @min-[42rem]:border-r",
                )}
              >
                <ComparePane note={note} bridge={bridge} mobile={mobile} compare={compare} />
              </div>
            )}
            {text}
          </div>
        );
      })()}

      {extras && (
        <extras.BookPicker open={pickingAbout} mobile={mobile} tight={tight} book={about?.book ?? null} onClose={closeAbout} />
      )}

      {/* The note tour (#162): its code arrives only when it will show */}
      <NoteTourHost root={tourRoot} body={liveBody} kit={TOUR_KIT} />

      {/* Mounted closed too: it slides in and out like every drawer (#283) */}
      <VersePicker
        open={picking}
        mobile={mobile}
        onClose={(ref) => {
          setPicking(false);
          if (ref) insertPlain(ref);
        }}
      />

    </aside>
  );
}
