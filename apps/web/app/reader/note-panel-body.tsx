import { useTranslation } from "react-i18next";
import type { Anchor, Note, NoteAbout, NoteAnchor, ScriptureRef } from "@biblestdy/shared";
import { formatScriptureHref, sameAbout, scriptureLinkMarkdown, scriptureLinks } from "@biblestdy/shared";
import { usePanelRef } from "react-resizable-panels";
import { cn, focusRing } from "~/lib/utils";
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "~/components/ui/resizable";
import type { MDXEditorMethods } from "@mdxeditor/editor";
import { Camera, Ellipsis, Maximize2, Trash2 } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "~/components/ui/dropdown-menu";
import { useCallback, useEffect, useId, useMemo, useReducer, useRef, useState } from "react";
import { announce } from "~/lib/announce";
import { Button } from "~/components/ui/button";
import { Hint, modKey } from "~/components/hint";
import { spotlightsChip } from "~/lib/shortcuts";
import { Popover, PopoverContent } from "~/components/ui/popover";
import { ScrollArea } from "~/components/ui/scroll-area";
import { Drawer, DrawerContent, DrawerTitle, preloadDrawer } from "~/components/lazy-drawer";
import type { EditorKit, PagePlace, ReadRef } from "./ref-context";
import type { VersePickerProps } from "./verse-picker";
import type { DeleteConfirmProps } from "./delete-confirm";
import { bookLocale } from "~/lib/book-name";
import { chipLabel } from "~/lib/reference-label";
import { notifyError, notifyUndo } from "~/lib/notify";
import { dismissNotice } from "~/lib/notices";
import { InlineNotice } from "~/components/inline-notice";
import { setOpenNote } from "~/lib/next-path";
import { clearDraft, draftDecision, keepDraftThroughDelete, noteHasContent, type NoteDraft, readDraft, shouldKeepDraft, writeDraft } from "~/lib/note-drafts";
import { NoteChanged, noteSync } from "./note-sync";
import { freshNotes, type EditOptions, type NoteEdit } from "./use-notes";
import { useIsDark } from "~/lib/theme";
import { useViewportFits } from "~/lib/text-size";
import { PanelHeader } from "./panel-header";
import { INSERT_REF, INSERT_VERSE, REMOVE_REF, SHOW_REF, type RefEventDetail } from "./dialog-events";
import type { ReferencesOverviewProps } from "./references-overview";
import type { RefLocator } from "./ref-location";
import { refsHeight } from "./refs-height";
import { TagChips } from "./tag-chips";
import { noteEditor, referencesOverview } from "./note-editor-loader";
import { VERSE_FOCUS } from "./keyboard-selection";
import { LoadError } from "./marks-load-error";
import { useNoteTags } from "./use-tags";
import { lazyModule, preloadWhenIdle, useLazyModule } from "~/lib/lazy-module";
import { NoteTourHost } from "../notes/tour-host";
import type { ComparePaneProps, NotePaperProps } from "../paper/contracts";
import { openPaper, usePaperOffered, usePaperStatus } from "../paper/open-paper";
import { usePaperCompare } from "../paper/use-paper-compare";
import type { PaperTextHandle } from "./paper-bridge";
import { NOTE_OPENER, TOUR_KIT, type NotePanelProps } from "./note-panel";
import { TitleField } from "./title-field";
import { usePaperBridge } from "./use-paper-bridge";

/** "+ Verse"'s dialog/drawer: its own chunk, fetched when idle. */
const versePicker = lazyModule(() => import("./verse-picker"));
function VersePicker(props: VersePickerProps) {
  useEffect(() => preloadWhenIdle(versePicker), []);
  const { value } = useLazyModule(versePicker, props.open);
  return value ? <value.VersePicker {...props} /> : null;
}

/** The references overview (#161), a chunk of its own; until it arrives a
 * blank heading-high strip holds its place. */
function ReferencesOverview(props: ReferencesOverviewProps) {
  const { value } = useLazyModule(referencesOverview);
  return value ? <value.ReferencesOverview {...props} /> : <div aria-hidden className="h-9" />;
}

