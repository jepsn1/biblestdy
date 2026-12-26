import { useTranslation } from "react-i18next";
import type { Anchor, Chapter, Note, Highlight, HighlightColor, Annotation, AnnotationMark, Verse, WordPos } from "@biblestdy/shared";
import {
  buildAnchor,
  DEFAULT_HIGHLIGHT_COLOR,
  HIGHLIGHT_COLORS,
  words,
} from "@biblestdy/shared";
import { BookCopy, Copy, Eraser, FileText, Link2, PenLine, X } from "lucide-react";
import { flushSync } from "react-dom";
import { Fragment, lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { authClient } from "~/lib/auth-client";
import { bookLocale } from "~/lib/book-name";
import type { ReaderTool } from "./tool-palette";
import { announceCopied, notifyCopyFailed, notifyCopyLimit } from "~/lib/notify";
import { showVerses } from "~/lib/print-limit";
import { singleKeyOff } from "~/lib/shortcuts";
import { modKey } from "~/components/hint";
import { Button } from "~/components/ui/button";
import { ScrollArea } from "~/components/ui/scroll-area";
import { preloadWhenIdle, useLazyModule } from "~/lib/lazy-module";
import { cn, focusField, focusRing } from "~/lib/utils";
import { MARGIN_MAX, marginSheet } from "./margin-sheet-loader";
import { anchorReferenceLabel, canCopy, formatCopy } from "./copy-attribution";
import { NOTE_INK, NOTE_INK_TEXT, NOTE_INK_TEXT_ACTIVE, NOTE_INK_WASH } from "./highlight-colors";
import { inFlowInkKey, lineOf, menuTop, type Rect } from "./ink-geometry";
import { useReflow } from "./use-measure";
import {
  ActionMenu,
  ActionMenuColors,
  ActionMenuItem,
  ActionMenuMarks,
  ActionMenuSeparator,
  AnchoredPanel,
  type VirtualAnchor,
} from "./selection-menu";
import { verseMarkers, verseNoteLabel, type NoteMark, type VerseMarker } from "./note-marks";
import { coverInto, spanSize } from "./mark-coverage";
import type { SpotRange } from "./spotlight";
import { inAnchor } from "./held-selection";
import { LONG_PRESS_MS } from "./selection-geometry";
import type { SelectionHandlesApi } from "./selection-handles";
import { SELECTION_UI_ATTR } from "./selection-ui";
import { announce } from "~/lib/announce";
import { lightTap } from "~/lib/native-touch";
import { linkedHint as sayLinked } from "./linked-hint";
import { anchorOf, eraseClick, notesAtWord, notesInStroke, wordClick, type NoteAtWord } from "./word-click";
import { HIGHLIGHT_SWATCH } from "./highlight-colors";
import { TAP_MAX_MS, TAP_SLOP_PX, isTap, lastScroll, movePress, startPress, watchScroll, type Press } from "./tap-rule";
import { NOTE_OPENER } from "./note-panel";
import { noteEditor } from "./note-editor-loader";
import { compareDialog } from "./compare-loader";
import { noteCompareFocus, noteCompareSelection } from "./compare-target";
import { openCompare } from "./dialog-events";
import { layoutChapter, openingLabel, sliceBlocks, type VerseSpan, type WordPiece } from "./chapter-layout";
import {
  extendByVerse,
  extendByWord,
  type KeySel,
  stepVerse,
  type VerseIndex,
  VERSE_FOCUS,
  verseSel,
} from "./keyboard-selection";
import type { NoteList } from "./paginated-chapter";
import type { Place } from "./reading-place";
import { notePreview, noteTitle } from "../notes/note-list";
import { wordEnds, wordRects } from "./word-rects";

function isColor(value: unknown): value is HighlightColor {
  return (HIGHLIGHT_COLORS as readonly unknown[]).includes(value);
}

/** What the action menu is open for. */
type MenuState =
  /** A fresh word selection (drag on desktop, tap + handles on phones). */
  | { kind: "selection"; anchor: Anchor }
  /** An existing highlight, opened from the word at `at`; `notes`: linked
   * there too — an "Open note: X" row each, on top (#212). */
  | { kind: "highlight"; highlight: Highlight; at: WordPos; notes: NoteAtWord[] }
  /** The margin sheet: a margin note read, or written (`id`: that row's, a
   * plain mark's too; none: a new one on `anchor`). */
  | { kind: "margin"; anchor: Anchor; id?: string; at: WordPos; highlightId?: string; notes: NoteAtWord[]; writing: boolean }
  /** A plain pen mark (no text), opened from the word at `at`. */
  | { kind: "mark"; annotation: Annotation; at: WordPos; notes: NoteAtWord[] }
  /** Words several notes link: pick one (#212). */
  | { kind: "notes"; notes: NoteAtWord[]; at: WordPos; words: Anchor }
  /** Picking an existing note to anchor to the selection too. */
  | { kind: "attach"; anchor: Anchor }
  /** Compare translations is open for it (#167): no menu, but the
   * selection stays — every close of the dialog comes back to it. */
  | { kind: "compare"; anchor: Anchor }
  | null;

// Marked spans carry no inline decoration — AnnotationMarks draws a hand-drawn
// ink loop around [data-annotation-anchor] spans plus the placed box + arrow.

/** Annotations and notes (markdown docs) share the anchor pipeline; note ids
 * are namespaced "note:<id>" so clicks/marks can tell them apart. */
type AnchorRef = { id: string };
type WordSeg = { annotation: AnchorRef | null; words: WordPiece[] };

/** Split a verse piece's words into runs of the same anchored mark (null = unmarked). */
function groupByAnnotation(
  verse: number,
  pieces: WordPiece[],
  annotationCoverage: Map<string, AnchorRef>,
): WordSeg[] {
  const segs: WordSeg[] = [];
  for (const w of pieces) {
    const annotation = annotationCoverage.get(`${verse}:${w.i}`) ?? null;
    const last = segs[segs.length - 1];
    if (last && (last.annotation?.id ?? null) === (annotation?.id ?? null)) last.words.push(w);
    else segs.push({ annotation, words: [w] });
  }
  return segs;
}

/** DOMRect fields are prototype getters — spread/JSON see nothing. */
const plain = (r: DOMRect): Rect => ({ left: r.left, top: r.top, right: r.right, bottom: r.bottom });

const EMPTY_RECT = { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0, x: 0, y: 0 };

/** Handles, loupe and pill: phones only, right after the first paint. */
const SelectionHandles = lazy(async () => ({ default: (await import("./selection-handles")).SelectionHandles }));
const SelectionPill = lazy(async () => ({ default: (await import("./selection-handles")).SelectionPill }));

export function ChapterText({
  chapter,
  translationAbbreviation,
  language,
  heading,
  headingLevel = 1,
  bookName,
  highlights,
  annotations,
  noteMarks,
  allNotes,
  activeAnnotationId,
  spot = null,
  flash = null,
  onAddHighlight,
  onRecolorHighlight,
  onRemoveHighlight,
  onAddAnnotation,
  onEditAnnotation,
  onMarkAnnotation,
  onRemoveAnnotation,
  onContinueAsNote,
  onAddNote,
  onAttachNote,
  onOpenNote,
  onFocusAnnotation,
  tool,
  onSelectionChange,
  rovingVerse,
  onRovingVerseChange,
  inlineAnnotations = false,
  firstUseHint = false,
  onDismissHint,
  mobile = false,
  verses: span,
}: {
  chapter: Chapter;
  /** Shown in the reference line of copied text, e.g. "(NIV)". */
  translationAbbreviation: string;
  /** The translation's language (BCP 47): Scripture is voiced in it, not in
   * the UI's (WCAG 3.1.2) — Danish text under the English UI. */
  language: string;
  /** "John 3": the chapter's (screen-reader) heading. */
  heading: string;
  /** 2 for a chapter running on under another (the spill): one h1 a page.
   * Its passage headings step down with it. */
  headingLevel?: 1 | 2;
  /** "John": printed above a book's first chapter, like a Bible. */
  bookName: string;
  highlights: Highlight[];
  annotations: Annotation[];
  noteMarks: NoteMark[];
  /** Every note of the user — the attach-an-existing-note picker. */
  allNotes: Note[];
  activeAnnotationId: string | null;
  /** The spotlit reference's verses (#210): lit whole while every other
   * word steps down to the muted ink. */
  spot?: SpotRange | null;
  /** Verses a jump or "Read here" landed on: tinted until the spotlight
   * ends (#190). Rendered, not a DOM class: re-renders would drop it. */
  flash?: { start: number; end: number } | null;
  /** Resolves to the new highlight (undefined if saving failed). */
  onAddHighlight: (anchor: Anchor, color: HighlightColor) => Promise<Highlight | undefined> | void;
  onRecolorHighlight: (id: string, color: HighlightColor) => void;
  onRemoveHighlight: (id: string) => void;
  /** text null = a plain pen mark in `mark` style. */
  onAddAnnotation: (anchor: Anchor, text: string | null, mark?: AnnotationMark) => void;
  onEditAnnotation: (id: string, text: string | null) => void;
  /** Circle or line for a several-word annotation. */
  onMarkAnnotation?: (id: string, mark: AnnotationMark) => void;
  onRemoveAnnotation: (id: string) => void;
  /** Past the margin's 500 characters: a new note with the verse and the
   * text. True once it is there. */
  onContinueAsNote: (anchor: Anchor, text: string) => Promise<boolean>;
  onAddNote: (anchor: Anchor) => void;
  onAttachNote: (noteId: string, anchor: Anchor) => void;
  /** `at`: the word the note was opened from — the reader keeps it in view (#203). */
  onOpenNote: (id: string, at?: Place, list?: NoteList) => void;
  onFocusAnnotation: (id: string | null) => void;
  /** Desktop tool palette: a tool acts on each selection directly (no menu). */
  tool?: ReaderTool;
  /** The live selection (wash painted by HighlightMarks, behind the text). */
  onSelectionChange: (anchor: Anchor | null) => void;
  /** The verse Tab lands on (#65): kept on the current page by the reader;
   * null = the chapter's first verse. */
  rovingVerse: number | null;
  onRovingVerseChange: (verse: number) => void;
  /** No margin lanes (phones with boxes on, narrow desktop panes): each
   * annotation prints as a line under its verse — in the flow, never over
   * the text (#63). */
  inlineAnnotations?: boolean;
  /** "Select words to highlight…" under the heading until first use (#63). */
  firstUseHint?: boolean;
  onDismissHint?: () => void;
  /** Phone (#13): native selection is disabled — tapping a word selects it
   * with two drag handles to stretch the span; the menu waits (#206). Note
   * marks show as a small marker after the verse number (#63). */
  mobile?: boolean;
  /** Only these verses: chapters run on across pages — the end of one page
   * carries the next chapter's opening, and that chapter then goes on from
   * where it left off (sliceBlocks). Absent = the whole chapter. */
  verses?: VerseSpan;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [menu, setMenu] = useState<MenuState>(null);
  // The menu offers Create note: have the editor chunk on its way (M8)
  // …and Compare translations (#167)
  useEffect(() => {
    if (!menu) return;
    noteEditor.preload();
    compareDialog.preload();
  }, [menu]);
  // Tap-selection (mobile): a = the end fixed at tap, b = the dragged end.
  // Either handle may drag either end; buildAnchor normalizes the order.
  const [touchSel, setTouchSel] = useState<{ a: WordPos; b: WordPos } | null>(null);
  /** Phone (#206): the tap-selection is held — handles up, no menu yet. */
  const [held, setHeld] = useState(false);
  const [draft, setDraft] = useState("");
  /** What was pasted past the limit: "Continue as a note" takes it along. */
  const [cut, setCut] = useState("");
  const draftRef = useRef<HTMLTextAreaElement>(null);
  const { t, i18n } = useTranslation();
  const locale = bookLocale(i18n.language);
  const margin = menu?.kind === "margin" ? menu : null;
  const marginRow = margin?.id ? annotations.find((a) => a.id === margin.id) : undefined;
  const marginRef = margin ? t("margin.heading", { ref: anchorReferenceLabel(margin.anchor, locale) }) : "";
  const sheet = useLazyModule(marginSheet, !!margin).value;
  const anyMarks = annotations.length > 0;
  useEffect(() => (anyMarks ? preloadWhenIdle(marginSheet) : undefined), [anyMarks]);
  const Heading = headingLevel === 1 ? "h1" : "h2";
  const Section = headingLevel === 1 ? "h2" : "h3";
  const { data: session } = authClient.useSession();
  const defaultColor: HighlightColor = isColor(session?.user.defaultHighlightColor)
    ? session.user.defaultHighlightColor
    : DEFAULT_HIGHLIGHT_COLOR;
  const passage = { translationId: chapter.translationId, book: chapter.book, chapter: chapter.chapter };

  // Marks and highlights may overlap/nest (a circled or re-marked word inside
  // a larger span) — cover smallest span first so the most specific one wins
  // clicks + wash. Rendering measures each mark's own word range regardless.
  const hlCoverage = new Map<string, Highlight>();
  coverInto(
    hlCoverage,
    chapter.verses,
    [...highlights].sort((a, b) => spanSize(a) - spanSize(b)).map((h) => ({ ...h, value: h })),
  );
  const annotationCoverage = new Map<string, AnchorRef>();
  coverInto(
    annotationCoverage,
    chapter.verses,
    [
      ...annotations.map((n) => ({ ...n, value: { id: n.id } })),
      // Per-anchor identity — a note anchored twice here is two distinct marks.
      // Verse-level marks (#159) own no words: only their chip opens them.
      ...noteMarks
        .filter((m) => !m.verseLevel)
        .map((m) => ({ ...m, value: { id: `note:${m.noteId}:${m.id}` } })),
    ].sort((a, b) => spanSize(a) - spanSize(b)),
  );

  // Click layers (#212): the reader's own ink apart from the note links, so
  // a link never hides the mark under it (or over it)
  const inkCoverage = new Map<string, Annotation>();
  coverInto(
    inkCoverage,
    chapter.verses,
    [...annotations].sort((a, b) => spanSize(a) - spanSize(b)).map((a) => ({ ...a, value: a })),
  );
  const layersAt = (pos: WordPos) => ({
    annotation: inkCoverage.get(`${pos.verse}:${pos.word}`) ?? null,
    highlight: hlCoverage.get(`${pos.verse}:${pos.word}`) ?? null,
    notes: notesAtWord(noteMarks, pos),
  });

  // The selection as an anchor (normalized: either end may pass the other)
  const selAnchor = useMemo(
    () => (touchSel ? buildAnchor(passage, touchSel.a, touchSel.b) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- passage is derived from chapter
    [touchSel, chapter.translationId, chapter.book, chapter.chapter],
  );
  useEffect(() => onSelectionChange(selAnchor), [selAnchor, onSelectionChange]);
  const holding = !!mobile && held && !!touchSel && !menu;
  /** "Selected: John 3:16. Highlight, Note, More, Close." (polite, on a tap-select) */
  const [said, setSaid] = useState("");
  // Any other way the selection goes or its menu comes ends the hold
  useEffect(() => {
    if (held && (!touchSel || menu)) {
      setHeld(false);
      setSaid("");
    }
  }, [held, touchSel, menu]);
  // A tap on plain text outside it, or Esc, lets a held selection go —
  // scrolling keeps it (#206). Capture: read before the tap's own handler
  // (a tap on another word re-selects there, in onWordClick)
  useEffect(() => {
    if (!holding) return;
    const drop = () => setTouchSel(null);
    const onClick = (e: MouseEvent) => {
      const el = e.target as Element | null;
      if (el?.closest?.(`[${SELECTION_UI_ATTR}]`)) return;
      const word = el?.closest?.("[data-word]");
      if (!(word && rootRef.current?.contains(word))) drop();
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && drop();
    document.addEventListener("click", onClick, true);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("keydown", onKey);
    };
  }, [holding]);
  /** A handle (or a long press) is stretching the selection. */
  const [dragging, setDragging] = useState(false);
  const handles = useRef<SelectionHandlesApi>(null);
  /** Phones: the scrolled box around the text, outside its type (the pill's place). */
  const [region, setRegion] = useState<HTMLElement | null>(null);
  useEffect(() => setRegion(rootRef.current?.closest<HTMLElement>("[data-chapter-region]") ?? null), [mobile]);
  // What the palette's / translation sheet's Compare acts on (#167)
  const compareKey = `${chapter.translationId}/${chapter.book}.${chapter.chapter}`;
  useEffect(() => {
    noteCompareSelection(compareKey, selAnchor);
    return () => noteCompareSelection(compareKey, null);
  }, [compareKey, selAnchor]);

  // Keyboard study (#65): verse cursor + word-snapped selection (touchSel)
  const spanFrom = span?.from ?? null;
  const spanTo = span?.to ?? null;
  const verseIdx = useMemo<VerseIndex>(() => {
    // Only the verses shown here: ↑/↓ never step onto one that isn't
    const shown = chapter.verses.filter(
      (v) => (spanFrom === null || v.verse >= spanFrom) && (spanTo === null || v.verse <= spanTo),
    );
    return {
      order: shown.map((v) => v.verse),
      words: new Map(shown.map((v) => [v.verse, words(v.text).length])),
    };
  }, [chapter, spanFrom, spanTo]);
  // The print limit counts what this block shows (lib/print-limit)
  useEffect(() => showVerses(verseIdx.order.length), [verseIdx]);
  const tabVerse =
    rovingVerse !== null && verseIdx.words.has(rovingVerse) ? rovingVerse : verseIdx.order[0];
  /** Verse whose number has keyboard focus (focus-visible): its words get a
   * quiet underline, so it is clear what h/n/m/c act on. */
  const [focusedVerse, setFocusedVerse] = useState<number | null>(null);
  useEffect(() => {
    if (focusedVerse === null || !verseIdx.words.has(focusedVerse)) {
      noteCompareFocus(compareKey, null);
      return;
    }
    const sel = verseSel(verseIdx, focusedVerse);
    noteCompareFocus(compareKey, buildAnchor(passage, sel.a, sel.b));
    return () => noteCompareFocus(compareKey, null);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- passage is derived from chapter
  }, [compareKey, focusedVerse, verseIdx]);

  /** Where the selection starts and ends now (viewport px), for the pill. */
  const selectionEnds = () => {
    const start = selAnchor && wordEl(selAnchor.startVerse, selAnchor.startWord);
    const end = selAnchor && wordEl(selAnchor.endVerse, selAnchor.endWord);
    const first = start && wordEnds(start)?.first;
    const last = end && wordEnds(end)?.last;
    return first && last ? { start: first, end: last } : null;
  };

  // Whole touched verses stay lit (#210): never a muted tail inside one
  // ("should | not perish"); the bracket shows a selection's exact words
  const spotlight = spot != null;

  /** Desktop drag: start word, last word reached (pointer events can outrun renders), touch origin. */
  const dragSel = useRef<{ start: WordPos; last: WordPos; moved: boolean; x: number; y: number } | null>(null);
  /** The pointer press under way (#195): a touch counts as a tap on the
   * words only when it passes the tap rule (tap-rule.ts). */
  const press = useRef<(Press & { mouse: boolean }) | null>(null);
  useEffect(() => watchScroll(), []);

  /** Where focus was when a menu opened (inside the text, e.g. #65's verse
   * focus) — a keyboard close returns there, else to the text itself. */
  const opener = useRef<HTMLElement | null>(null);
  const hadMenu = useRef(false);
  if (!!menu !== hadMenu.current) {
    hadMenu.current = !!menu;
    if (menu && typeof document !== "undefined") {
      const active = document.activeElement as HTMLElement | null;
      opener.current = active && rootRef.current?.closest("#chapter-text")?.contains(active) ? active : null;
    }
  }

  /** A menu item that opens a follow-up (Annotate → composer) parks it
   * here: the menu's own close then hands over instead of clearing. */
  const nextMenu = useRef<MenuState>(null);
  useEffect(() => {
    if (menu?.kind === "attach" || menu?.kind === "compare") nextMenu.current = null;
  }, [menu]);

  /** Menu gone → its selection goes too (unless a new drag already started). */
  function closeMenu(keyboard = false) {
    if (nextMenu.current) {
      setMenu(nextMenu.current);
      nextMenu.current = null;
      return;
    }
    // Back to the chip, also when the list was opened again from a note
    const from =
      menu?.kind === "notes" ? `[data-marker-verse="${menu.at.verse}"]` : menu?.kind === "margin" && !menu.writing && menu.id ? `[data-open-mark="${menu.id}"]` : null;
    if (mobile && from) rootRef.current?.querySelector<HTMLElement>(from)?.focus({ preventScroll: true });
    setMenu(null);
    if (!dragSel.current) setTouchSel(null);
    if (keyboard) {
      const target =
        opener.current ?? rootRef.current?.closest<HTMLElement>("#chapter-text") ?? null;
      // preventScroll: the paged sheet is overflow-clipped, a scroll would shift it
      requestAnimationFrame(() => target?.focus({ preventScroll: true }));
    }
  }

  const chapterKey = `${chapter.translationId}/${chapter.book}.${chapter.chapter}`;
  useEffect(() => {
    setMenu(null);
    setTouchSel(null);
  }, [chapterKey]);

  function wordEl(verse: number, word: number) {
    return rootRef.current?.querySelector<HTMLElement>(`[data-verse="${verse}"][data-word="${word}"]`);
  }

  /** What the keys act on: the selection, else the whole cursor verse. */
  function keyTarget(cursor: number): Anchor {
    const sel = touchSel ?? verseSel(verseIdx, cursor);
    return buildAnchor(passage, sel.a, sel.b);
  }

  /** Move the verse cursor (the reader turns to its page on focus). */
  function focusVerse(verse: number) {
    onRovingVerseChange(verse);
    rootRef.current
      ?.querySelector<HTMLElement>(`[${VERSE_FOCUS}="${verse}"]`)
      ?.focus({ preventScroll: true });
  }

  /** Enter / menu key on a verse: the selection's menu; without one, the
   * verse's highlight (if it has one), else the whole verse selected. */
  function openMenuFor(cursor: number) {
    if (touchSel) {
      setMenu({ kind: "selection", anchor: buildAnchor(passage, touchSel.a, touchSel.b) });
      return;
    }
    const count = verseIdx.words.get(cursor) ?? 0;
    for (let w = 0; w < count; w++) {
      const hit = hlCoverage.get(`${cursor}:${w}`);
      if (hit) {
        const at = { verse: cursor, word: w };
        setMenu({ kind: "highlight", highlight: hit, at, notes: notesAtWord(noteMarks, at) });
        return;
      }
    }
    selectVerse(cursor, false);
  }

  /** The whole verse, exactly as if its words were dragged over: the wash +
   * the selection menu — or, with a palette tool on, that tool applied to it
   * (tool-first, like a drag). Verse number click/tap, and Enter. */
  function selectVerse(verse: number, withTool = true) {
    const sel = verseSel(verseIdx, verse);
    const anchor = buildAnchor(passage, sel.a, sel.b);
    if (withTool && activeTool) {
      applyTool(activeTool, anchor);
      return;
    }
    setTouchSel(sel);
    setMenu({ kind: "selection", anchor });
  }

  /** Compare translations for an anchor (#167): the dialog opens, the
   * selection (if any) stays, and every close brings focus back to its
   * first verse — the menu that opened it is gone by then. */
  function startCompare(anchor: Anchor) {
    const compare = { kind: "compare" as const, anchor };
    nextMenu.current = compare; // the menu's own close hands over
    setMenu(compare);
    openCompare({
      anchor,
      returnTo: () => {
        setMenu((m) => (m?.kind === "compare" ? null : m));
        requestAnimationFrame(() => focusVerse(anchor.startVerse));
      },
    });
  }

  /** h / n / m / c / p on an anchor — from a focused verse or its open menu. */
  function keyAction(key: string, anchor: Anchor, highlight: Highlight | null): boolean {
    if (key === "h" && !highlight) {
      const exists = highlights.some(
        (h) =>
          h.startVerse === anchor.startVerse &&
          h.startWord === anchor.startWord &&
          h.endVerse === anchor.endVerse &&
          h.endWord === anchor.endWord,
      );
      if (!exists) addHighlight(anchor, defaultColor);
    } else if (key === "n") onAddNote(anchor);
    else if (key === "m" && !highlight) {
      startWriting(anchor);
      // The wash stays on the words being annotated
      setTouchSel((sel) => sel ?? { a: { verse: anchor.startVerse, word: anchor.startWord }, b: { verse: anchor.endVerse, word: anchor.endWord } });
      return true;
    } else if (key === "c") void copyAnchorText(anchor, true);
    else if (key === "p") startCompare(anchor);
    else return false;
    return true;
  }

  /** Keys on a focused verse number (and h/n/m/c inside its action menu). */
  function onTextKey(e: KeyboardEvent) {
    if (e.defaultPrevented || e.isComposing || e.altKey || e.ctrlKey || e.metaKey) return;
    const target = e.target as HTMLElement | null;
    const m = menuRef.current;
    // Shortcut letters inside the open action menu act like its items
    if (m && (m.kind === "selection" || m.kind === "highlight") && target?.closest(`[${SELECTION_UI_ATTR}]`)) {
      if (e.shiftKey || singleKeyOff(e)) return; // off (#145): the menu's own typeahead
      const anchor = m.kind === "highlight" ? m.highlight : m.anchor;
      const willCompose = e.key === "m" && m.kind === "selection";
      // p hands the menu over to the dialog (its close keeps the selection)
      if (keyAction(e.key, anchor, m.kind === "highlight" ? m.highlight : null)) {
        e.preventDefault();
        e.stopPropagation(); // no typeahead in the menu
        if (!willCompose) closeMenu(true);
      }
      return;
    }
    const verseEl = target?.closest<HTMLElement>(`[${VERSE_FOCUS}]`);
    if (!verseEl || !rootRef.current?.contains(verseEl) || m) return;
    const cursor = Number(verseEl.getAttribute(VERSE_FOCUS));
    const handled = (): void => e.preventDefault(); // global keys see defaultPrevented
    const step = (dir: -1 | 1, by: "word" | "verse") => {
      const next: KeySel =
        by === "word" ? extendByWord(verseIdx, touchSel, cursor, dir) : extendByVerse(verseIdx, touchSel, cursor, dir);
      setTouchSel(next);
      if (next.b.verse !== cursor) focusVerse(next.b.verse);
    };
    switch (e.key) {
      case "ArrowUp":
      case "ArrowDown": {
        const dir = e.key === "ArrowUp" ? -1 : 1;
        if (e.shiftKey) step(dir, "verse");
        else {
          setTouchSel(null);
          focusVerse(stepVerse(verseIdx, cursor, dir));
        }
        return handled();
      }
      case "ArrowLeft":
      case "ArrowRight":
        if (!e.shiftKey) return; // plain ←/→ still turn the page
        step(e.key === "ArrowLeft" ? -1 : 1, "word");
        return handled();
      case "Enter":
      case " ":
      case "ContextMenu":
        openMenuFor(cursor);
        return handled();
      case "F10":
        if (!e.shiftKey) return;
        openMenuFor(cursor);
        return handled();
      case "Escape":
        if (!touchSel) return;
        setTouchSel(null);
        return handled();
      default:
        if (e.shiftKey || singleKeyOff(e)) return;
        if (keyAction(e.key, keyTarget(cursor), null)) {
          if (e.key !== "m" && e.key !== "p") setTouchSel(null);
          handled();
        }
    }
  }
  const onTextKeyRef = useRef(onTextKey);
  onTextKeyRef.current = onTextKey;
  const onRovingRef = useRef(onRovingVerseChange);
  onRovingRef.current = onRovingVerseChange;

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const onKey = (e: KeyboardEvent) => onTextKeyRef.current(e);
    // Capture: the menu's own typeahead must not see its shortcut letters
    document.addEventListener("keydown", onKey, true);
    // The context-menu key also fires contextmenu: no native menu on a verse
    const onContext = (e: MouseEvent) => {
      if ((e.target as HTMLElement | null)?.closest?.(`[${VERSE_FOCUS}]`)) e.preventDefault();
    };
    root.addEventListener("contextmenu", onContext);
    const onFocusIn = (e: FocusEvent) => {
      const el = (e.target as HTMLElement).closest?.<HTMLElement>(`[${VERSE_FOCUS}]`);
      setFocusedVerse(el && el.matches(":focus-visible") ? Number(el.getAttribute(VERSE_FOCUS)) : null);
      // Focus arriving any way (focus return, F6) makes that verse the Tab stop
      if (el) onRovingRef.current(Number(el.getAttribute(VERSE_FOCUS)));
    };
    // Focus leaving the text (not into its menu) drops a keyboard selection
    const onFocusOut = (e: FocusEvent) => {
      const next = e.relatedTarget as HTMLElement | null;
      if (next && root.contains(next)) return;
      setFocusedVerse(null);
      if (menuRef.current || dragSel.current) return;
      if (next?.closest(`[${SELECTION_UI_ATTR}]`) || (next && root.closest("#chapter-text")?.contains(next)))
        return;
      setTouchSel(null);
    };
    root.addEventListener("focusin", onFocusIn);
    root.addEventListener("focusout", onFocusOut);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      root.removeEventListener("contextmenu", onContext);
      root.removeEventListener("focusin", onFocusIn);
      root.removeEventListener("focusout", onFocusOut);
    };
  }, []);

  /** Word rects of an anchor (layout + transform aware, viewport px). */
  function anchorRects(a: Anchor): Rect[] {
    const out: Rect[] = [];
    for (let v = a.startVerse; v <= a.endVerse; v++) {
      const els = rootRef.current?.querySelectorAll<HTMLElement>(`[data-verse="${v}"][data-word]`) ?? [];
      for (const el of els) {
        const w = Number(el.dataset.word);
        if ((v === a.startVerse && w < a.startWord) || (v === a.endVerse && w > a.endWord)) continue;
        out.push(...wordRects(el));
      }
    }
    return out;
  }

  /** The menu's anchor: the selected line the menu belongs to — the end
   * word's line for a selection, the tapped word's line for a highlight.
   * Read live, so the menu follows handle drags and reflow. */
  const menuRef = useRef(menu);
  menuRef.current = menu;
  const virtualAnchor = useMemo<VirtualAnchor>(
    () => ({
      getBoundingClientRect: () => {
        const m = menuRef.current;
        if (!m) return DOMRect.fromRect(EMPTY_RECT);
        const anchor =
          m.kind === "highlight"
            ? m.highlight
            : m.kind === "mark"
              ? m.annotation
              : m.kind === "notes"
                ? m.words
                : m.anchor;
        const at =
          m.kind === "highlight" || m.kind === "mark" || m.kind === "notes" || m.kind === "margin"
            ? m.at
            : { verse: anchor.endVerse, word: anchor.endWord };
        const el = wordEl(at.verse, at.word);
        if (!el) return DOMRect.fromRect(EMPTY_RECT);
        const rects = anchorRects(anchor);
        const line = lineOf(rects, wordEnds(el)?.last ?? plain(el.getBoundingClientRect()));
        const top = menuTop(rects, line, window.innerHeight);
        return new DOMRect(line.left, top, line.right - line.left, line.bottom - top);
      },
    }),
    [],
  );

  // Phone: the drawer covers the lower screen — scroll the selection above it.
  // Not for a verse's notes or a margin note opened to read: the page stays
  const menuOpen = menu !== null && menu.kind !== "notes" && !(menu.kind === "margin" && !menu.writing);
  useEffect(() => {
    if (!mobile || !menuOpen) return;
    const timer = window.setTimeout(() => {
      const drawer = document.querySelector(`[data-slot="drawer-popup"][${SELECTION_UI_ATTR}]`);
      const vp = rootRef.current?.closest<HTMLElement>('[data-slot="scroll-area-viewport"]');
      if (!drawer || !vp) return;
      const covered = virtualAnchor.getBoundingClientRect().bottom + 12 - drawer.getBoundingClientRect().top;
      if (covered > 0) vp.scrollBy({ top: covered, behavior: "smooth" });
    }, 360);
    return () => window.clearTimeout(timer);
  }, [mobile, menuOpen, virtualAnchor]);

  // Copy (⌘C / Ctrl+C) while a selection's menu is up: native selection is
  // off, so the browser has nothing to copy — supply the selected words plus
  // reference + copyright line (#27). Selection itself is untouched.
  const copyAnchor =
    menu?.kind === "selection" || menu?.kind === "attach"
      ? menu.anchor
      : menu?.kind === "highlight"
        ? menu.highlight
        : !menu && focusedVerse !== null
          ? keyTarget(focusedVerse)
          : null;
  useEffect(() => {
    if (!copyAnchor) return;
    const onCopy = (e: ClipboardEvent) => {
      // A real text selection elsewhere (e.g. an input) keeps native copy
      const native = window.getSelection();
      if (native && !native.isCollapsed) return;
      if (!e.clipboardData) return;
      if (!canCopy(chapter, copyAnchor)) {
        e.preventDefault(); // nothing leaves: say why instead
        notifyCopyLimit();
        return;
      }
      const { text, html } = formatCopy(chapter, copyAnchor, translationAbbreviation, locale);
      e.clipboardData.setData("text/plain", text);
      e.clipboardData.setData("text/html", html);
      e.preventDefault();
    };
    document.addEventListener("copy", onCopy);
    return () => document.removeEventListener("copy", onCopy);
  }, [copyAnchor, chapter, translationAbbreviation, locale]);

  /** Copies; true when it worked. The menu's Copy then reads "Copied ✓"
   * (panel C5); a key press (`shown`) says it in the notice place. */
  async function copyAnchorText(anchor: Anchor, shown = false): Promise<boolean> {
    if (!canCopy(chapter, anchor)) {
      notifyCopyLimit();
      return false;
    }
    const { text, html } = formatCopy(chapter, anchor, translationAbbreviation, locale);
    try {
      await navigator.clipboard.write([
        new ClipboardItem({
          "text/plain": new Blob([text], { type: "text/plain" }),
          "text/html": new Blob([html], { type: "text/html" }),
        }),
      ]);
    } catch {
      // No ClipboardItem/rich write (older webviews) — plain text still carries the citation
      try {
        await navigator.clipboard.writeText(text);
      } catch (e) {
        notifyCopyFailed(e);
        return false;
      }
    }
    announceCopied(anchorReferenceLabel(anchor, locale), translationAbbreviation, { show: shown });
    return true;
  }

  function wordPosOf(target: EventTarget | null): WordPos | null {
    const el = (target as HTMLElement | null)?.closest?.<HTMLElement>("[data-verse][data-word]");
    if (!el || !rootRef.current?.contains(el)) return null;
    return { verse: Number(el.dataset.verse), word: Number(el.dataset.word) };
  }

  /** A tool from the palette is on: selections get it straight away. */
  const activeTool = !mobile && tool && tool.kind !== "select" ? tool : null;

  function applyTool(t: ReaderTool, anchor: Anchor) {
    const at = (v: number, w: number) => v * 100000 + w;
    const overlaps = (x: Anchor) =>
      at(x.startVerse, x.startWord) <= at(anchor.endVerse, anchor.endWord) &&
      at(anchor.startVerse, anchor.startWord) <= at(x.endVerse, x.endWord);
    if (t.kind === "annotate" && t.pen !== "text") {
      // A plain pen mark: drawn at once, no popup (text can come later)
      setTouchSel(null);
      onAddAnnotation(anchor, null, t.pen);
      return;
    }
    if (t.kind === "annotate") {
      // The composer, wash kept on the words. After the stroke's own click
      // (fired on the words' common parent) — else it reads as an outside press
      window.setTimeout(() => keyAction("m", anchor, null), 0);
      return;
    }
    setTouchSel(null);
    if (t.kind === "highlight") {
      const same = highlights.find(
        (h) =>
          h.startVerse === anchor.startVerse &&
          h.startWord === anchor.startWord &&
          h.endVerse === anchor.endVerse &&
          h.endWord === anchor.endWord,
      );
      if (!same) addHighlight(anchor, t.color);
      else if (same.color !== t.color) onRecolorHighlight(same.id, t.color);
    } else if (t.kind === "note") onAddNote(anchor);
    else if (t.kind === "erase") {
      // Highlights and annotations the stroke touches (notes are never erased)
      const hs = highlights.filter(overlaps);
      const as = annotations.filter(overlaps);
      for (const h of hs) onRemoveHighlight(h.id);
      for (const a of as) onRemoveAnnotation(a.id);
      if (hs.length + as.length === 0) linkedHint(notesInStroke(noteMarks, anchor));
    }
  }

  /** Phone: a long press selects the word, whatever ink it carries, and the
   * same finger goes on to select more (iOS). A scroll or a lift calls it off. */
  const longPress = useRef(0);
  useEffect(() => () => window.clearTimeout(longPress.current), []);
  function armLongPress(event: React.PointerEvent) {
    window.clearTimeout(longPress.current);
    const pos = wordPosOf(event.target);
    if (!pos || activeTool || !event.isPrimary || event.pointerType === "mouse" || press.current?.onMoving) return;
    const { pointerId, clientX, clientY, timeStamp } = event;
    longPress.current = window.setTimeout(() => {
      if (lastScroll() > timeStamp) return;
      lightTap();
      nextMenu.current = null;
      setMenu(null);
      setTouchSel({ a: pos, b: pos });
      setHeld(true);
      handles.current?.press(pos, { pointerId, clientX, clientY });
    }, LONG_PRESS_MS);
  }
  // While the finger selects, it doesn't scroll. Listening from the start:
  // a browser that saw no such listener at touchstart never asks again.
  const draggingNow = useRef(false);
  useEffect(() => {
    const root = rootRef.current;
    if (!mobile || !root) return;
    const hold = (e: TouchEvent) => {
      if (draggingNow.current && e.cancelable) e.preventDefault();
    };
    root.addEventListener("touchmove", hold, { passive: false });
    return () => root.removeEventListener("touchmove", hold);
  }, [mobile]);

  /** Desktop drag-select: native selection is off everywhere (no half words
   * possible) — a mouse drag paints the same word-snapped wash the phone
   * handles do, and the release opens the menu. */
  function onPointerDown(event: React.PointerEvent) {
    press.current = { ...startPress(event.clientX, event.clientY, event.timeStamp, lastScroll()), mouse: event.pointerType === "mouse" };
    if (mobile) return armLongPress(event);
    if (event.button !== 0) return;
    const pos = wordPosOf(event.target);
    if (!pos) return;
    dragSel.current = { start: pos, last: pos, moved: false, x: event.clientX, y: event.clientY };
    // Instant feedback: the pressed word washes immediately. A no-drag
    // release discards it (see onPointerUp) — click semantics stay intact.
    if (!menuRef.current) setTouchSel({ a: pos, b: pos });
  }

  function onPointerMove(event: React.PointerEvent) {
    if (press.current) press.current = { ...press.current, ...movePress(press.current, event.clientX, event.clientY) };
    if (press.current && press.current.travel > TAP_SLOP_PX) window.clearTimeout(longPress.current);
    const drag = dragSel.current;
    if (!drag || event.buttons !== 1) return;
    const pos = wordPosOf(event.target);
    if (!pos) return;
    if (!drag.moved && pos.verse === drag.start.verse && pos.word === drag.start.word) return;
    // Touch (tablets, paged): a sideways flick is the page swipe's, not a selection
    if (!drag.moved && event.pointerType === "touch" && Math.abs(event.clientX - drag.x) > 1.5 * Math.abs(event.clientY - drag.y)) {
      dragSel.current = null;
      setTouchSel(null);
      return;
    }
    drag.last = pos;
    if (!drag.moved) setMenu(null); // a new selection replaces whatever was open
    drag.moved = true;
    setTouchSel({ a: drag.start, b: pos });
  }

  /** Release: a drag opens the selection menu; a mouse press without drag
   * is a click on the word. Pointer events, not click, for the mouse: the
   * words are not controls — keyboard selection is #65's verse focus.
   * Touch and pen wait for the click instead (onTap, #195). */
  function onPointerUp(event: React.PointerEvent) {
    window.clearTimeout(longPress.current);
    const drag = dragSel.current;
    dragSel.current = null;
    if (drag?.moved && activeTool) {
      applyTool(activeTool, buildAnchor(passage, drag.start, drag.last));
      return;
    }
    if (drag?.moved) {
      setTouchSel((sel) => {
        if (sel) setMenu({ kind: "selection", anchor: buildAnchor(passage, sel.a, sel.b) });
        return sel;
      });
      return;
    }
    if (drag && !menuRef.current) setTouchSel(null); // press without drag = a click
    if (event.button !== 0 || event.pointerType !== "mouse") return;
    const pos = wordPosOf(event.target);
    if (pos) onWordClick(event, pos);
  }

  /** A touch on the words (#195): only a deliberate tap acts. The browser
   * fires no click for a scroll, a swipe or the touch that stops a fling
   * (pointerup does fire for that one — it used to open notes mid-scroll);
   * the tap rule turns away slow drags and holds it still lets through. */
  function onTap(event: React.MouseEvent) {
    const p = press.current;
    press.current = null;
    if (p?.mouse || event.button !== 0) return; // the mouse acts on pointerup
    if (p && !isTap(p, event.clientX, event.clientY, event.timeStamp)) return;
    const pos = wordPosOf(event.target);
    // No press on the words just before: a VoiceOver/TalkBack double-tap
    // (or another virtual click) — straight to the menu, no pill (#206)
    const virtual = event.detail === 0 || !p || event.timeStamp - p.at > TAP_MAX_MS;
    if (pos) onWordClick(event, pos, virtual);
  }

  /** The eraser over a link alone (#212): links are never erased here —
   * say which note holds it (`t` is shadowed by the tool in the stroke). */
  function linkedHint(notes: NoteAtWord[]) {
    sayLinked(t, notes);
  }

  function onWordClick(event: React.MouseEvent, pos: WordPos, virtual = false) {
    const layers = layersAt(pos);
    if (activeTool) {
      // A click is a one-word stroke; the eraser takes what's under it
      event.stopPropagation();
      const hit = layers.highlight;
      if (activeTool.kind === "erase") {
        const erase = eraseClick(layers);
        if (erase.kind === "annotation") onRemoveAnnotation(erase.annotation.id);
        else if (erase.kind === "highlight") onRemoveHighlight(erase.highlight.id);
        else if (erase.kind === "hint") linkedHint(erase.notes);
      } else if (activeTool.kind === "highlight" && hit) {
        if (hit.color !== activeTool.color) onRecolorHighlight(hit.id, activeTool.color);
      } else applyTool(activeTool, buildAnchor(passage, pos, pos));
      return;
    }
    if (holding && selAnchor && inAnchor(selAnchor, pos)) {
      // Second tap on the selection: its drawer (an unadvertised shortcut)
      event.stopPropagation();
      setMenu({ kind: "selection", anchor: selAnchor });
      return;
    }
    if (holding) setTouchSel(null); // a tap anywhere else lets it go
    // The click map (C3): the reader's ink owns the word, with its notes as
    // rows; a link alone opens its note. Phones keep a whole-verse link's
    // words for tap-select — the verse's marker opens that note.
    const click = wordClick(layers, { verseLinksOpen: !mobile });
    if (click.kind === "openNote") {
      event.stopPropagation();
      onOpenNote(click.noteId, { verse: pos.verse, word: pos.word });
      return;
    }
    if (click.kind === "markMenu") {
      // A plain pen mark: its own small menu (style, add text, remove)
      event.stopPropagation();
      setTouchSel(null);
      setMenu({ kind: "mark", annotation: click.annotation, at: pos, notes: click.notes });
      return;
    }
    if (click.kind === "notes") {
      event.stopPropagation();
      setTouchSel(null);
      setMenu({ kind: "notes", notes: click.notes, at: pos, words: buildAnchor(passage, pos, pos) });
      return;
    }
    if (click.kind === "margin") {
      event.stopPropagation();
      // Desktop: its box in the margin, where there is one
      const box = !mobile && document.querySelector<HTMLElement>(`[data-margin-box="${click.annotation.id}"]`);
      if (box) box.click();
      else {
        const show = () => openMargin(click.annotation, { ...click, at: pos });
        // The mouse acts on pointerup: this press's own click would be an
        // outside press to the panel, and close it again
        if (event.type === "pointerup") window.addEventListener("click", show, { once: true });
        else show();
      }
      return;
    }
    if (click.kind === "highlightMenu") {
      event.stopPropagation();
      setTouchSel(null);
      setMenu({ kind: "highlight", highlight: click.highlight, at: pos, notes: click.notes });
      return;
    }
    if (!mobile) {
      closeMenu();
      return;
    }
    // Tap-select (#206): one word selected, handles stretch it, the menu
    // waits — it would cover the words being adjusted
    event.stopPropagation();
    nextMenu.current = null;
    const anchor = buildAnchor(passage, pos, pos);
    setTouchSel({ a: pos, b: pos });
    if (virtual) {
      setMenu({ kind: "selection", anchor });
      return;
    }
    setMenu(null);
    setHeld(true);
    setSaid(t("menu.selected", { ref: anchorReferenceLabel(anchor, locale) }));
  }

  /** The pill's Highlight (#206): the last-used colour at once. The mark is
   * the feedback (no toast, #257) — read out too; tap it to remove. */
  async function highlightNow(anchor: Anchor) {
    setTouchSel(null);
    const h = await onAddHighlight(anchor, defaultColor);
    if (h) announce(t("menu.highlighted"));
  }

  function addHighlight(anchor: Anchor, color: HighlightColor) {
    onAddHighlight(anchor, color);
    if (color !== defaultColor) void authClient.updateUser({ defaultHighlightColor: color });
  }

  // A margin note being written is never thrown away by leaving it (#261):
  // a tap on the text (a new selection replaces the composer), a swipe, a
  // chapter change — whatever closes it, what's written is saved. Only
  // Cancel or Esc discard it (they clear this first).
  const openCompose = useRef<{ anchor: Anchor; id?: string; text: string } | null>(null);
  useEffect(() => {
    if (menu?.kind === "margin" && menu.writing) {
      openCompose.current = { anchor: menu.anchor, id: menu.id, text: draft };
      return;
    }
    const left = openCompose.current;
    openCompose.current = null;
    if (!left) return;
    const text = left.text.trim() || null;
    const was = annotations.find((a) => a.id === left.id)?.text ?? null;
    if (text === was) return;
    if (left.id) onEditAnnotation(left.id, text);
    else onAddAnnotation(left.anchor, text);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- on leaving the composer
  }, [menu, draft]);
  /** Opens the field for `anchor` (`id`: text for that row). The focus is
   * given here, inside the tap: later, iOS keeps the keyboard down. */
  function startWriting(anchor: Anchor, id?: string, text = "") {
    const next = { kind: "margin" as const, anchor, id, at: { verse: anchor.endVerse, word: anchor.endWord }, notes: [], ...(margin?.id === id && margin), writing: true };
    flushSync(() => {
      setDraft(text);
      setCut("");
      setMenu(next);
    });
    const field = draftRef.current;
    field?.focus({ preventScroll: true });
    field?.setSelectionRange(text.length, text.length);
  }
  function editMargin() {
    if (marginRow) startWriting(marginRow, marginRow.id, marginRow.text ?? "");
  }
  /** Opens a margin note to read, from its text, its bracket or its words. */
  function openMargin(a: Annotation, hit?: { at: WordPos; highlight: Highlight | null; notes: NoteAtWord[] }) {
    setTouchSel(null);
    const stroke = { startVerse: a.startVerse, startWord: a.startWord, endVerse: a.endVerse, endWord: a.endWord };
    const lit = hit ? hit.highlight : highlights.find((h) => inAnchor(h, { verse: stroke.startVerse, word: stroke.startWord }) || inAnchor(a, { verse: h.startVerse, word: h.startWord }));
    setMenu({
      kind: "margin",
      anchor: a,
      id: a.id,
      at: hit?.at ?? { verse: a.endVerse, word: a.endWord },
      highlightId: lit?.id,
      notes: hit?.notes ?? notesInStroke(noteMarks, a),
      writing: false,
    });
  }
  /** No letter past the limit; of a paste (or dictation) the end is kept
   * for "Continue as a note". */
  function writeDraft(text: string) {
    if (text.length > MARGIN_MAX) {
      if (text.length - draft.length < 2) return;
      setCut(text.slice(MARGIN_MAX));
    }
    setDraft(text.slice(0, MARGIN_MAX));
  }
  /** Nothing is saved in the margin; the field stays until the note is there. */
  function asNote(text: string) {
    if (!margin) return;
    void onContinueAsNote(margin.anchor, text).then((done) => done && discardDraft(false));
  }
  // Screen off / app switch while writing one (#261): saved now, like a
  // note's text — not left in a box a locked phone may not keep
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden" && openCompose.current?.text.trim()) setMenu(null);
    };
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, []);
  /** Esc: what's written goes. */
  function discardDraft(keyboard: boolean) {
    openCompose.current = null;
    closeMenu(keyboard);
  }
  /** Cancel: too, and back to the text as it was. */
  function cancelDraft(keyboard: boolean) {
    if (!margin || !marginRow?.text) return discardDraft(keyboard);
    openCompose.current = null;
    setMenu({ ...margin, writing: false });
  }

  /** The effect above saves what is left in the field. */
  function saveDraft(keyboard = false) {
    closeMenu(keyboard);
  }

  /** "Open note: X" rows (#212): the notes linked at the clicked word, on
   * top of a mark's menu. */
  function noteRows(notes: NoteAtWord[], at: WordPos, separated = true) {
    if (notes.length === 0) return null;
    return (
      <>
        {notes.map((n) => (
          <ActionMenuItem
            key={n.noteId}
            icon={<FileText aria-hidden style={{ color: NOTE_INK_TEXT }} />}
            onSelect={() => onOpenNote(n.noteId, { verse: at.verse, word: at.word })}
          >
            <span className="min-w-0 flex-1 truncate">{t("reader.openNoteNamed", { title: n.title || t("note.untitled") })}</span>
          </ActionMenuItem>
        ))}
        {separated && <ActionMenuSeparator />}
      </>
    );
  }

  const notesOn = ({ words }: { words: Anchor }) => t("reader.notesOn", { ref: anchorReferenceLabel(words, locale) });
  /** Phones: a verse's notes, a title and a line of text each. The note opened
   * from here has the way back to it. */
  function noteList(from: MenuState & { kind: "notes" }) {
    const list = from.notes.length > 1 ? { count: from.notes.length, reopen: () => setMenu(from) } : undefined;
    return (
      <>
        <h2 aria-hidden className="px-[12px] pt-[8px] pb-[10px] font-serif text-title font-medium text-balance">
          {notesOn(from)}
        </h2>
        {from.notes.map(({ noteId, title }) => {
          // As it is now: it may have been written in since
          const note = allNotes.find((n) => n.id === noteId);
          const preview = note && notePreview(note);
          return (
            <ActionMenuItem key={noteId} onSelect={() => onOpenNote(noteId, { verse: from.at.verse, word: from.at.word }, list)}>
              <span className="flex min-h-[44px] min-w-0 flex-1 flex-col justify-center font-serif">
                <span className="line-clamp-2 text-reading font-semibold">{(note ? noteTitle(note, "") : title) || t("note.untitled")}</span>
                {preview && <span className="truncate text-muted-foreground">{preview}</span>}
              </span>
            </ActionMenuItem>
          );
        })}
      </>
    );
  }

  /** "Add to note…": these words linked to one of the reader's notes — from
   * a selection, a highlight or a pen mark (#212). */
  function addToNote(words: Anchor) {
    if (allNotes.length === 0) return null;
    return (
      <ActionMenuItem
        hint={t("menu.noteLinkHint")}
        icon={<Link2 aria-hidden />}
        onSelect={() => {
          const attach = { kind: "attach" as const, anchor: anchorOf(words) };
          nextMenu.current = attach;
          setMenu(attach);
        }}
      >
        {t("menu.noteLink")}
      </ActionMenuItem>
    );
  }

  // Inline ink (#63): annotation lines print after their END verse; note
  // markers (phones) after the verse number of the mark's START verse.
  const linesByVerse = new Map<number, Annotation[]>();
  if (inlineAnnotations)
    for (const a of [...annotations].filter((x) => x.text).sort((x, y) => x.startVerse - y.startVerse || x.startWord - y.startWord))
      linesByVerse.set(a.endVerse, [...(linesByVerse.get(a.endVerse) ?? []), a]);
  /** Phones: a mark without a line of text here still has a button, for screen
   * readers and for its bracket's strip (margin-sheet BracketStrips). */
  const marksByVerse = new Map<number, Annotation[]>();
  if (mobile)
    for (const a of annotations)
      if (!a.text || !inlineAnnotations) marksByVerse.set(a.endVerse, [...(marksByVerse.get(a.endVerse) ?? []), a]);
  const openMark = (a: Annotation) => (
    <button
      key={a.id}
      type="button"
      data-open-mark={a.id}
      lang={i18n.language}
      className="sr-only"
      onClick={(e) => {
        e.stopPropagation();
        if (a.text) return openMargin(a);
        setTouchSel(null);
        setMenu({ kind: "mark", annotation: a, at: { verse: a.endVerse, word: a.endWord }, notes: notesInStroke(noteMarks, a) });
      }}
    >
      {a.text
        ? `${t("margin.heading", { ref: anchorReferenceLabel(a, locale) })}: ${a.text}`
        : `${t(`marks.${a.mark ?? (a.startVerse !== a.endVerse ? "bracket" : "circle")}`)}, ${anchorReferenceLabel(a, locale)}`}
    </button>
  );
  // One marker per verse (#215): its note's short title, or "2 notes" → a list
  const markersByVerse = new Map<number, VerseMarker[]>();
  if (mobile)
    for (const [verse, mk] of verseMarkers(noteMarks, {
      untitled: t("note.untitled"),
      count: (count) => t("reader.notesCount", { count }),
    }))
      markersByVerse.set(verse, [mk]);
  // They push the words along without resizing a box: re-measure the ink
  useReflow(inFlowInkKey(markersByVerse.values(), linesByVerse.values()));
  const laid = layoutChapter(chapter);
  const blocks = span ? sliceBlocks(laid, span) : laid;
  // Last piece of each verse (a verse can run over several poetry lines)
  const lastPiece = new Map<number, string>();
  blocks.forEach((b, bi) => b.pieces.forEach((p, pi) => lastPiece.set(p.verse.verse, `${bi}:${pi}`)));
  // The verse's own number is its keyboard stop (#65) — the first one only
  const numbered = new Set<number>();
  // The chapter's numeral stands in for the first verse's number, like a
  // printed Bible — and is that verse's keyboard stop, named as the verse
  // (Only where the chapter really begins — not on a page it runs on to)
  const opening = blocks[0]?.pieces[0] === laid[0]?.pieces[0] ? blocks[0]?.pieces[0] : undefined;
  if (opening?.showNumber) numbered.add(opening.verse.verse);
  // A verse number is a control: click/tap selects the whole verse (menu or
  // active tool), Enter does the same (#65 roving focus, onTextKey)
  const verseClick = (v: Verse) => (e: React.MouseEvent) => {
    e.stopPropagation(); // not an outside press for the menu it opens
    selectVerse(v.verse);
  };
  const verseControl = (v: Verse) => ({
    [VERSE_FOCUS]: v.verse,
    role: "button",
    "aria-haspopup": "menu" as const,
    "aria-label": verseNoteLabel(t, noteMarks, v),
    title: t("reader.selectVerse", { n: v.label ?? v.verse }),
    tabIndex: v.verse === tabVerse ? 0 : -1,
    onClick: verseClick(v),
  });
  const chapterNumeral = (v: Verse, set: "float" | "above") => (
    <span
      {...verseControl(v)}
      data-chapter-numeral
      className={cn(
        set === "float"
          ? // Two lines deep, its top on the first line's capitals
            "float-left mt-[0.06em] mr-[0.14em] -ml-[0.04em]"
          : "inline-block",
        "cursor-pointer rounded-sm font-serif text-[3.15em] leading-[0.9] font-medium text-foreground tabular-nums lining-nums select-none hover:text-passage",
        focusRing,
      )}
    >
      {chapter.chapter}
    </span>
  );

  /** Copy + Compare translations: one group, Compare right after Copy
   * (#167). On phones it sits right after the colours, so it shows without
   * scrolling at 150% text. */
  const copyGroup = (anchor: Anchor) => (
    <>
      <ActionMenuItem hint={t("menu.copyHint")} icon={<Copy aria-hidden />} shortcut="c" confirm={t("notice.copied")} onSelect={() => copyAnchorText(anchor)}>
        {t("menu.copy")}
      </ActionMenuItem>
      <ActionMenuItem hint={t("menu.compareHint")} icon={<BookCopy aria-hidden />} shortcut="p" onSelect={() => startCompare(anchor)}>
        {t("menu.compare")}
      </ActionMenuItem>
    </>
  );

  return (
    // The click is a touch tap on the words (onTap, #195) — not a control:
    // the keyboard has #65's verse focus
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
    <div
      ref={rootRef}
      // Counted by the print limit (lib/print-limit)
      data-scripture
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onClick={onTap}
      onPointerCancel={() => {
        window.clearTimeout(longPress.current);
        press.current = null;
        // The browser took the pointer (pan, palm): no half-made selection left behind
        if (!dragSel.current) return;
        dragSel.current = null;
        if (!menuRef.current) setTouchSel(null);
      }}
      data-spotlight={spotlight || undefined}
      lang={language}
      // Native selection is off for everyone — selections are word-snapped by
      // construction (drag wash on desktop, tap + handles on phones).
      // A word longer than the line ("unrighteousness," at 200% on a 320px
      // phone, #240) never pushes the column sideways: a narrow column
      // (the phone pane's @container) hyphenates in the text's own
      // language, and a word still too long breaks. Poetry's indents
      // halve there too. The ink measures a split word piece by piece.
      className="select-none [overflow-wrap:break-word] [-webkit-touch-callout:none] [--q-hang:2em] [--q-step:1em] @max-[14rem]:hyphens-auto @max-[14rem]:[hyphenate-limit-chars:7_3_3] @max-[14rem]:[--q-hang:1em] @max-[14rem]:[--q-step:0.5em]"
    >
      {/* Like a printed Bible: the book's name only where the book begins,
          and each chapter opens on its big numeral (below) — the top bar
          names the place. Screen readers still get "John 3" as the heading —
          UI words, voiced in the UI's language (as is the hint below). */}
      {chapter.chapter === 1 && opening ? (
        // A long name at large text on a phone ("Dommerbogen", #238)
        // hyphenates (else breaks), never pushes the page sideways
        <Heading data-chapter-heading lang={i18n.language} className="mb-6 font-serif text-display font-medium tracking-tight hyphens-auto [overflow-wrap:break-word]">
          <span aria-hidden>{bookName}</span>
          <span className="sr-only">{heading}</span>
        </Heading>
      ) : (
        <Heading data-chapter-heading lang={i18n.language} className="sr-only">
          {heading}
        </Heading>
      )}
      {firstUseHint && (
        <p
          lang={i18n.language}
          data-first-use-hint
          className="mb-6 flex items-center justify-between gap-2 rounded-control border border-transparent bg-wash px-3 py-1.5 font-sans text-control text-muted-foreground [break-inside:avoid]"
        >
          {t(mobile ? "reader.firstUseHintPhone" : "reader.firstUseHint")}
          <button
            type="button"
            aria-label={t("reader.dismissHint")}
            title={t("reader.dismissHint")}
            onClick={onDismissHint}
            className={cn(
              "flex size-6 shrink-0 items-center justify-center rounded-chip hover:bg-wash hover:text-foreground",
              focusRing,
            )}
          >
            <X className="size-3.5" />
          </button>
        </p>
      )}
      {blocks.map((block, bi) => (
        <Fragment key={bi}>
          {block.headings.map((title) => (
            // Editorial heading: a book-style subhead in the section colour,
            // setting passages apart; never anchorable
            <Section
              key={title}
              data-section
              className={`mb-[0.4em] font-serif text-[0.95em] leading-snug font-semibold text-passage [break-after:avoid] ${
                bi === 0 ? "mt-0" : "mt-[1.6em]"
              }`}
            >
              {title}
            </Section>
          ))}
          {bi === 0 && block.kind === "poetry" && opening?.showNumber && (
            // Poetry (a psalm) is set line by line — nothing to wrap around
            // the numeral, so it stands above the first line
            <p className="mb-[0.15em]">{chapterNumeral(opening.verse, "above")}</p>
          )}
          <p
            data-block={block.kind}
            className={block.stanza ? "mt-[0.85em]" : undefined}
            style={
              block.kind === "poetry"
                ? // Hanging indent: q1 at 1em, q2 at 2em…; a wrapped line sits
                  // 2em deeper so it never reads as the next poetry line.
                  // Clears the drop numeral: a one-line prose opening (BPH
                  // Job 3) leaves it overhanging, and the hanging indent
                  // would slide the next verse number under it.
                  { paddingLeft: `calc(${block.level} * var(--q-step) + var(--q-hang))`, textIndent: "calc(-1 * var(--q-hang))", clear: "left" }
                : block.kind === "paragraph" && !block.opening
                  ? { textIndent: "1em" }
                  : undefined
            }
          >
            {block.pieces.map((piece, pi) => {
              const v = piece.verse;
              const here = lastPiece.get(v.verse) === `${bi}:${pi}`;
              const lines = here ? linesByVerse.get(v.verse) : undefined;
              return (
                <span key={`${v.verse}:${piece.words[0]?.i ?? 0}`}>
                  {piece.showNumber &&
                    (bi === 0 && pi === 0 && opening ? (
                      <>
                        {/* Prose: the numeral drops beside the opening lines */}
                        {block.kind !== "poetry" && chapterNumeral(v, "float")}
                        {openingLabel(v) && (
                          // A bridge ("1–2") or late start keeps its printed
                          // number; the numeral already names it to screen
                          // readers and is the verse's keyboard stop
                          <sup
                            data-opening-label
                            aria-hidden
                            title={t("reader.selectVerse", { n: v.label })}
                            onClick={verseClick(v)}
                            className="mr-1 cursor-pointer align-[0.5em] font-sans text-[0.58em] leading-[0] font-medium text-muted-foreground tabular-nums select-none hover:text-foreground"
                          >
                            {openingLabel(v)}
                          </sup>
                        )}
                      </>
                    ) : numbered.has(v.verse) ? (
                      <sup className="mr-1 align-[0.5em] font-sans text-[0.58em] leading-[0] font-medium text-muted-foreground tabular-nums select-none">
                        {v.label ?? v.verse}
                      </sup>
                    ) : (
                      (numbered.add(v.verse),
                      (
                        // Small, muted verse number; zero line-height so it never
                        // opens a gap in the leading. Bridges print "14–15".
                        // Also the verse's keyboard stop (#65): roving tabindex,
                        // Enter/click selects the verse, ↑/↓ move between verses. A span
                        // styled as the <sup> (a sup can't take a button role).
                        <span
                          {...verseControl(v)}
                          className={cn(
                            "mr-1 cursor-pointer rounded-sm align-[0.5em] font-sans text-[0.58em] leading-[0] font-medium text-muted-foreground tabular-nums select-none hover:text-foreground",
                            focusRing,
                          )}
                        >
                          {v.label ?? v.verse}
                        </span>
                      ))
                    ))}
                  {piece.showNumber &&
                    markersByVerse.get(v.verse)?.map((mk) => {
                      // Phone note marker (#215): never over the text — it IS
                      // text-flow. One note: open it; several: pick from a list
                      const one = mk.notes.length === 1 ? mk.notes[0] : null;
                      const at = { verse: v.verse, word: one?.startWord ?? 0 };
                      return (
                        <button
                          key={mk.id}
                          type="button"
                          data-ink-box
                          data-verse-marker={mk.notes.length}
                          data-marker-verse={v.verse}
                          lang={i18n.language}
                          {...{ [NOTE_OPENER]: mk.notes[0].markId }}
                          aria-label={
                            one
                              ? t("reader.openNoteNamed", { title: one.title || t("note.untitled") })
                              : t("reader.notesGroupLabel", { count: mk.notes.length, passage: anchorReferenceLabel(buildAnchor(passage, at, at), locale) })
                          }
                          aria-haspopup={one ? undefined : "menu"}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (one) {
                              onOpenNote(one.noteId, { verse: at.verse, word: at.word });
                              return;
                            }
                            setTouchSel(null);
                            setMenu({
                              kind: "notes",
                              notes: mk.notes.map((n) => ({ noteId: n.noteId, title: n.title })),
                              at,
                              words: buildAnchor(passage, at, at),
                            });
                          }}
                          className={cn(
                            // 24px to see, 44px to touch (an invisible ring
                            // round it); the label a quiet tab, as in the margin
                            "note-chip relative -my-1 mr-1 inline-flex h-6 max-w-full align-middle text-[max(0.75rem,0.6em)] font-medium before:absolute before:-inset-x-1 before:-inset-y-2.5 before:content-['']",
                            focusRing,
                          )}
                        >
                          <FileText aria-hidden className="size-3 shrink-0" />
                          <span className="min-w-0 truncate">{mk.text}</span>
                        </button>
                      );
                    })}
                  {groupByAnnotation(v.verse, piece.words, annotationCoverage).map((seg, si) => {
                    const active = seg.annotation && seg.annotation.id === activeAnnotationId;
                    const wordSpans = seg.words.map(({ i, text, cut }) => {
                      const marked = hlCoverage.has(`${v.verse}:${i}`) || seg.annotation;
                      // Highlight + selection washes are painted by HighlightMarks
                      // (full line-height, behind the text), measured from this
                      // span's data-verse/word. A word cut by a line break renders
                      // as two spans, same index.
                      return (
                        <span
                          key={`${i}${cut ? "a" : ""}`}
                          data-verse={v.verse}
                          data-word={i}
                          data-spotlit={(spot && v.verse >= spot.start && v.verse <= spot.end) || undefined}
                          data-flash={(flash && v.verse >= flash.start && v.verse <= flash.end) || undefined}
                          className={cn(
                            (marked || mobile) && "cursor-pointer",
                            // The keyboard cursor's verse (#65)
                            focusedVerse === v.verse &&
                              "underline decoration-primary decoration-dotted decoration-1 underline-offset-[0.3em]",
                          )}
                        >
                          {text}
                          {cut ? "" : " "}
                        </span>
                      );
                    });
                    return seg.annotation ? (
                      <span
                        key={si}
                        data-annotation-anchor={seg.annotation.id}
                        className={active ? "rounded-[3px] [box-decoration-break:clone]" : undefined}
                        style={active ? { backgroundColor: NOTE_INK_WASH } : undefined}
                      >
                        {wordSpans}
                      </span>
                    ) : (
                      <Fragment key={si}>{wordSpans}</Fragment>
                    );
                  })}
                  {lines?.map((a) => (
                      // A line under the verse: reserves its own space, so the
                      // handwriting never sits on the words (#63)
                      <button
                        key={a.id}
                        type="button"
                        data-ink-box
                        lang={i18n.language}
                        data-open-mark={a.id}
                        aria-label={`${t("margin.heading", { ref: anchorReferenceLabel(a, locale) })}: ${a.text}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          openMargin(a);
                        }}
                        onPointerEnter={() => onFocusAnnotation(a.id)}
                        onPointerLeave={() => onFocusAnnotation(null)}
                        className={cn(
                          "my-1 block w-full rounded-sm border-l-2 py-0.5 pl-2 text-left indent-0 font-serif text-[0.8em] leading-snug italic hover:bg-wash",
                          focusRing,
                        )}
                        style={{
                          borderColor: NOTE_INK,
                          color: a.id === activeAnnotationId ? NOTE_INK_TEXT_ACTIVE : NOTE_INK_TEXT,
                        }}
                      >
                        {a.text}
                      </button>
                  ))}
                  {here && marksByVerse.get(v.verse)?.map(openMark)}
                </span>
              );
            })}
          </p>
        </Fragment>
      ))}

      {/* Handles and pill lie in the scrolled text and move with the words */}
      {mobile && (
        <Suspense>
          <SelectionHandles
            ref={handles}
            rootRef={rootRef}
            anchor={selAnchor}
            shown={menu?.kind === "selection" || holding}
            label={selAnchor && selAnchor.endVerse !== selAnchor.startVerse ? anchorReferenceLabel(selAnchor, locale) : null}
            onSpan={(a, b) => {
              setTouchSel({ a, b });
              setMenu((m) => (m?.kind === "selection" ? { ...m, anchor: buildAnchor(passage, a, b) } : m));
            }}
            onDragging={(on) => {
              draggingNow.current = on;
              setDragging(on);
            }}
          />
        </Suspense>
      )}
      {holding && selAnchor && !dragging && region && (
        <Suspense>
          <SelectionPill
            host={region}
            ends={selectionEnds}
            anchor={selAnchor}
            label={`${t("menu.selectionLabel")}, ${anchorReferenceLabel(selAnchor, locale)}`}
            range={selAnchor.endVerse !== selAnchor.startVerse ? anchorReferenceLabel(selAnchor, locale) : null}
            color={HIGHLIGHT_SWATCH[defaultColor]}
            onHighlight={() => void highlightNow(selAnchor)}
            onNote={() => {
              setTouchSel(null);
              onAddNote(selAnchor);
            }}
            onMore={() => setMenu({ kind: "selection", anchor: selAnchor })}
            onClose={() => setTouchSel(null)}
          />
        </Suspense>
      )}
      <p aria-live="polite" className="sr-only">
        {said}
      </p>

      <ActionMenu
        // A fresh menu per view: focus lands on the new list
        key={menu?.kind === "attach" ? "attach" : "actions"}
        open={
          menu?.kind === "selection" ||
          menu?.kind === "highlight" ||
          menu?.kind === "attach" ||
          menu?.kind === "mark" ||
          menu?.kind === "notes"
        }
        // An item that opened the margin sheet has replaced this menu already
        onOpenChange={(open, keyboard) => !open && menuRef.current?.kind !== "margin" && closeMenu(keyboard)}
        anchor={virtualAnchor}
        mobile={mobile}
        label={menu?.kind === "selection" ? `${t("menu.selectionLabel")}, ${anchorReferenceLabel(menu.anchor, locale)}` : menu?.kind === "notes" ? notesOn(menu) : t(
          menu?.kind === "highlight"
            ? "menu.highlightLabel"
            : menu?.kind === "mark"
              ? "marks.label"
              : menu?.kind === "attach"
              ? "menu.noteLink"
              : "menu.selectionLabel",
        )}
      >
        {menu?.kind === "attach" &&
          allNotes.map((n) => (
            <ActionMenuItem key={n.id} icon={<FileText aria-hidden />} onSelect={() => onAttachNote(n.id, menu.anchor)}>
              <span className="min-w-0 flex-1 truncate font-serif">{n.title || t("note.untitled")}</span>
              <span className="shrink-0 text-control text-muted-foreground">
                {n.anchors.length > 0 && anchorReferenceLabel(n.anchors[0], locale)}
                {n.anchors.length > 1 && ` +${n.anchors.length - 1}`}
              </span>
            </ActionMenuItem>
          ))}
        {menu?.kind === "selection" && (
          <>
            {/* Highlight = pick a colour; the account default is ringed */}
            <ActionMenuColors
              value={null}
              preferred={defaultColor}
              onPick={(color) => addHighlight(menu.anchor, color)}
            />
            <ActionMenuSeparator />
            {mobile && (
              <>
                {copyGroup(menu.anchor)}
                <ActionMenuSeparator />
              </>
            )}
            <ActionMenuItem
              hint={t("menu.annotateHint")}
              icon={<PenLine aria-hidden />}
              shortcut="m"
              onSelect={() => {
                startWriting(menu.anchor);
              }}
            >
              {t("menu.annotate")}
            </ActionMenuItem>
            {/* A pen mark, no text: box / underline / circle / bracket */}
            <ActionMenuMarks value={null} onPick={(mark) => onAddAnnotation(menu.anchor, null, mark)} />
            <ActionMenuSeparator />
            <ActionMenuItem hint={t("menu.createNoteHint")} icon={<FileText aria-hidden />} shortcut="n" onSelect={() => onAddNote(menu.anchor)}>
              {t("menu.createNote")}
            </ActionMenuItem>
            {addToNote(menu.anchor)}
            {!mobile && (
              <>
                <ActionMenuSeparator />
                {copyGroup(menu.anchor)}
              </>
            )}
          </>
        )}
        {menu?.kind === "notes" && (mobile ? noteList(menu) : noteRows(menu.notes, menu.at, false))}
        {menu?.kind === "mark" && (
          <>
            {noteRows(menu.notes, menu.at)}
            <ActionMenuMarks
              value={menu.annotation.mark ?? null}
              onPick={(mark) => onMarkAnnotation?.(menu.annotation.id, mark)}
            />
            <ActionMenuSeparator />
            <ActionMenuItem
              icon={<PenLine aria-hidden />}
              onSelect={() => {
                startWriting(menu.annotation, menu.annotation.id);
              }}
            >
              {t("marks.addText")}
            </ActionMenuItem>
            {addToNote(menu.annotation)}
            {copyGroup(menu.annotation)}
            <ActionMenuSeparator line />
            <ActionMenuItem destructive icon={<Eraser aria-hidden />} onSelect={() => onRemoveAnnotation(menu.annotation.id)}>
              {t("marks.remove")}
            </ActionMenuItem>
          </>
        )}
        {menu?.kind === "highlight" && (
          <>
            {noteRows(menu.notes, menu.at)}
            <ActionMenuColors
              value={menu.highlight.color}
              preferred={defaultColor}
              onPick={(color) => {
                if (color !== menu.highlight.color) onRecolorHighlight(menu.highlight.id, color);
              }}
            />
            <ActionMenuSeparator />
            {mobile && (
              <>
                {copyGroup(menu.highlight)}
                <ActionMenuSeparator />
              </>
            )}
            <ActionMenuItem hint={t("menu.createNoteHint")} icon={<FileText aria-hidden />} shortcut="n" onSelect={() => onAddNote(anchorOf(menu.highlight))}>
              {t("menu.createNote")}
            </ActionMenuItem>
            {addToNote(menu.highlight)}
            {!mobile && copyGroup(menu.highlight)}
            <ActionMenuSeparator line />
            <ActionMenuItem destructive icon={<Eraser aria-hidden />} onSelect={() => onRemoveHighlight(menu.highlight.id)}>
              {t("menu.removeHighlight")}
            </ActionMenuItem>
          </>
        )}
      </ActionMenu>

      <AnchoredPanel
        open={!!margin && (margin.writing || !!marginRow)}
        // Tapped beside it or swiped away, what's written is kept (#261 panel
        // Q7) — only Cancel (or Esc) throws it away
        onOpenChange={(open, keyboard) => {
          if (open) return;
          if (keyboard) discardDraft(true);
          else saveDraft(false);
        }}
        anchor={virtualAnchor}
        mobile={mobile}
        label={marginRef}
        initialFocus={margin?.writing ? draftRef : undefined}
      >
        <div className="flex min-h-[32px] shrink-0 items-center justify-between gap-2 px-[2px]">
          <h2 aria-hidden className="min-w-0 text-list font-medium text-muted-foreground">{marginRef}</h2>
          {!margin?.writing && (
            <Button variant="ghost" size="touch" className="-my-1 -mr-[12px] shrink-0 gap-[6px] px-[12px] text-list" onClick={(e) => closeMenu(e.detail === 0)}>
              <X aria-hidden />
              {t("note.closeShort")}
            </Button>
          )}
        </div>
        {margin?.writing ? (
          <>
            {/* Large text on a small phone: this scrolls, Cancel and Save stay */}
            <ScrollArea className="flex min-h-0 flex-col" viewportClassName="min-h-0">
              <textarea
                ref={draftRef}
                value={draft}
                onChange={(e) => writeDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) saveDraft(true);
                }}
                placeholder={t("menu.annotationPlaceholder")}
                aria-label={t("menu.annotationPlaceholder")}
                className={cn(
                  "block h-24 w-full resize-none rounded-field border border-transparent bg-wash px-[14px] py-[10px] font-serif text-phone focus-visible:bg-transparent",
                  focusField,
                )}
              />
              {sheet && <sheet.MarginLimit text={draft} rest={cut} onAsNote={asNote} />}
            </ScrollArea>
            <div className="flex shrink-0 items-center justify-between gap-2">
              <span className="text-meta whitespace-nowrap text-muted-foreground pointer-coarse:hidden">{t("menu.saveHint", { mod: modKey() })}</span>
              {/* On a phone the keyboard is up: two halves of one line, not stacked */}
              <span className={cn("ml-auto flex gap-2", mobile && "w-full gap-3 *:flex-1")}>
                <Button variant="ghost" size="touch" onClick={(e) => cancelDraft(e.detail === 0)}>
                  {t("menu.cancel")}
                </Button>
                <Button variant="paper" size="touch" onClick={(e) => saveDraft(e.detail === 0)}>
                  {t("menu.save")}
                </Button>
              </span>
            </div>
          </>
        ) : (
          marginRow && (
            <ScrollArea className="flex min-h-0 flex-col" viewportClassName={mobile ? "min-h-0" : "max-h-[60dvh]"}>
              <button
                type="button"
                data-margin-text=""
                onClick={editMargin}
                className={cn("block w-full rounded-chip px-[2px] text-left font-serif text-reading break-words whitespace-pre-wrap italic", focusRing)}
                style={{ color: NOTE_INK_TEXT }}
              >
                {marginRow.text}
              </button>
              <Button variant="soft" size="touch" className="my-[10px]" onClick={editMargin}>
                {t("margin.edit")}
              </Button>
              {sheet && margin && (
                <sheet.MarginRows
                  annotation={marginRow}
                  highlight={highlights.find((h) => h.id === margin.highlightId)}
                  notes={margin.notes}
                  preferred={defaultColor}
                  onOpenNote={(noteId) => {
                    setMenu(null);
                    onOpenNote(noteId, { verse: margin.at.verse, word: margin.at.word });
                  }}
                  onRecolor={(color) => onRecolorHighlight(margin.highlightId!, color)}
                  onRemoveHighlight={() => onRemoveHighlight(margin.highlightId!)}
                  onAddToNote={allNotes.length > 0 ? () => setMenu({ kind: "attach", anchor: anchorOf(marginRow) }) : undefined}
                  onMark={(mark) => onMarkAnnotation?.(marginRow.id, mark)}
                  onDelete={() => {
                    closeMenu();
                    onRemoveAnnotation(marginRow.id);
                  }}
                />
              )}
            </ScrollArea>
          )
        )}
      </AnchoredPanel>
    </div>
  );
}