/** About, "Saved", "From paper": a chunk of its own, fetched with the note. */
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

/** Room for the tags row while writing: a window ≥ 40rem tall (a phone at
 * 100–125% text; not at 150%+, nor in landscape). */
const roomyFits = (heightRem: number) => heightRem >= 40;

/** What the editor chunk borrows from here (ref-context.ts: EditorKit). */
const EDITOR_KIT: EditorKit = { Popover, PopoverContent, Hint, modKey, VersePicker, ScrollArea, spotlightsChip, Drawer, DrawerContent, DrawerTitle, preloadDrawer };
/** The note's tags (issue #10) — own component so the query mounts per note. */
function NoteTagsRow({ noteId }: { noteId: string }) {
  const { t } = useTranslation();
  const { tags, failed, retry, add, remove } = useNoteTags(noteId);
  return (
    <>
      <TagChips
        tags={tags}
        onAdd={(name) => void add(name)}
        onRemove={remove}
      />
      {/* A failed load isn't "no topics" */}
      <LoadError failed={failed} message={t("note.topicsLoadFailed")} onRetry={retry} className="mt-1" />
    </>
  );
}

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
  const button = cn(
    "-my-1 inline-flex min-h-6 items-center rounded-md px-1 font-medium text-foreground underline underline-offset-4 hover:decoration-2 pointer-coarse:-my-3 pointer-coarse:min-h-[48px]",
    focusRing,
  );
  return (
    <p className="flex flex-wrap items-center gap-x-1 border-b border-border px-3 py-1.5 font-sans text-control text-muted-foreground">
      <span>{said}</span>
      <span aria-hidden>·</span>
      <button type="button" className={button} onClick={onUse}>
        {t("note.draftUse")}
      </button>
      <span aria-hidden>·</span>
      <button type="button" className={button} onClick={onKeep}>
        {t("note.draftKeep")}
      </button>
    </p>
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
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {!mobile && (
        <div aria-hidden className="flex h-10 shrink-0 items-center gap-2 border-b border-border px-2">
          {Array.from({ length: 6 }, (_, i) => (
            <span key={i} className="h-5 w-12 rounded bg-muted" />
          ))}
        </div>
      )}
      {failed ? (
        <p role="status" className="flex flex-wrap items-center gap-x-2 border-b border-border px-3 py-1.5 text-control text-muted-foreground">
          {t("note.editorFailed")}
          <Button variant="link" size="sm" className="h-auto p-0 text-control" onClick={onRetry}>
            {reload ? t("note.reloadPage") : t("note.retry")}
          </Button>
        </p>
      ) : (
        <span role="status" className="sr-only">
          {t("note.editorLoading")}
        </span>
      )}
      <textarea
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
        className="min-h-0 flex-1 resize-none bg-transparent px-3 py-3 font-serif text-reading leading-relaxed outline-none placeholder:text-muted-foreground"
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
 * what the note is about, its photos if it came from paper, then a WYSIWYG
 * markdown body (MDXEditor — markdown stays the DB format, users never have to see
 * syntax; toolbar + Obsidian-style markdown shortcuts + source-mode toggle).
 * Autosaves (debounced) — closing flushes a pending save, so it never loses
 * work. Saving is silent (#262: the owner cut the footer row — Close is in
 * the header, and "Saved" beside it after a visit's first save); a failed
 * save shows "Not saved · Retry" in the note's notice line, by the text.
 *
 * The references overview at the bottom (#161, references-overview.tsx)
 * lists the references in the text, then the reader's selections; its pane
 * hugs its content (at most ~40%) until the reader drags the handle. On a
 * phone, and beside the note's photo, it and the topics are one row until
 * opened: the text is the note.
 */
export function NotePanelBody({
  note,
  onEdit,
  onRemove,
  onDiscard,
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
  peek = false,
}: NotePanelProps) {
  const { t, i18n } = useTranslation();
  const locale = bookLocale(i18n.language);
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
      setHandedOver(true);
    };
    timer = window.setTimeout(check, 0);
    return () => window.clearTimeout(timer);
  }, [Editor, handedOver]);
  function onEditorReady() {
    if (!focusOnReady.current) return;
    focusOnReady.current = false;
    // The textarea is gone, so focus fell to <body>: move it on. Anything
    // the reader chose meanwhile keeps it.
    requestAnimationFrame(() => {
      const active = document.activeElement;
      if (!active || active === document.body) focusBody();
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
  // write; closing returns it to what opened it — a note chip, or the verse
  // the note was made from (n / Create note). Drawers manage their own focus.
  // The opener is kept as a selector in a ref: a re-run (StrictMode, note
  // switch) finds focus already in the note, and the reader may re-create
  // the element meanwhile.
  const openerSel = useRef<string | null>(null);
  useEffect(() => {
    if (mobile) return;
    const active = document.activeElement;
    const chip = active?.closest<HTMLElement>(`[${NOTE_OPENER}]`);
    const verse = active?.closest<HTMLElement>(`[${VERSE_FOCUS}]`);
    if (chip) openerSel.current = `[${NOTE_OPENER}="${CSS.escape(chip.getAttribute(NOTE_OPENER) ?? "")}"]`;
    else if (verse) openerSel.current = `[${VERSE_FOCUS}="${verse.getAttribute(VERSE_FOCUS)}"]`;
    const aside = titleRef.current?.closest("aside");
    // A blank note starts at its title; one with words, at the end of them
    const blank = !note.title && !note.body;
    if (!aside?.contains(document.activeElement))
      requestAnimationFrame(() => {
        if (blank) titleRef.current?.focus({ preventScroll: true });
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
      // ink re-measures (~340ms) — the chip may be re-created meanwhile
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
  // A note made in this visit and left blank is discarded instead (#261) —
  // once it's really gone (a StrictMode re-mount comes straight back)
  const discardRef = useRef(onDiscard);
  useEffect(() => {
    discardRef.current = onDiscard;
  });
  useEffect(() => {
    const id = note.id;
    mounted.set(id, (mounted.get(id) ?? 0) + 1);
    return () => {
      mounted.set(id, (mounted.get(id) ?? 1) - 1);
      const l = latest.current;
      const blank = l.id === id && !noteHasContent(l);
      if (freshNotes.has(id) && blank && discardRef.current) {
        const discard = discardRef.current;
        window.setTimeout(() => {
          if (!mounted.get(id) && freshNotes.has(id)) discard(id);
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
  // "+ Verse" in the overview: the toolbar button's dialog (verse-button),
  // or — editor not here yet — the same picker, into the stand-in
  const [picking, setPicking] = useState(false);
  function addVerse() {
    if (editorLive) window.dispatchEvent(new Event(INSERT_VERSE));
    else setPicking(true);
  }

  // Phone, or beside the photo: the verses and topics are one row; a tap
  // opens them, going on with the text folds them again (Freja, Kasper)
  const [writing, setWriting] = useState(false);
  const [refsOpen, setRefsOpen] = useState(false);
  // Fetched (and counted as read) once opened, then kept: its Undo rows too
  const [refsSeen, setRefsSeen] = useState(false);
  if (refsOpen && !refsSeen) setRefsSeen(true);
  const refsId = useId();
  // Short in rem (large text, #196; a desktop too): "From paper" is in the
  // menu only, About and the topics with the verses behind their one row, the
  // photo's row is short words, the desktop's tools one row. A phone being
  // written in: all above the text but the title steps aside
  const roomy = useViewportFits(roomyFits, true, "height");
  const tight = !roomy;
  const folded = mobile && tight && writing;

  // What the note is about: shown as chosen at once, saved on its own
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
  function closeAbout(choice?: NoteAbout | null) {
    setPickingAbout(false);
    const tell = picked.current;
    picked.current = null;
    if (choice === undefined) tell?.(undefined);
    else void chooseAbout(choice).then((done) => tell?.(done ? choice : undefined));
  }
  const linkedBook = useMemo(() => scriptureLinks(liveBody)[0]?.ref.book ?? null, [liveBody]);

  // Paper: pages into this note, its photos and checks (paper/)
  const paperOffered = usePaperOffered() === true;
  const hasPhotos = !!note.paper?.photos.length;
  const paperHere = usePaperStatus()?.available === true || hasPhotos;
  const compare = usePaperCompare(note, mobile);
  const [asking, setAsking] = useState(false);
  /** The photo (phone), or a question about the text (little room), is over
   * it: the rest steps aside. */
  const checkingText = mobile ? compare.open || asking : tight && asking;
  const besidePhoto = !mobile && compare.open;
  /** The verses and topics are behind the row under the text. */
  const footed = (mobile || besidePhoto || tight) && !peek;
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
  const fromPaper = useCallback(() => openPaper({ target: "insert", noteId: note.id }), [note.id]);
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

  // Desktop: the overview's pane hugs its content, capped at 40% of the
  // split, until the reader drags the handle; beside a photo, or with large
  // text, it is its one row until opened
  const refsPanel = usePanelRef();
  const foot = useRef<HTMLDivElement>(null);
  const groupEl = useRef<HTMLDivElement | null>(null);
  const userSized = useRef(false);
  const natural = useRef(0);
  const hug = useCallback(() => {
    const panel = refsPanel.current;
    const group = groupEl.current;
    if (!panel || !group || userSized.current) return;
    const px = refsHeight({ natural: natural.current, room: group.clientHeight, folds: footed, open: refsOpen, row: foot.current?.offsetHeight || undefined });
    if (px && Math.abs(panel.getSize().inPixels - px) > 0.5) panel.resize(`${px}px`);
  }, [refsPanel, footed, refsOpen]);
  useEffect(hug, [hug]);
  // The photo comes or goes: a height dragged for the other view isn't kept
  useEffect(() => {
    userSized.current = false;
  }, [footed]);
  function toggleRefs() {
    userSized.current = false;
    setRefsOpen((o) => !o);
  }
  const onNaturalHeight = useCallback(
    (px: number) => {
      natural.current = px;
      hug();
    },
    [hug],
  );
  useEffect(() => {
    const group = groupEl.current;
    if (mobile || !group) return;
    const ro = new ResizeObserver(hug);
    ro.observe(group);
    if (foot.current) ro.observe(foot.current);
    return () => ro.disconnect();
  }, [mobile, hug]);

  const aboutRow = extras && (
    <extras.AboutRow
      about={about}
      offer={hasPhotos ? linkedBook : null}
      onOpen={() => setPickingAbout(true)}
      onAccept={(next) => void chooseAbout(next)}
    />
  );

  return (
    // relative: the `@` menu is placed in here (ref-typeahead)
    <aside ref={asideRef} className="@container relative flex h-full w-full flex-col bg-background">
      {/* Panel heading (h2; its sections are h3) — the visible title is the
          field. Focusable from code: a note just made from paper opens on it,
          the phone's keyboard down */}
      <h2 tabIndex={-1} data-note-heading="" className="sr-only">
        {title || t("note.untitled")}
      </h2>
      {/* The peek (#215): its bar names the note and closes it */}
      <PanelHeader
        onClose={onClose}
        closeFirst
        // The Notes page on a phone: the list is the screen before this one
        back={page && mobile}
        closeLabel={t(page && mobile ? "note.closeToList" : "note.close")}
        closeText={page && mobile ? t("notes.title") : t("note.closeShort")}
        className={cn("gap-1 border-b-0 pl-1", peek && "hidden")}
        actions={
          // Delete lives here, away from the thumb (#261 panel Q2), last and
          // the only red item; "Open in Notes" with it (a lone ⤢ next to
          // Close read as "maybe this closes it")
          <DropdownMenu>
            <DropdownMenuTrigger
              render={<Button variant="ghost" aria-label={t("note.moreLabel")} className="tab-label h-12 shrink-0 gap-1 px-2.5 font-medium text-foreground md:h-10" />}
            >
              <Ellipsis aria-hidden className="size-[1.125rem]" />
              <span>{t("note.more")}</span>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-auto min-w-48">
              {(mobile || besidePhoto || tight) && paperOffered && extras && (
                <DropdownMenuItem onClick={fromPaper} className="min-h-10 text-control pointer-coarse:min-h-[48px]">
                  <Camera aria-hidden />
                  {t("notesHome.fromPaper")}
                </DropdownMenuItem>
              )}
              {onOpenInNotes && (
                <>
                  <DropdownMenuItem onClick={onOpenInNotes} className="min-h-10 text-control pointer-coarse:min-h-[48px]">
                    <Maximize2 aria-hidden />
                    {t("note.openInNotes")}
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                </>
              )}
              <DropdownMenuItem variant="destructive" onClick={askDelete} className="min-h-10 text-control pointer-coarse:min-h-[48px]">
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
        <span className={cn("flex min-w-0 flex-1 justify-end", checkingText && "sr-only")} role="status">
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

      {/* The peek is the text above it and the references; the rest waits.
          Written in, a phone keeps the title's first line only */}
      <div className={cn(
        "shrink-0 px-3 pb-2",
        // On its own a desktop's tools draw the line, under themselves
        (mobile || besidePhoto) && "border-b border-hair",
        (peek || (mobile && compare.open) || (mobile && tight && refsOpen)) && "hidden")}>
        <TitleField
          ref={titleRef}
          value={title}
          onChange={setTitle}
          onEnter={() => (editorRef.current ? focusBody() : focusFallback())}
          oneLine={mobile && writing}
          lines={tight ? 2 : 3}
          className={cn(page && !tight ? "text-display" : "text-title", checkingText && "hidden")}
        />
        {/* What it is about and its photo: one row where there is room */}
        <div className={cn("flex flex-col @min-[42rem]:flex-row @min-[42rem]:flex-wrap @min-[42rem]:items-center @min-[42rem]:gap-x-4 @min-[42rem]:gap-y-1.5", !tight && "@min-[42rem]:pt-2")}>
          {!tight && (
            <div data-kb-hide="" className={cn("min-h-[48px] pointer-fine:min-h-[40px]", checkingText && "hidden")}>
              {aboutRow}
            </div>
          )}
          {paperHere && (
            <div data-kb-hide="" className={folded ? "hidden" : "min-w-0 @min-[42rem]:contents"}>
              <NotePaper note={note} bridge={bridge} mobile={mobile} tight={tight} compare={compare} undecided={!!offer || !!theirs || owner !== note.id} onAsking={setAsking} />
            </div>
          )}
        </div>
      </div>

      {/* The note's notices (#257): "Couldn't save · Retry", "John 3:16
          removed · Undo" — above the text, seen in the phone peek too */}
      <InlineNotice place="note" lineClassName="justify-start border-b border-border px-3 py-1.5 text-left" />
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
        const references = (
          <ReferencesOverview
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
            bare={footed}
            onNaturalHeight={mobile ? undefined : onNaturalHeight}
            mobile={mobile}
          />
        );
        // One shape whatever is shown: the list keeps its state
        const below = (
          <>
            {footed && (
              <div ref={foot} data-kb-hide="" className="min-h-[48px] shrink-0">
                {extras && (
                  <extras.NoteFoot
                    note={note}
                    body={liveBody}
                    open={refsOpen}
                    controls={refsId}
                    onToggle={toggleRefs}
                    onAddVerse={addVerse}
                    onFromPaper={mobile && !tight && paperOffered ? fromPaper : undefined}
                  />
                )}
              </div>
            )}
            {tight && footed ? (
              // Large text: the verses, About and the topics scroll as one
              refsOpen && (
                <ScrollArea id={refsId} data-kb-hide="" className="min-h-0 flex-1">
                  <div>{references}</div>
                  <div className="px-3 py-2">
                    {aboutRow}
                    <NoteTagsRow noteId={note.id} />
                  </div>
                </ScrollArea>
              )
            ) : (
              <>
                {(!footed || refsSeen) && (
                  <div
                    id={refsId}
                    // Keyboard up (#261): the writing gets the room
                    data-kb-hide=""
                    className={cn("flex min-h-0 flex-1 flex-col", footed && !refsOpen && "hidden")}
                  >
                    {references}
                  </div>
                )}
                {footed && refsOpen && (
                  <div data-kb-hide="" className="shrink-0 px-3 py-2">
                    <NoteTagsRow noteId={note.id} />
                  </div>
                )}
              </>
            )}
          </>
        );
        const parts = mobile ? (
          // Stacked: editor breathes, references capped below it
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            {/* Listens only: focus in/out, keys typed inside the editor */}
            {/* eslint-disable-next-line jsx-a11y/no-static-element-interactions */}
            <div
              data-tour="note-editor"
              data-note-rest={writing ? undefined : ""}
              className={cn("flex min-h-0 flex-1 flex-col", peek && "hidden")}
              onFocus={(e) => {
                // A verse opened from its chip is still reading; so is its
                // drawer, which is in here for React only
                if (e.currentTarget.contains(e.target) && !e.target.closest("[data-scripture-ref]")) setWriting(true);
              }}
              onBlur={(e) => {
                if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
                setWriting(false);
              }}
              onPointerDown={() => setRefsOpen(false)}
              onKeyDown={() => setRefsOpen(false)}
            >
              {editor}
            </div>
            <div
              data-tour="note-refs"
              className={cn(
                "flex shrink-0 flex-col border-t border-hair",
                peek ? "min-h-0 flex-1" : tight && refsOpen ? "h-[70%]" : "max-h-[60%]",
                // The text beside its photo gets the room
                checkingText && !peek && "hidden",
              )}
            >
              {below}
            </div>
          </div>
        ) : (
          <ResizablePanelGroup
            orientation="vertical"
            className="min-h-0 min-w-0 flex-1"
            elementRef={groupEl}
            onLayoutChanged={(_, meta) => {
              if (!meta.isUserInteraction) return;
              userSized.current = true;
              if (footed) setRefsOpen((refsPanel.current?.getSize().inPixels ?? 0) > (foot.current?.offsetHeight ?? 48) + 12);
            }}
          >
            <ResizablePanel
              id="editor"
              data-tour="note-editor"
              defaultSize="72%"
              minSize="30%"
              className="flex min-h-0 flex-col"
            >
              {editor}
            </ResizablePanel>
            <ResizableHandle withHandle />
            <ResizablePanel id="references" data-tour="note-refs" panelRef={refsPanel} defaultSize="28%" minSize="44px" maxSize="60%" className="flex flex-col">
              {below}
            </ResizablePanel>
          </ResizablePanelGroup>
        );
        // The photo and its copy together: side by side where the panel is
        // wide enough for both, else the photo above
        return (
          <div className={cn("flex min-h-0 flex-1 flex-col", !mobile && "@min-[42rem]:flex-row")}>
            {compare.open && !peek && (
              <div
                className={cn(
                  "h-[45%] min-h-0 shrink-0 border-b border-hair",
                  !mobile && "@min-[42rem]:h-auto @min-[42rem]:w-[45%] @min-[42rem]:border-r @min-[42rem]:border-b-0",
                )}
              >
                <ComparePane note={note} bridge={bridge} mobile={mobile} compare={compare} />
              </div>
            )}
            {parts}
          </div>
        );
      })()}

      {/* Tags group study across the graph (issue #10) — chips open topic pages */}
      {!mobile && !footed && (
        <div
          data-kb-hide=""
          className={cn("shrink-0 border-t border-hair px-3 py-2", peek && "hidden")}
        >
          <NoteTagsRow noteId={note.id} />
        </div>
      )}

      {extras && (
        <extras.AboutPicker open={pickingAbout} mobile={mobile} about={about} place={place ?? null} linked={linkedBook} onClose={closeAbout} />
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
