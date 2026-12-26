import { useTranslation } from "react-i18next";
import { useKeyboardFit } from "~/lib/keyboard-fit";
import { DEFAULT_HIGHLIGHT_COLOR, HIGHLIGHT_COLORS, translationInfo, type Anchor, type Chapter, type HighlightColor, type NoteAnchor, type ScriptureRef, type Translation } from "@biblestdy/shared";
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useLocation, useNavigate, useSearchParams } from "react-router";
import { ScrollArea } from "~/components/ui/scroll-area";
import { Drawer, DrawerContent } from "~/components/lazy-drawer";
import { authClient } from "~/lib/auth-client";
import { bookLocale, useBookName } from "~/lib/book-name";
import { useFumsView } from "~/lib/fums";
import { useTextSize, useViewportFits } from "~/lib/text-size";
import { ignoreShortcut } from "~/lib/shortcuts";
import { ChevronUp, X } from "lucide-react";
import { cn, focusRing } from "~/lib/utils";
import {
  adjacentChapter,
  type ChapterRef,
  chapterHref,
  lastReadValue,
  parsePageParam,
  parseVerseParam,
  resolvePage,
  schemeOf,
  targetVerses,
  type VerseRange,
  type WantedPage,
} from "./chapter-nav";
import { chapterArriving, chapterHere, failsInPlace, loadChapter, prefetchNeighbours, useChapterText, warmChapter } from "./chapter-cache";
import { SkeletonLines } from "./chapter-skeleton";
import { useMeasure } from "./use-measure";
import { ChapterSpill, type RunOn } from "./chapter-spill";
import { ChapterText } from "./chapter-text";
import { VERSE_FOCUS } from "./keyboard-selection";
import { BookNotes, bookNotesPanel } from "./book-notes";
import { HighlightMarks } from "./highlight-marks";
import { NOTE_OPENER, NotePanel } from "./note-panel";
import { readHref } from "../notes/verse-resolver";
import { noteEditor } from "./note-editor-loader";
import { preloadWhenIdle } from "~/lib/lazy-module";
import { boxesFitLane, crossingSlide, LANE, PAD, pagedFits, RAIL, sheetLayout, stripFits, type Span } from "./sheet-layout";
import { AnnotationMarks } from "./annotation-marks";
import { MarksLoadError, useMarksLoad } from "./marks-load-error";
import { ChapterEnd, type EndState, type EndStep } from "./chapter-end";
import { PlainGroup, PlainPane, type SplitUi } from "./split";
import { CreditParts, PageFoot, SupportLine, type FootButton } from "./page-foot";
import { InlineNotice } from "~/components/inline-notice";
import { announce } from "~/lib/announce";
import { API_BIBLE_URL } from "~/lib/app-info";
import { ChapterStrip } from "./chapter-strip";
import { notePage } from "~/lib/recent-passages";
import { scrollsItself, wheelTurner } from "./wheel-turn";
import { PEN_STYLES, TOOL_KEYS, ToolPalette, ToolStatus, type PenStyle, type ReaderTool, type ToolKind } from "./tool-palette";
import { useLocalizer } from "./localizer";
import { stepRef } from "./dialog-events";
import { aboutChapter, needsMap, noteMarksInChapter } from "./note-marks";
import { NOTE_FULL, passageInset, peekPoint, returnsTo } from "./note-drawer";
import { useSafeInsets } from "~/lib/safe-area";
import { useAllNotesQuery, useNotes } from "./use-notes";
import { moreRefs, type RefLocator } from "./ref-location";
import { noteMarkId, refSpot, resolveSpot, spotFromParam, spotParam, spotStartSelector, usePageHover, useSpotlightEnd } from "./spotlight";
import { chipLabel } from "~/lib/reference-label";
import { pageSpan, placeSelector, reflowPage, type Place } from "./reading-place";
import { useHighlights } from "./use-highlights";
import { ColourKey } from "./colour-key";
import { turnStill } from "./turn-still";
import { revealColor, setHighlightFilter, useHighlightFilter } from "~/lib/highlight-filter";
import { useAnnotations } from "./use-annotations";
import { barSpace, useHideTabBar, useTabPhone } from "../tabs/bar-state";
import { useTabSpot } from "../tabs/use-tab-spot";
import { useReadingSpot } from "./reading-spot";
import { keepNotesOpen, notesKeptOpen } from "./notes-kept-open";
import { scrollWithin } from "~/lib/scroll-within";

/** Which page an element is on, for a whole scan: the content box is read
 * once, not per element. */
function pageReader(content: HTMLElement | null, pageStride: number): ((el: Element) => number) | null {
  if (!content || pageStride <= 0) return null;
  const contentRect = content.getBoundingClientRect();
  const s = contentRect.width / content.offsetWidth || 1;
  // By its centre: a drop numeral (negative margin) or a hanging line
  // starts a hair left of its column, which read as the page before
  return (el) => {
    const r = el.getBoundingClientRect();
    return Math.max(0, Math.floor(((r.left + r.right) / 2 - contentRect.left) / s / pageStride));
  };
}

/** The chapter text container: target of the "Skip to text" link (#61). */
export const CHAPTER_TEXT_ID = "chapter-text";

/** Reader area (rem) below which side panels open as drawers: note panel
 * minimum (35rem) + a ~20rem reading column. ~880px at 100%. */
const SIDE_BY_SIDE_MIN = 55;

/** Longest a chapter crossing waits for the next chapter (fetch, layout)
 * before going ahead anyway. */
const CROSS_WAIT_MS = 600;
const wait = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));

/** Chapters run on (#flow): a page turn into a chapter whose opening the
 * page before already showed carries on from `flowFrom` (history state, so
 * reload and Back lay out the same pages; any other way in = whole chapter).
 * `from`: the chapter whose last page that was, when it also carried whole
 * chapters in between (short psalms) — turning back goes there. */
type FlowState = { flowFrom?: number; from?: ChapterRef };
/** Most chapters one last page carries (a whole short one lets the next run
 * on below it). */
const MAX_RUN_ON = 3;
/** Where each chapter last started (by translation/book.chapter): turning
 * back into it lays it out the same way, so its last page is the page the
 * reader just came from. */
const flowStarts = new Map<string, FlowState | null>();

/** Phones (< sm) read in one scrolling column; wider screens page a spread
 * — unless large text leaves the page too few rem for its measure. */
const SCROLL_MODE_QUERY = "(max-width: 639.98px)";

/** First-use hint (#63) dismissed, or the reader has used the study tools. */
const HINT_DONE_KEY = "firstUseHintDone";
function readHintDone() {
  try {
    return localStorage.getItem(HINT_DONE_KEY) === "1";
  } catch {
    return true; // storage blocked: don't nag every visit
  }
}

/** Does the paged sheet carry the chapter strip (the top bar's chapter
 * chooser steps aside)? Paged, and tall enough in rem (sheet-layout). */
export function useChapterStrip() {
  const tall = useViewportFits(stripFits, true, "height");
  return !useScrollMode() && tall;
}

/** Phone layout, or large text the paged sheet can't hold: one scrolling
 * column, no pages. */
export function useScrollMode() {
  const paged = useViewportFits(pagedFits);
  const [phone, setPhone] = useState(
    () => typeof window !== "undefined" && window.matchMedia(SCROLL_MODE_QUERY).matches,
  );
  useEffect(() => {
    const mql = window.matchMedia(SCROLL_MODE_QUERY);
    const onChange = () => setPhone(mql.matches);
    onChange();
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, []);
  return phone || !paged;
}

/**
 * Two layouts (#44), same text + ink layers:
 * - Desktop: book-style 2-col spread. The chapter flows through capped-height
 *   CSS columns ([column-fill:auto]), overflowing horizontally; each "page"
 *   is one spread width. We translate the flow sideways — no body scroll.
 * - Phone: one ragged-right column scrolling vertically inside a ScrollArea
 *   (still no body scroll). No paging.
 * Ink (highlights, scribbles, note chips) is measured from the word spans in
 * the region's local space, so it lands on the right words in both.
 */
export function PaginatedChapter({
  chapter,
  translation,
  translations,
  heading,
  prevChapter,
  nextChapter,
  sideView,
  onSideViewChange,
  annotationBoxesOpen,
  placeRef,
  onSpreadEnd,
  split,
}: {
  chapter: Chapter;
  translation: Translation;
  /** Every translation (names "Written in WEB" in the Notes panel, #159). */
  translations: Translation[];
  heading: string;
  /** Neighbouring chapters, across book boundaries (#52); null at the ends. */
  prevChapter: ChapterRef | null;
  nextChapter: ChapterRef | null;
  /** The single side slot: 'connections' | a note id | null. */
  sideView: string | null;
  onSideViewChange: (view: string | null) => void;
  /** Mobile annotation layer (#15): boxes shown only while toggled on. */
  annotationBoxesOpen: boolean;
  /** Out: the verse the reader is at (the translation switch lands on it). */
  placeRef?: React.MutableRefObject<number | null>;
  /** Out (#146): the last chapter this spread shows when chapters run on
   * (Salme 23's last spread also holds 24 → 24), else null. */
  onSpreadEnd?: (lastChapter: number | null) => void;
  /** The panels beside the text; not on a phone (split.tsx). */
  split?: SplitUi;
}) {
  const navigate = useNavigate();
  const { t, i18n } = useTranslation();
  const nameOf = useBookName();
  /** This translation's chapter counts (BPH: Joel 4, Malachi 3). */
  const scheme = schemeOf(translation.abbreviation);
  useFumsView(chapter);
  /** Chapter–verse separator in the UI language: "3:16" / "3,16". */
  const sep = bookLocale(i18n.language) === "da" ? "," : ":";
  const contentRef = useRef<HTMLDivElement>(null);
  const regionRef = useRef<HTMLDivElement>(null);
  const contentBoxRef = useRef<HTMLDivElement>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  // Page kept in the URL (#52): `?p=N` (1-based) or `?p=last` (arriving
  // backwards). The wanted page holds until the reader turns a page, so a
  // webfont re-measure still lands on it; null = the reader took over.
  const wantedPage = useRef<WantedPage | null>(null);
  /** Last `?p` value we wrote (router state lags a few renders behind). */
  const writtenP = useRef<string | null>(null);
  // Verse target (#53): `?v=` wins over `?p`. Held (like wantedPage) until the
  // reader turns a page, so re-measures keep the verse's page.
  const wantedVerse = useRef<number | null>(null);
  /** Bumped per verse jump: re-resolves the page even when nothing else moved. */
  const [verseTick, setVerseTick] = useState(0);
  /** Bumped when webfonts land: the words rewrap, so the page's verse range
   * (running foot) and Tab stop are read again. */
  const [fontTick, setFontTick] = useState(0);
  const [flash, setFlash] = useState<VerseRange | null>(null);
  const [page, setPage] = useState(() => {
    const wanted = parsePageParam(searchParams.get("p"));
    return wanted === "last" ? 0 : wanted;
  });
  const [pageCount, setPageCount] = useState(1);
  const [stride, setStride] = useState(0);
  /** Chapter whose page has been resolved against a real measurement. */
  const [resolvedKey, setResolvedKey] = useState<string | null>(null);
  /** Slide only for the reader's own page turns, never on arrival. */
  const [animate, setAnimate] = useState(false);
  // Tool palette (desktop): Select by default; the highlighter starts in the
  // reader's own colour until they pick another
  const { data: session } = authClient.useSession();
  const prefColor = session?.user.defaultHighlightColor;
  const [toolPick, setToolPick] = useState<{ kind: ToolKind; color: HighlightColor | null; pen: PenStyle }>({
    kind: "select",
    color: null,
    pen: "text",
  });
  const tool: ReaderTool = {
    kind: toolPick.kind,
    pen: toolPick.pen,
    color:
      toolPick.color ??
      (HIGHLIGHT_COLORS.includes(prefColor as HighlightColor) ? (prefColor as HighlightColor) : DEFAULT_HIGHLIGHT_COLOR),
  };
  /** Mid-slide: pane-fixed margin ink waits (see AnnotationMarks). */
  const [turning, setTurning] = useState(false);
  /** Inside the content box, sliding with the text: circles/brackets. */
  const [penHost, setPenHost] = useState<HTMLDivElement | null>(null);
  const [activeAnnotationId, setActiveAnnotationId] = useState<string | null>(null);
  /** The spotlit reference (#210), whatever path asked for it: a note's
   * selection ("note:<note>:<anchor>") or text reference ("ref:<note>:<href>",
   * by canonical href) — see spotlight.ts. */
  const [spotId, setSpotId] = useState<string | null>(null);
  /** The note drawer's peek (#195, #215, note-drawer.ts): phones 45% —
   * the passage above it, the note's title and references below; a paged
   * sheet, the bar alone. The note stays mounted (nothing is lost); "Back
   * to note" (or a drag) brings it up full. */
  const [notePeek, setNotePeek] = useState(false);
  /** The full note drawer follows the keyboard (#261): Close stays on screen. */
  const [noteSheet, setNoteSheet] = useState<HTMLDivElement | null>(null);
  useKeyboardFit(noteSheet?.closest<HTMLElement>("[data-slot=drawer-popup]") ?? null, !notePeek);
  const peekRef = useRef<HTMLButtonElement>(null);
  /** What had focus when the note peeked: kept in view, or (hidden by the
   * peek: the bar, or the editor's preview) focus goes to "Back to note";
   * going full hands it back. */
  const foldedFrom = useRef<HTMLElement | null>(null);
  function peekNote() {
    foldedFrom.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setNotePeek(true);
    // After the peek's layout: the row tapped stays in view, else the bar
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const el = foldedFrom.current;
        const popup = peekRef.current?.closest("[data-slot=drawer-popup]");
        if (el && popup?.contains(el) && el.getClientRects().length > 0) el.scrollIntoView({ block: "nearest" });
        else if (popup?.contains(document.activeElement) || document.activeElement === document.body)
          peekRef.current?.focus({ preventScroll: true });
      }),
    );
  }
  /** Full again ("Back to note", or dragged up): never a spotlight under
   * the full drawer — it ends (#215). */
  function unfoldNote() {
    const popup = peekRef.current?.closest<HTMLElement>("[data-slot=drawer-popup]");
    setNotePeek(false);
    setSpotId(null);
    // Full is modal: focus goes in — back to the row it came from, else the sheet
    requestAnimationFrame(() => {
      const el = foldedFrom.current;
      if (el?.isConnected && el.getClientRects().length > 0) el.focus({ preventScroll: true });
      else if (!popup?.contains(document.activeElement)) popup?.focus({ preventScroll: true });
    });
  }

  const {
    highlights: allHighlights,
    loaded: highlightsLoaded,
    add: addHighlight,
    remove,
    recolor: recolorHighlight,
  } = useHighlights(
    chapter.translationId,
    chapter.book,
    chapter.chapter,
    chapter,
  );
  // The colour key's filter: other colours turn see-through (still there,
  // still clickable). Marking in a faded colour brings it back.
  const highlightFilter = useHighlightFilter();
  const highlights = allHighlights;
  const add: typeof addHighlight = (anchor, color) => {
    setHighlightFilter(revealColor(highlightFilter, color));
    return addHighlight(anchor, color);
  };
  const recolor: typeof recolorHighlight = (id, color) => {
    setHighlightFilter(revealColor(highlightFilter, color));
    return recolorHighlight(id, color);
  };
  const annotationsApi = useAnnotations(chapter.translationId, chapter.book, chapter.chapter, chapter);
  const notesApi = useNotes(chapter.translationId, chapter.book, chapter.chapter);
  const { notes: allNotes, loaded: allNotesLoaded, failed: allNotesFailed } = useAllNotesQuery(true);
  // A failed load is said (MarksLoadError), never shown as "no marks here"
  // — this chapter's, or the run-on next chapter's
  const { failed: marksFailed, retry: retryMarks } = useMarksLoad();
  const focusText = useCallback(() => document.getElementById(CHAPTER_TEXT_ID), []);
  /** Where the load-error line goes: laid over the sheet just under the
   * running foot (`top`, px), so it takes no room from the columns — or, when
   * it can't fit there in one go (large text in a narrow pane), in the flow
   * above the foot (`inFlow`: the page re-lays out once, never covering the
   * page-turn buttons or clipping Retry). Measured only while it shows. */
  const [errorPlace, setErrorPlace] = useState<{ top: number; inFlow: boolean } | null>(null);
  const errorGhostRef = useRef<HTMLParagraphElement>(null);
  // The selection being made — its wash is painted with the highlights
  const [selection, setSelection] = useState<Anchor | null>(null);
  const onSelectionChange = useCallback((a: Anchor | null) => setSelection(a), []);
  /** The verse Tab lands on (#65) — kept on the current page. */
  const [rovingVerse, setRovingVerse] = useState<number | null>(null);
  /** Verses with words on the current page (folio range, #66). */
  const [pageVerses, setPageVerses] = useState<{ first: number; last: number } | null>(null);
  /** Reading place across reflows (#66): see the effect near the keys. A
   * word (#203): the page's first verse can start on the page before. */
  const readingPlace = useRef<Place | null>(null);
  const placePage = useRef<number | null>(null);
  const restoring = useRef(false);
  const layoutSig = useRef("");
  // Refs and other translations' anchors through the versification map
  // (#163), a lazy chunk: those marks wait for it
  const localize = useLocalizer(chapter.translationId, needsMap(notesApi.notes, chapter.translationId));
  // A ref tagged with a mark follows it (#216): all highlights, the colour
  // key's faded ones too
  const noteMarks = noteMarksInChapter(notesApi.notes, chapter, localize, { highlights: allHighlights, annotations: annotationsApi.annotations });
  /** Stored (canonical) numbers here, once the map is in (null meanwhile). */
  const localLookup = useMemo(
    () => (localize ? (r: ScriptureRef) => localize.local(r)?.ref ?? null : null),
    [localize],
  );
  /** Where the spotlit reference lands in this chapter (#210); null = none here. */
  const spotPlace = resolveSpot(spotId, noteMarks, chapter, localLookup);
  // ?note=<id> keeps the panel open across chapter navigation (references
  // table jumps); ?mark=<mark id> flips to the linked span and flashes it.
  const openNoteId = sideView !== null && sideView !== "connections" ? sideView : null;
  /** Opening a note borrows the side slot; closing falls back to the sticky
   * connections preference. */
  const setOpenNoteId = (id: string | null) => {
    setNotePeek(false);
    onSideViewChange(
      id ?? (notesKeptOpen() ? "connections" : null),
    );
  };
  /** Open a note from its mark on the page (margin label, the marked words,
   * a phone marker), at the clicked word or the mark's first (#203). Opening
   * narrows the sheet to one column: the place moves there first, so the
   * reflow turns to the page that holds it rather than the old spread's first
   * verse — and closing (the reflow back) returns to that same spread. */
  const openNoteAt = (id: string, at?: Place) => {
    if (at && !scrollMode) {
      readingPlace.current = at;
      // The reader moved on from a ?v= target or a ?p=last arrival
      wantedVerse.current = null;
      if (wantedPage.current === "last") wantedPage.current = null;
    }
    setOpenNoteId(id);
    // Phones (#215, #203): the note peeks, its passage scrolls up above it
    if (at && scrollMode) {
      foldedFrom.current = null;
      setNotePeek(true);
      setPassageAt({ ...at });
    }
  };
  /** Phones: the passage a note was just opened at, scrolled into view
   * above its peek once the drawer is up (the pane has its room then). */
  const [passageAt, setPassageAt] = useState<Place | null>(null);
  useEffect(() => {
    if (!passageAt) return;
    setPassageAt(null);
    const root = mainRef.current ?? regionRef.current;
    const el = root?.querySelector(placeSelector(passageAt)) ?? root?.querySelector(`[data-verse="${passageAt.verse}"][data-word]`);
    if (!el) return;
    requestAnimationFrame(() => {
      const from = viewportOf()?.scrollTop ?? null;
      const to = scrollToEl(el, "smooth", true);
      // Kept from the first opening: a note opened from another note's peek
      // still returns to where the reader was
      if (from !== null && to !== null) noteReturn.current = { from: noteReturn.current?.from ?? from, to };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [passageAt]);
  /** Phones (#230 → #215, #203's rule): where the reader was before a note
   * scrolled its passage up (`from`), and where it scrolled to (`to`, a
   * spotlight moves it on). Closing the note goes back — unless the reader
   * scrolled meanwhile. */
  const noteReturn = useRef<{ from: number; to: number } | null>(null);
  // ?note=<id> (cross-chapter reference jump) claims the slot on arrival
  const wantedNote = searchParams.get("note");
  useEffect(() => {
    if (!wantedNote) return;
    noteEditor.preload(); // in parallel with the notes list it waits on
    onSideViewChange(wantedNote);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantedNote]);
  // The note editor is its own chunk (M8): fetch it once the chapter has
  // painted and the browser is idle, or at once when a note is about to open
  // (pointer over / focus on a note chip) — opening one then feels instant
  useEffect(() => preloadWhenIdle(noteEditor), []);
  useEffect(() => preloadWhenIdle(bookNotesPanel), []);
  useEffect(() => {
    const onIntent = (e: Event) => {
      if ((e.target as Element | null)?.closest?.(`[${NOTE_OPENER}]`)) noteEditor.preload();
    };
    document.addEventListener("pointerover", onIntent, { passive: true });
    document.addEventListener("focusin", onIntent);
    return () => {
      document.removeEventListener("pointerover", onIntent);
      document.removeEventListener("focusin", onIntent);
    };
  }, []);
  // An open note may have no anchor here (opened, then detached from this
  // chapter) — the all-notes list still has it.
  const openNote =
    notesApi.notes.find((f) => f.id === openNoteId) ??
    allNotes.find((f) => f.id === openNoteId) ??
    null;
  // Chip ↔ page hover (#213)
  const refHover = usePageHover(openNote, noteMarks, chapter, localLookup, spotId);
  const scrollRef = useRef<HTMLDivElement>(null);
  const scrollMode = useScrollMode();
  const strip = useChapterStrip();
  // Chapters run on (#flow). Where this one starts: after the verses the
  // page before already carried (a page turn), else at its first verse.
  // Phones scroll the whole chapter.
  const location = useLocation();
  const flow = location.state as FlowState | null;
  const carried = flow?.flowFrom;
  const flowFrom =
    !scrollMode &&
    typeof carried === "number" &&
    carried > (chapter.verses[0]?.verse ?? 0) &&
    chapter.verses.some((v) => v.verse === carried)
      ? carried
      : null;
  /** Back over chapters the page before carried whole (#flow). */
  const backTo =
    !scrollMode && typeof flow?.from?.book === "string" && typeof flow.from.chapter === "number"
      ? { book: flow.from.book, chapter: flow.from.chapter }
      : null;
  /** Kept on every URL write of ours (?p, ?v, ?note, ?mark). */
  const flowState: FlowState | null =
    flowFrom !== null || backTo ? { ...(flowFrom !== null && { flowFrom }), ...(backTo && { from: backTo }) } : null;
  /** The chapter's own text (the flow may also carry the next one's opening). */
  const mainRef = useRef<HTMLDivElement>(null);
  /** What runs on below this chapter's end, on its last page (ChapterSpill):
   * the next chapter's opening — or, when it fits whole, it and the next
   * one's opening (a chain, same book, MAX_RUN_ON at most). */
  const spillBoxRef = useRef<HTMLDivElement>(null);
  const section0 = useRef<HTMLDivElement>(null);
  const section1 = useRef<HTMLDivElement>(null);
  const section2 = useRef<HTMLDivElement>(null);
  const sectionRefs = [section0, section1, section2];
  const chain: (ChapterRef | null)[] = [];
  for (let i = 0; i < MAX_RUN_ON; i++) {
    const ref = i === 0 ? (scrollMode ? null : nextChapter) : chain[i - 1] && adjacentChapter(chain[i - 1]!, 1, scheme);
    chain.push(ref?.book === chapter.book ? ref : null);
  }
  const [runOns, setRunOns] = useState<(RunOn | null)[]>(() => Array(MAX_RUN_ON).fill(null));
  // Run-on text is needed (fetched, not just read ahead) from the page before
  // the last one: it is ready by the time the reader gets there. A section
  // below a run-on chapter is needed once the one above fit whole.
  const nearEnd = !scrollMode && page >= pageCount - 2;
  const chainLoads = [
    useChapterText(chapter.translationId, chain[0], nearEnd),
    useChapterText(chapter.translationId, chain[1], nearEnd && runOns[0]?.nextFrom === null),
    useChapterText(chapter.translationId, chain[2], nearEnd && runOns[0]?.nextFrom === null && runOns[1]?.nextFrom === null),
  ];
  const chainTexts = chainLoads.map((l) => l.text);
  const reportRunOn = useMemo(
    () =>
      Array.from({ length: MAX_RUN_ON }, (_, i) => (runOn: RunOn | null) =>
        setRunOns((list) => (list[i] === runOn ? list : list.map((x, j) => (j === i ? runOn : x))))),
    [],
  );
  /** A section runs on once the one above it fit whole. */
  const sectionShown = (i: number): boolean =>
    !!chain[i] && !!chainTexts[i] && (i === 0 || (sectionShown(i - 1) && runOns[i - 1]?.nextFrom === null));
  // Where Next goes from the last page: the first chapter not wholly shown,
  // on from its first verse not shown (else from its start)
  let onward: ChapterRef | null = nextChapter;
  let onwardState: FlowState | null = null;
  let lastRunOn: { ref: ChapterRef; runOn: RunOn } | null = null;
  for (let i = 0; i < MAX_RUN_ON && sectionShown(i) && runOns[i]; i++) {
    const ref = chain[i]!;
    const runOn = runOns[i]!;
    lastRunOn = { ref, runOn };
    if (runOn.nextFrom !== null) {
      onward = ref;
      onwardState = { flowFrom: runOn.nextFrom };
      break;
    }
    onward = adjacentChapter(ref, 1, scheme);
    onwardState = null;
  }
  // Near the end, read ahead what runs on to the next chapter's last page
  // (a short psalm is all last page): ready before the reader gets there
  const onwardAfter = onward && adjacentChapter(onward, 1, scheme);
  const lookAhead = nearEnd && onward ? [onward, onwardAfter?.book === onward.book ? onwardAfter : null] : [];
  const lookAheadKey = lookAhead.map((r) => r && `${r.book}.${r.chapter}`).join();
  useEffect(() => {
    if (lookAhead.length) prefetchNeighbours(chapter.translationId, lookAhead);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- lookAheadKey stands for lookAhead
  }, [lookAheadKey, chapter.translationId]);
  // Skipping chapters carried whole: turning back returns to this page
  if (onward && nextChapter && (onward.book !== nextChapter.book || onward.chapter !== nextChapter.chapter))
    onwardState = { ...onwardState, from: { book: chapter.book, chapter: chapter.chapter } };
  /** The first run-on section still on its way (or waiting out the reading
   * quota): a skeleton holds its place on the last page. */
  const pendingAt = chain.findIndex(
    (ref, i) => ref && !chainTexts[i] && chainLoads[i].pending && (i === 0 || (sectionShown(i - 1) && runOns[i - 1]?.nextFrom === null)),
  );
  const pendingSpill = pendingAt >= 0 ? chainLoads[pendingAt] : null;
  const [washHost, setWashHost] = useState<HTMLDivElement | null>(null);
  const [marginHost, setMarginHost] = useState<HTMLDivElement | null>(null);
  // Split width is a per-device ergonomic preference -> localStorage, not DB
  const [noteSize, setNoteSize] = useState(() => {
    if (typeof localStorage === "undefined") return 50;
    const v = Number(localStorage.getItem("notePanelSize"));
    return v >= 20 && v <= 65 ? v : 50;
  });

  function onSplitChange(layout: Record<string, number>, meta: { isUserInteraction: boolean }) {
    if (!meta.isUserInteraction || !openNote) return;
    const reader = layout.reader;
    const note = layout.note;
    if (typeof reader !== "number" || typeof note !== "number") return;
    const pct = (note / (reader + note)) * 100;
    setNoteSize(pct);
    localStorage.setItem("notePanelSize", String(pct));
  }

  const viewportOf = () =>
    scrollRef.current?.querySelector<HTMLElement>('[data-slot="scroll-area-viewport"]') ?? null;

  // Desktop sheet fit (#51): the pane's width (in rem) picks spread vs one
  // column and whether annotation lanes get margin — never a sideways scroll.
  const paneRef = useRef<HTMLDivElement>(null);
  const [pane, setPane] = useState({ width: 0, rem: 16 });
  // Text size (#61) changes the rem without resizing the pane: re-measure
  const textSize = useTextSize();
  const safeInsets = useSafeInsets();
  // The load-error line's place under the foot (paged sheet only)
  useLayoutEffect(() => {
    const box = contentBoxRef.current;
    const region = regionRef.current;
    const ghost = errorGhostRef.current;
    if (!marksFailed || scrollMode || !box || !region || !ghost) return setErrorPlace(null);
    const measure = () => {
      const foot = box.querySelector(".chapter-foot");
      if (!foot) return;
      const top = foot.getBoundingClientRect().bottom - region.getBoundingClientRect().top;
      const fits = ghost.offsetHeight <= region.clientHeight - top;
      // Once in the flow, it stays there for this failure: no flip-flopping
      setErrorPlace((prev) => ({ top, inFlow: Boolean(prev?.inFlow) || !fits }));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    observer.observe(ghost);
    const foot = box.querySelector(".chapter-foot");
    if (foot) observer.observe(foot);
    return () => observer.disconnect();
  }, [marksFailed, scrollMode, textSize]);
  useLayoutEffect(() => {
    const el = paneRef.current;
    if (!el || scrollMode) return;
    const measure = () => {
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      const width = el.clientWidth;
      setPane((p) => (p.width === width && p.rem === rem ? p : { width, rem }));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [scrollMode, textSize]);
  // Side panels (#61): beside the reader only when both fit — at a large text
  // size the note's 35rem minimum would crush the reader, so they become the
  // phone's bottom drawers instead. Measured on the whole reader area (the
  // pane above shrinks when a panel opens).
  const areaRef = useRef<HTMLDivElement>(null);
  const [areaRem, setAreaRem] = useState(0);
  useLayoutEffect(() => {
    const el = areaRef.current;
    if (!el || scrollMode) return;
    const measure = () => {
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      const cs = getComputedStyle(el);
      // Inside the landscape notch's padding (#251)
      setAreaRem((el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)) / rem);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [scrollMode, textSize]);
  const sideInDrawer = scrollMode || (areaRem > 0 && areaRem < SIDE_BY_SIDE_MIN);
  // An open note has the bottom of the screen, half or full
  useHideTabBar(sideInDrawer && !!openNote);
  /** The Notes panel is beside the text. */
  const notesBeside = !sideInDrawer && sideView === "connections" && !openNote;
  // Unmeasured (first paint): assume a roomy pane; the layout effect corrects
  // it before the browser paints.
  const paneRem = pane.width ? pane.width / pane.rem : 120;
  const hasAnnotations = annotationsApi.annotations.length > 0;
  // Annotations off the text (#63): margin boxes only where a real lane
  // fits; otherwise (phones, large text, narrow panes) each prints as a line
  // under its verse. Note chips alone get a narrower rail.
  const marginBoxes =
    !scrollMode && hasAnnotations && boxesFitLane(sheetLayout(paneRem, LANE), pane.rem);
  const layout = sheetLayout(
    paneRem,
    marginBoxes ? LANE : !scrollMode && noteMarks.length > 0 ? RAIL : 0,
  );
  const inlineAnnotations = scrollMode ? annotationBoxesOpen : !marginBoxes;

  // First-use hint: until dismissed, or until the reader has anything
  const [hintDone, setHintDone] = useState(true);
  useEffect(() => setHintDone(readHintDone()), []);
  const loaded = highlightsLoaded && annotationsApi.loaded && allNotesLoaded;
  const hasStudy =
    highlights.length > 0 || annotationsApi.annotations.length > 0 || allNotes.length > 0;
  function dismissHint() {
    setHintDone(true);
    try {
      localStorage.setItem(HINT_DONE_KEY, "1");
    } catch {
      // storage blocked: hidden for this visit only
    }
  }
  useEffect(() => {
    if (loaded && hasStudy && !hintDone) dismissHint();
  }, [loaded, hasStudy, hintDone]);
  // Not while a load failed: "nothing yet" would be a guess
  const firstUseHint = loaded && !hasStudy && !hintDone && !marksFailed && !allNotesFailed;

  /** A note on the selected words, about the chapter they stand in. */
  async function addNote(anchor: Anchor) {
    const created = await notesApi.add({ ...anchor, about: aboutChapter(anchor.book, anchor.chapter, translation.abbreviation) });
    if (created) setOpenNoteId(created.id);
  }

  /** Bring a reference into view and spotlight it (#210) — one look for
   * every path. Desktop flips to its page (transform cancels out of both
   * rects, so the page math works from any current page); phones scroll it
   * to the upper third of the pane. */
  function jumpToSpot(spot: string) {
    const el = spotEl(spot);
    const target = el ? pageOf(el, stride) : null;
    if (scrollMode && el) {
      const to = scrollToEl(el, "smooth", !!openNoteId);
      if (noteReturn.current && to !== null) noteReturn.current.to = to;
    }
    else if (target !== null) {
      wantedPage.current = null;
      wantedVerse.current = null;
      setAnimate(true);
      setPage(Math.max(0, Math.min(target, pageCount - 1)));
    }
    setFlash(null); // another reference replaces the verse spotlight
    setSpotId(spot);
    // Phones: the note drawer would cover the spotlit words — it peeks
    if (sideInDrawer) peekNote();
  }

  /** A reference's first word, in this chapter's own text (a page can
   * carry the next chapter too — verse numbers repeat). Null until it can
   * be placed (notes or the versification map still loading). */
  function spotEl(spot: string): Element | null {
    const place = resolveSpot(spot, noteMarks, chapter, localLookup);
    return place ? ((mainRef.current ?? regionRef.current)?.querySelector(spotStartSelector(place)) ?? null) : null;
  }

  /** Desktop page holding an element (transform cancels out of both rects,
   * so this works from any current page); null before measurement. */
  function pageOf(el: Element, pageStride: number): number | null {
    return pageReader(contentRef.current, pageStride)?.(el) ?? null;
  }

  /** Phones: scroll an element to the upper third of what is seen between the
   * floating rows — near its top when the note peeks over the lower part (`peek`, #215). Not
   * scrollIntoView: it would also scroll the locked body. */
  function scrollToEl(el: Element, behavior: ScrollBehavior, peek = notePeek && !!openNoteId): number | null {
    const vp = viewportOf();
    if (!vp) return null;
    const top = el.getBoundingClientRect().top - vp.getBoundingClientRect().top + vp.scrollTop;
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    const bars = barSpace();
    const inset = bars.top + passageInset(vp.clientHeight - bars.top - bars.bottom, peek, rem);
    const to = Math.min(Math.max(0, top - inset), vp.scrollHeight - vp.clientHeight);
    vp.scrollTo({ top: to, behavior });
    return to;
  }

  /** First word of a stored verse. */
  const verseEl = (verse: number) =>
    (mainRef.current ?? contentRef.current)?.querySelector(`[data-verse="${verse}"][data-word]`) ?? null;

  /** References-table click on a selection: spotlight it (click again to
   * end). Same chapter jumps in place, another chapter navigates with the
   * note kept open and the same spotlight on arrival. */
  function showAnchor(a: NoteAnchor) {
    if (!openNoteId) return;
    const markId = noteMarkId({ noteId: openNoteId, id: a.id });
    if (spotId === markId) {
      setSpotId(null);
      return;
    }
    // Another translation's anchor here is drawn at verse level (#159), at
    // its number in this translation (#163: WEB Mal 4:5 is BPH Mal 3,23)
    const mark = noteMarks.find((m) => noteMarkId(m) === markId);
    const home = a.translationId === chapter.translationId;
    const here = home ? a.book === chapter.book && a.chapter === chapter.chapter : !!mark;
    const there = home
      ? a.chapter
      : (localize?.fromTranslation({ book: a.book, chapter: a.chapter, verse: a.startVerse }, a.translationId)?.ref.chapter ?? a.chapter);
    // A mark in the verses the page before carried (#flow): open the
    // chapter whole, where it is
    if (here && (flowFrom === null || (mark?.startVerse ?? a.startVerse) >= flowFrom)) jumpToSpot(markId);
    else navigate(`/read/${a.book}/${there}?note=${openNoteId}&mark=${encodeURIComponent(markId)}`);
  }

  /** A text reference (#210): its row in the overview (`toggle`: a second
   * click ends it) or a chip's "Show in Bible" — the same spotlight as a
   * selection's, keyed by its canonical href. `at`: where the reading
   * translation has it; "Read in WEB" switches translation on the way. On
   * a phone the drawer folds to its bar, never closes. */
  function readRef(ref: ScriptureRef, at: ScriptureRef, translationId?: string, toggle = false) {
    const spot = openNoteId ? refSpot(openNoteId, ref) : null;
    if (translationId) {
      localStorage.setItem("translationId", translationId);
    } else if (spot) {
      if (toggle && spotId === spot) {
        setSpotId(null);
        return;
      }
      const place = resolveSpot(spot, noteMarks, chapter, localLookup);
      if (place && (flowFrom === null || place.start >= flowFrom)) {
        jumpToSpot(spot);
        return;
      }
    }
    navigate(readHref(at, openNoteId ?? undefined, spot ? spotParam(spot) : undefined));
  }

  /** The overview's location tags (#214): where each reference's spot
   * lands — this page, another page, or (the overview's own call) another
   * chapter. Read at render: a page turn or reflow re-renders the panel. */
  const refLocator: RefLocator = {
    book: chapter.book,
    chapter: chapter.chapter,
    page: scrollMode ? null : page,
    pageOf: (spot) => {
      const place = resolveSpot(spot, noteMarks, chapter, localLookup);
      if (!place || (flowFrom !== null && place.start < flowFrom)) return undefined;
      if (scrollMode) return null;
      const el = stride ? spotEl(spot) : null;
      return (el && pageOf(el, stride)) ?? undefined;
    },
  };

  /** The foot's "1 more on p. 2 →" (#226): the open note's marks on other
   * pages of this chapter (read at render, like the tags above). */
  const more = (() => {
    if (scrollMode || !openNoteId || !stride) return null;
    const root = mainRef.current ?? regionRef.current;
    const pages = noteMarks
      .filter((m) => m.noteId === openNoteId && (flowFrom === null || m.startVerse >= flowFrom))
      .map((m) => {
        const el = root?.querySelector(`[data-verse="${m.startVerse}"][data-word="${m.verseLevel ? 0 : m.startWord}"]`);
        return el ? pageOf(el, stride) : null;
      });
    const found = moreRefs(pages, page);
    if (!found || found.page >= pageCount) return null;
    const vars = { count: found.count, page: found.page + 1 };
    return {
      label: t("reader.moreOnPage", vars),
      short: t("note.tagPage", vars),
      name: t("reader.moreOnPageName", vars),
      back: found.back,
      onTurn: () => goToPage(found.page),
    };
  })();

  // Consume ?mark once the chapter's marks are rendered and measured: a
  // selection's id, or a text reference's href (with ?note)
  const wantedMark = searchParams.get("mark");
  useEffect(() => {
    if (!wantedMark || (!scrollMode && stride === 0)) return;
    const spot = spotFromParam(wantedMark, wantedNote);
    const el = spot && spotEl(spot);
    if (!spot || !el) return; // notes or the map still loading — retried when they land
    jumpToSpot(spot);
    setSearchParams(
      (params) => {
        params.delete("mark");
        // Both came at once: these params are as old as the verse jump's
        if (scrollMode) params.delete("v");
        return params;
      },
      { replace: true, state: flowState },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantedMark, stride, scrollMode, noteMarks.length, localize]);


  function closeConnections() {
    keepNotesOpen(false);
    onSideViewChange(null);
  }

  function closeNote() {
    setOpenNoteId(null);
    setSpotId(null);
    const back = noteReturn.current;
    noteReturn.current = null;
    const vp = scrollMode ? viewportOf() : null;
    if (back && vp && returnsTo(vp.scrollTop, back)) vp.scrollTo({ top: back.from, behavior: "smooth" });
    if (searchParams.has("note")) {
      setSearchParams(
        (params) => {
          params.delete("note");
          return params;
        },
        { replace: true, state: flowState },
      );
    }
  }

  const chapterKey = `${chapter.translationId}/${chapter.book}.${chapter.chapter}`;

  // Before the measure effect below (same commit): pick up the URL's page
  useLayoutEffect(() => {
    const wanted = parsePageParam(searchParams.get("p"));
    wantedPage.current = wanted;
    wantedVerse.current = null;
    writtenP.current = searchParams.get("p");
    setAnimate(false);
    setPage(wanted === "last" ? 0 : wanted);
    setRovingVerse(null);
    readingPlace.current = null;
    placePage.current = null;
    // The reference spotlight ends with its chapter (#190)
    setFlash(null);
    setSpotId(null);
    // Phones: a new chapter starts at the top
    if (scrollMode) viewportOf()?.scrollTo({ top: 0 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chapterKey]);

  // …unless its tab, Back or opening the app led here: then where it was left.
  // After the effect above, before the verse jump below (a link wins)
  const readTab = useTabSpot("read");
  // Also turned on its side, while its text is too large for pages. (A place
  // from before this mount: the box for the panels was put around it, read.tsx)
  const fromPhone = useRef(placeRef?.current != null);
  if (useTabPhone()) fromPhone.current = true;
  const landed = useReadingSpot({ on: scrollMode && fromPhone.current, chapterKey, textRef: contentRef, viewportOf, tab: readTab, textSize, placeRef });
  // Turned on its side: the page with the verse that was being read
  useLayoutEffect(() => {
    const verse = placeRef?.current;
    if (scrollMode || verse == null) return;
    readingPlace.current = { verse, word: 0 };
    wantedVerse.current = verse;
    setVerseTick((t) => t + 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- as the layout changes
  }, [scrollMode]);

  // Layout effect: measured + resolved before paint, so arriving on page 3
  // (or the last page) never flashes page 1 first
  useLayoutEffect(() => {
    if (!scrollMode) return;
    // One long column: a single "page"; prev/next go straight to chapters
    setPage(0);
    setStride(0);
    setPageCount(1);
  }, [chapterKey, scrollMode, layout.columns, textSize, flowFrom]);
  useMeasure(
    () => [scrollMode ? null : contentRef.current],
    (reason) => {
      const content = contentRef.current;
      if (!content || scrollMode) return;
      // One read phase (late: after the ink's pure reads). The chapter's own
      // pages: the next chapter's opening (#flow) only fills the last one,
      // so it is hidden while the extent is read, and left out of the count
      const spill = spillBoxRef.current;
      if (spill) spill.style.display = "none";
      const gap = parseFloat(getComputedStyle(content).columnGap || "0") || 0;
      const width = content.clientWidth;
      const scrollWidth = content.scrollWidth;
      if (spill) spill.style.display = "";
      if (reason === "fonts") {
        // Webfont swap rewraps the text: the page count changes, and a
        // wanted verse can move to another page without changing the count
        setFontTick((t) => t + 1);
        if (wantedVerse.current !== null) setVerseTick((t) => t + 1);
      }
      if (width === 0) return;
      const nextStride = width + gap;
      setStride(nextStride);
      setPageCount(Math.max(1, Math.ceil((scrollWidth + gap) / nextStride)));
    },
    [chapterKey, scrollMode, layout.columns, textSize, flowFrom],
    { late: true },
  );

  // Verse jump (#53): `?v=` (link, or the jump box — same chapter too).
  // After the chapterKey effect above, which clears any previous target.
  const verseParam = searchParams.get("v");
  useLayoutEffect(() => {
    const range = parseVerseParam(verseParam);
    const target = range && targetVerses(chapter.verses.map((v) => v.verse), range);
    if (!target) return;
    wantedVerse.current = target.start;
    // The jumped-to verses stay lit (#190) — a plain go-to-verse only: a
    // note's reference (?mark) lands here too, then gets the spotlight
    if (!searchParams.has("mark")) {
      setFlash(target);
      setSpotId(null); // replaces a reference's spotlight
    }
    setVerseTick((t) => t + 1);
    if (scrollMode) {
      const el = verseEl(target.start);
      if (el) {
        scrollToEl(el, "auto");
        landed(el, target.start);
      }
      // Phones have no ?p to normalize to: just drop ?v
      setSearchParams(
        (params) => {
          params.delete("v");
          return params;
        },
        { replace: true, state: flowState },
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [verseParam, chapterKey]);

  useLayoutEffect(() => {
    if (scrollMode || stride === 0) return;
    // A wanted verse picks the page (beats ?p) once its words are laid out
    const verse = wantedVerse.current;
    const el = verse !== null ? verseEl(verse) : null;
    const versePage = el ? pageOf(el, stride) : null;
    if (versePage !== null) wantedPage.current = versePage;
    const wanted = wantedPage.current;
    setPage((p) => resolvePage(wanted ?? p, pageCount));
    setResolvedKey(chapterKey);
  }, [pageCount, stride, chapterKey, scrollMode, verseTick]);

  // The reference spotlight stays until the next click or tap (not a page
  // turn), Escape, chapter change or another reference (#190) — no timer
  useSpotlightEnd(flash !== null || spotId !== null, () => {
    setFlash(null);
    setSpotId(null);
  });
  /** The spotlit verses as the UI writes them ("Joh 3,14–15"). */
  const spotLabel =
    spotPlace &&
    chipLabel(
      {
        book: chapter.book,
        chapter: chapter.chapter,
        verse: spotPlace.start,
        ...(spotPlace.end > spotPlace.start && { endVerse: spotPlace.end }),
      },
      bookLocale(i18n.language),
    );
  /** "Vis alt" (#210): the spotlight ends; focus, which was on the line,
   * goes to the text (phones: the folded note's bar). */
  function endSpot() {
    setFlash(null);
    setSpotId(null);
    requestAnimationFrame(() =>
      (sideInDrawer && notePeek ? peekRef.current : focusText())?.focus({ preventScroll: true }),
    );
  }
  const spotExit = spotLabel
    ? { label: t("reader.spotShowing", { ref: spotLabel }), short: spotLabel, showAll: t("reader.spotShowAll"), onEnd: endSpot }
    : null;
  const showAll = (size = "min-h-11") => spotExit && (
    <button
      type="button"
      data-spot-exit=""
      data-spot-own=""
      onClick={spotExit.onEnd}
      className={cn("-mx-1 inline-flex shrink-0 items-center rounded-sm px-1 font-medium text-foreground underline decoration-muted-foreground/40 underline-offset-2", size, focusRing)}
    >
      {spotExit.showAll}
    </button>
  );
  /** The note drawer's snaps (#215): [peek, full]. */
  const notePeekPoint = peekPoint(scrollMode, !!spotExit, safeInsets.bottom, pane.rem);
  const noteSnaps = useMemo(() => [notePeekPoint, NOTE_FULL], [notePeekPoint]);
  /** Phones: the note's drawer is open, peek or full. */
  const noteDrawer = sideInDrawer && scrollMode && !!openNote;

  // Mirror the page into the URL (replace, no history spam) and lastRead
  useEffect(() => {
    if (scrollMode || resolvedKey !== chapterKey) return;
    // Still growing into a wanted page (annotations/webfonts re-measure):
    // don't record the transient clamp
    const wanted = wantedPage.current;
    if (typeof wanted === "number" && wanted !== page) return;
    const want = page > 0 ? String(page + 1) : null;
    // From the live URL: the hook's params lag behind ?mark/?note edits
    const params = new URLSearchParams(window.location.search);
    // Landed on a ?v verse: normalize to its ?p (#53)
    if (writtenP.current !== want || params.has("v")) {
      writtenP.current = want;
      if (want) params.set("p", want);
      else params.delete("p");
      params.delete("v");
      setSearchParams(params, { replace: true, state: flowState });
    }
    try {
      localStorage.setItem("lastRead", lastReadValue(chapter, page));
      notePage(chapter, page); // Recent's "Continue" lands on it too (#142)
    } catch {
      // storage blocked: only the launch page is lost
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, resolvedKey, chapterKey, scrollMode, verseTick]);

  /** ← from the first page opens the previous chapter on its LAST page
   * (#52); phones scroll, so they start the chapter at the top. */
  /** The reader turned the page (keys, arrows) — a focused verse follows to
   * the new page. Any other page change (reflow) turns to the focus instead. */
  const userTurn = useRef(false);

  // Crossing into a chapter is one more page turn: the sheet slides the
  // same way (a view transition, app.css), unless motion is reduced. Driven
  // here, not by the router's viewTransition: the new sheet is captured only
  // once it is laid out on its landing page with its ink (chapterReady
  // below), so it never blinks in after the slide.
  const [sliding, setSliding] = useState(false);
  const turnSeq = useRef(0);
  const readyWait = useRef<{ key: string; resolve: () => void } | null>(null);
  const turnFrom = useRef<{ dir: "prev" | "next"; stride: number; box: Span } | null>(null);
  /** The slide's travel + clip (app.css vars on <html>), from the old text
   * box and the new one (phones: the whole pane, no vars). */
  function setTurnGeometry(newBox: Span | undefined) {
    const root = document.documentElement.style;
    const from = turnFrom.current;
    const sheet = regionRef.current?.parentElement?.getBoundingClientRect();
    if (!from || !newBox || !sheet) {
      for (const v of ["--turn-distance", "--turn-clip-left", "--turn-clip-right"]) root.removeProperty(v);
      return;
    }
    const { distance, clip } = crossingSlide(from.dir, from.stride, from.box, newBox);
    root.setProperty("--turn-distance", `${distance}px`);
    root.setProperty("--turn-clip-left", `${Math.max(0, clip.left - sheet.left)}px`);
    root.setProperty("--turn-clip-right", `${Math.max(0, sheet.right - clip.right)}px`);
  }
  async function crossTo(target: ChapterRef, dir: "prev" | "next", landing?: number | "last", state?: FlowState | null) {
    const href = chapterHref(target, landing);
    const seq = ++turnSeq.current;
    // Going on: the chapter after the target runs on to its last page (#flow)
    // — a short one (a psalm) is all last page, so read it ahead now
    const after = dir === "next" && !scrollMode ? adjacentChapter(target, 1, scheme) : null;
    const runsOnTo = after?.book === target.book ? after : null;
    prefetchNeighbours(chapter.translationId, [runsOnTo], { needed: true });
    // Normally read ahead already; else fetched now, while the page stays live
    await Promise.race([
      Promise.allSettled([warmChapter(chapter.translationId, target), chapterArriving(chapter.translationId, runsOnTo)]),
      wait(CROSS_WAIT_MS),
    ]);
    if (seq !== turnSeq.current) return; // the reader went on meanwhile
    const go = () => navigate(href, { state: state ?? null });
    const slide =
      // A phone's text lies under floating rows: it changes at once
      !window.matchMedia(SCROLL_MODE_QUERY).matches &&
      typeof document.startViewTransition === "function" &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!slide) {
      go();
      return;
    }
    const root = document.documentElement;
    root.dataset.chapterTurn = dir;
    // Paged: inside the text box, one page stride, like a page turn
    // (crossingSlide). Set for the old box now; the new one refines it once
    // laid out (below), before the slide starts.
    const box = contentBoxRef.current?.getBoundingClientRect();
    turnFrom.current = stride > 0 && box ? { dir, stride, box: { left: box.left, right: box.right } } : null;
    setTurnGeometry(turnFrom.current?.box);
    // Margin ink waits out the slide, as on a page turn (also in the old shot)
    flushSync(() => setSliding(true));
    const key = `${chapter.translationId}/${target.book}.${target.chapter}`;
    const turn = document.startViewTransition(
      () =>
        new Promise<void>((resolve) => {
          const done = () => {
            window.clearTimeout(timer);
            if (readyWait.current?.resolve === done) readyWait.current = null;
            resolve();
          };
          const timer = window.setTimeout(done, CROSS_WAIT_MS);
          readyWait.current = { key, resolve: done };
          go();
        }),
    );
    void turn.finished.finally(() => {
      if (seq !== turnSeq.current) return;
      delete root.dataset.chapterTurn;
      setSliding(false);
    });
  }
  // The crossing's new sheet is ready: on its landing page, marks loaded
  // and measured (all in layout effects, so before this one)
  useLayoutEffect(() => {
    const wanted = readyWait.current;
    if (!wanted || wanted.key !== chapterKey || !loaded) return;
    if (!scrollMode && resolvedKey !== chapterKey) return;
    const box = contentBoxRef.current?.getBoundingClientRect();
    if (turnFrom.current && box && !scrollMode) setTurnGeometry({ left: box.left, right: box.right });
    wanted.resolve();
  });

  // The end of a chapter that scrolls (ChapterEnd): the step stays where it is
  // and says so while its chapter is on its way, or when it didn't come
  const [endState, setEndState] = useState<EndState>(null);
  const endSeq = useRef(0);
  const steppedTo = useRef<string | null>(null);
  async function stepFromEnd(target: ChapterRef, dir: "prev" | "next") {
    const seq = ++endSeq.current;
    if (!chapterHere(chapter.translationId, target)) {
      setEndState({ dir, failed: false });
      try {
        await loadChapter(chapter.translationId, target, chapterHref(target));
      } catch (err) {
        if (seq !== endSeq.current) return;
        // Else its own page says why (not in this translation, sign in, wait)
        if (failsInPlace(err, navigator.onLine)) return setEndState({ dir, failed: true });
      }
      if (seq !== endSeq.current) return; // the reader went elsewhere meanwhile
    }
    steppedTo.current = `${chapter.translationId}/${target.book}.${target.chapter}`;
    void crossTo(target, dir);
  }
  // Arrived: the focus was on a button at the end of the page before
  useEffect(() => {
    if (steppedTo.current === chapterKey) {
      focusText()?.focus({ preventScroll: true });
      announce(refLabel(chapter));
    }
    steppedTo.current = null;
    return () => {
      // eslint-disable-next-line react-hooks/exhaustive-deps -- a counter: the latest is meant
      endSeq.current++;
      setEndState(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chapterKey]);

  function goPrev() {
    userTurn.current = true;
    if (!scrollMode && page > 0) {
      wantedPage.current = null;
      wantedVerse.current = null;
      setAnimate(true);
      setPage(page - 1);
    } else if (backTo ?? prevChapter) {
      // Back onto the page we came from: laid out as it was (#flow)
      const back = (backTo ?? prevChapter)!;
      void crossTo(back, "prev", scrollMode ? 0 : "last", flowStarts.get(`${chapter.translationId}/${back.book}.${back.chapter}`) ?? null);
    }
  }

  function goNext() {
    userTurn.current = true;
    if (!scrollMode && page < pageCount - 1) {
      wantedPage.current = null;
      wantedVerse.current = null;
      setAnimate(true);
      setPage(page + 1);
    } else if (onward) {
      // On from the verses this page already carried (#flow)
      void crossTo(onward, "next", undefined, onwardState);
    }
  }

  const flowKey = JSON.stringify(flowState);
  useEffect(() => {
    flowStarts.set(chapterKey, flowState);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- flowKey stands for flowState
  }, [chapterKey, flowKey]);

  /** "John 4" — localized book names where the UI has them (#52). */
  const refLabel = (r: ChapterRef) =>
    `${nameOf(r.book)} ${r.chapter}`;
  /** A label that ends on a chapter ("Næste: Apostlenes Gerninger 1"): its
   * words before the number may be cut short on a narrow button (#238). */
  const placeIn = (label: string, r: ChapterRef | null) => {
    const num = r ? ` ${r.chapter}` : "";
    return r && label.endsWith(num) ? { book: label.slice(0, -num.length), chapter: String(r.chapter) } : undefined;
  };
  const onFirstPage = scrollMode || page === 0;
  const onLastPage = scrollMode || page >= pageCount - 1;
  /** At a boundary the control says where it goes; inside, it's a page turn. */
  const prevTarget = onFirstPage ? (backTo ?? prevChapter) : null;
  const nextTarget = onLastPage ? onward : null;
  // "World English Bible · Public domain" (#66) — the API's PUBLIC DOMAIN in
  // the UI language; other copyright lines are the publisher's own words
  const copyright = chapter.copyright && /^public domain$/i.test(chapter.copyright.trim())
    ? t("reader.publicDomain")
    : chapter.copyright;
  // The name only where the notice doesn't already say it (NIV's and NKJV's
  // do; BPH's "© 2015 by Biblica" and "Public domain" don't): one wording
  // at every width
  const named = (n: string) => !!chapter.copyright && chapter.copyright.toLowerCase().includes(n.toLowerCase());
  const nameInNotice = named(translationInfo(translation.abbreviation)?.name ?? translation.name) || named(translation.name);
  const credit = [nameInNotice ? null : translation.name, copyright].filter((part): part is string => !!part);
  // The credit leads to the translation's full copyright entry (ToS §7.2);
  // the text's source is cited after it (API.Bible Starter plan)
  const creditLink = {
    href: `/copyright#${encodeURIComponent(translation.abbreviation)}`,
    more: t("copyright.linkFor", { abbr: translation.abbreviation }),
    // The copyright page's Back names it: "Back to John 3"
    from: `${nameOf(chapter.book)} ${chapter.chapter}`,
  };
  const source = chapter.source === "api.bible"
    ? { label: t("copyright.via"), href: API_BIBLE_URL, more: t("copyright.newTab") }
    : undefined;
  /** ":1–11" — the verses on this page (one verse: ":16"); "," in Danish. */
  const verseSpan = pageVerses
    ? `${sep}${pageVerses.first}${pageVerses.last !== pageVerses.first ? `–${pageVerses.last}` : ""}`
    : "";
  /** The last page also carries the next chapter's opening (#flow): the
   * range runs on into it, "2:23–3:4", like a printed running head. */
  const runsOn = !scrollMode && pageVerses && page >= pageCount - 1 ? lastRunOn : null;
  /** "John 3:1–11" (announced), and the bar's bookless "3:1–11" — the book
   * is in the top bar already, like a printed Bible's running head. */
  const shortRange =
    runsOn && pageVerses
      ? `${chapter.chapter}${sep}${pageVerses.first}–${runsOn.ref.chapter}${sep}${runsOn.runOn.toLabel}`
      : `${chapter.chapter}${verseSpan}`;
  const rangeLabel = `${nameOf(chapter.book)} ${shortRange}`;
  /** Every chapter on this spread (#146): the strip marks them all, the
   * address says "Salmerne 23–24". */
  const spreadEnd = runsOn ? runsOn.ref.chapter : null;
  useEffect(() => {
    onSpreadEnd?.(spreadEnd);
  }, [spreadEnd, onSpreadEnd]);

  // Running foot ends: just "‹ Previous" / "Next ›" — crossing into the
  // next chapter is one more page turn (the accessible name says where it
  // lands). Leaving the BOOK is news (#147): "Next: John 1" in words, its
  // name the same.
  const crossName = (dir: "prev" | "next", target: ChapterRef) =>
    t(`reader.${dir}Into`, { ref: refLabel(target) });
  const pagedLabel = (dir: "prev" | "next", target: ChapterRef | null) =>
    target && target.book !== chapter.book ? crossName(dir, target) : t(`reader.${dir}`);
  // A note with verses open (#213): [ / ] step its verses, so the buttons at
  // the chapter's end don't claim them
  const keysStepRefs = !!openNote && (openNote.refs?.length ?? 0) + openNote.anchors.length > 0;
  const endStep = (dir: "prev" | "next", target: ChapterRef | null): EndStep | null =>
    target && {
      ref: refLabel(target),
      newBook: target.book !== chapter.book,
      hintKey: keysStepRefs ? "" : dir === "prev" ? "[" : "]",
      onClick: () => void stepFromEnd(target, dir),
    };
  const prevLabel = pagedLabel("prev", prevTarget);
  const nextLabel = pagedLabel("next", nextTarget);
  const prevButton: FootButton = {
    label: prevLabel,
    name: prevTarget ? crossName("prev", prevTarget) : t("reader.prevPage"),
    hintKey: "←",
    keys: "ArrowLeft PageUp",
    disabled: onFirstPage && !prevTarget,
    onClick: goPrev,
    place: placeIn(prevLabel, prevTarget),
  };
  const nextButton: FootButton = {
    label: nextLabel,
    name: nextTarget ? crossName("next", nextTarget) : t("reader.nextPage"),
    hintKey: "→",
    keys: "ArrowRight PageDown",
    disabled: onLastPage && !nextTarget,
    onClick: goNext,
    place: placeIn(nextLabel, nextTarget),
  };

  /** Desktop: jump to a page (Home/End). */
  function goToPage(target: number) {
    if (scrollMode || target === page) return;
    wantedPage.current = null;
    wantedVerse.current = null;
    setAnimate(true);
    setPage(target);
  }

  /** F6 (#65): focus moves between the text and the open side panel. */
  function cycleFocus() {
    const aside = areaRef.current?.querySelector<HTMLElement>("aside");
    const active = document.activeElement;
    if (aside && !aside.contains(active)) {
      const target =
        aside.querySelector<HTMLElement>("[data-panel-focus]") ??
        aside.querySelector<HTMLElement>('[contenteditable="true"]') ??
        aside.querySelector<HTMLElement>("input, button, a[href]");
      target?.focus({ preventScroll: true });
      return;
    }
    const verse = contentRef.current?.querySelector<HTMLElement>(`[${VERSE_FOCUS}][tabindex="0"]`);
    (verse ?? contentRef.current)?.focus({ preventScroll: true });
  }

  // Touch swipe turns the page (tablets in the paged layout). Touch events:
  // nothing scrolls sideways here, so a horizontal flick is ours alone.
  const turnRef = useRef({ goPrev, goNext, toolOn: false });
  turnRef.current = { goPrev, goNext, toolOn: tool.kind !== "select" };
  useEffect(() => {
    const el = paneRef.current;
    if (!el || scrollMode) return;
    let start: { x: number; y: number; at: number } | null = null;
    const onStart = (e: TouchEvent) => {
      const t = e.touches[0];
      const target = e.target as HTMLElement;
      // Not from a box/chip/editor/button — those own their touches
      start =
        e.touches.length === 1 && !target.closest("[data-ink-box], button, a, input, textarea, [contenteditable]")
          ? { x: t.clientX, y: t.clientY, at: Date.now() }
          : null;
    };
    const onEnd = (e: TouchEvent) => {
      const s = start;
      start = null;
      const t = e.changedTouches[0];
      // A tool's stroke is a drag over words, never a page turn
      if (!s || !t || turnRef.current.toolOn) return;
      const dx = t.clientX - s.x;
      const dy = t.clientY - s.y;
      if (Math.abs(dx) < 50 || Math.abs(dx) < 1.5 * Math.abs(dy) || Date.now() - s.at > 800) return;
      // A selection being made (its menu is up) is a drag, not a flick
      if (document.querySelector("[role='menu'][data-open]")) return;
      if (dx < 0) turnRef.current.goNext();
      else turnRef.current.goPrev();
    };
    el.addEventListener("touchstart", onStart, { passive: true });
    el.addEventListener("touchend", onEnd, { passive: true });
    return () => {
      el.removeEventListener("touchstart", onStart);
      el.removeEventListener("touchend", onEnd);
    };
  }, [scrollMode]);

  // Wheel and trackpad read on (see wheel-turn.ts): one page per gesture,
  // down/right = next. Nothing in the paged sheet scrolls, so the wheel is
  // free — except over something that scrolls itself (a long margin note),
  // zoom (Ctrl/⌘+wheel), or mid-drag (a selection or a tool's stroke).
  // Not passive: a sideways swipe would otherwise go back in history.
  useEffect(() => {
    const el = paneRef.current;
    if (!el || scrollMode) return;
    const feed = wheelTurner();
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey || e.buttons !== 0) return;
      if (scrollsItself(e.target as Element, el, e.deltaX, e.deltaY)) return;
      // An open menu or popover keeps the page still under it
      if (document.querySelector("[role='menu'][data-open]")) return;
      e.preventDefault();
      const turn = feed(e);
      if (turn === "next") turnRef.current.goNext();
      else if (turn === "prev") turnRef.current.goPrev();
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [scrollMode]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "F6" && !event.altKey && !event.ctrlKey && !event.metaKey && !sideInDrawer) {
        event.preventDefault(); // browser's own F6 = address bar
        cycleFocus();
        return;
      }
      if (ignoreShortcut(event)) return; // typing, modifiers, open modal
      // Esc puts a palette tool down (Select again) — once no menu wants it
      if (event.key === "Escape" && tool.kind !== "select" && !document.querySelector("[role='menu'][data-open]")) {
        setToolPick((p) => ({ ...p, kind: "select" }));
        return;
      }
      // Pen on: 1–5 pick its style (text, box, underline, circle, bracket)
      if (tool.kind === "annotate" && /^[1-5]$/.test(event.key)) {
        setToolPick((p) => ({ ...p, pen: PEN_STYLES[Number(event.key) - 1] }));
        return;
      }
      // Highlighter on: 1–6 pick its colour (the palette's order)
      if (tool.kind === "highlight" && /^[1-6]$/.test(event.key)) {
        setToolPick((p) => ({ ...p, color: HIGHLIGHT_COLORS[Number(event.key) - 1] }));
        return;
      }
      // A note open (#213): [ / ] step its verses, else the chapters
      if ((event.key === "[" || event.key === "]") && openNoteId && stepRef(event.key === "]" ? 1 : -1)) return;
      // Chapters (#65): [ / ] — the chapter's start, both ways
      if (event.key === "[" && prevChapter) void crossTo(prevChapter, "prev");
      if (event.key === "]" && nextChapter) void crossTo(nextChapter, "next");
      if (scrollMode) return; // no pages to turn; arrows stay native
      // Palette tools: V puts down; Shift + the menu's own letter picks one
      // (Shift so a stray key never drops the reader into a mode)
      const pick = event.key === "v" && !event.shiftKey ? "select" : TOOL_KEYS[event.key];
      if (pick) {
        event.preventDefault();
        setToolPick((p) => ({ ...p, kind: pick }));
        return;
      }
      if (event.key === "ArrowLeft" || event.key === "PageUp") {
        event.preventDefault();
        goPrev();
      }
      if (event.key === "ArrowRight" || event.key === "PageDown") {
        event.preventDefault();
        goNext();
      }
      if (event.key === "Home" || event.key === "End") {
        userTurn.current = true;
        goToPage(event.key === "Home" ? 0 : pageCount - 1);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // Paged reader (#65): focus on a hidden page turns to that page. The sheet
  // is overflow-clipped — the browser's own scroll-into-view would shift it
  // sideways, so that scroll is undone.
  useEffect(() => {
    const content = contentRef.current;
    if (!content || scrollMode) return;
    const clips = [regionRef.current?.parentElement, contentBoxRef.current].filter(
      (el): el is HTMLElement => !!el,
    );
    const unscroll = () => {
      for (const el of clips) if (el.scrollLeft || el.scrollTop) el.scrollTo(0, 0);
    };
    const onFocusIn = (e: FocusEvent) => {
      unscroll();
      const target = e.target as HTMLElement;
      if (target === content) return;
      const p = pageOf(target, stride);
      if (p !== null && p !== page && p < pageCount) goToPage(p);
    };
    content.addEventListener("focusin", onFocusIn);
    for (const el of clips) el.addEventListener("scroll", unscroll);
    return () => {
      content.removeEventListener("focusin", onFocusIn);
      for (const el of clips) el.removeEventListener("scroll", unscroll);
    };
  });

  // One scrolling column: focus moved by a key is never behind a floating row
  useEffect(() => {
    const content = contentRef.current;
    if (!content || !scrollMode) return;
    const onFocusIn = (e: FocusEvent) => {
      const el = e.target as HTMLElement;
      if (el === content || !el.matches(":focus-visible")) return;
      // A verse's number stands for the whole verse
      const verse = el.getAttribute(VERSE_FOCUS);
      const last = verse && [...content.querySelectorAll(`[data-verse="${verse}"][data-word]`)].at(-1);
      if (!last) return scrollWithin(el, "nearest");
      const whole = document.createRange();
      whole.setStartBefore(el);
      whole.setEndAfter(last);
      scrollWithin(el, "nearest", whole);
    };
    content.addEventListener("focusin", onFocusIn);
    return () => content.removeEventListener("focusin", onFocusIn);
  }, [scrollMode]);

  // Reading place (#66): the first verse on the page the reader chose. A
  // reflow (panel opened/closed, pane resized, text size, annotations laid
  // in) turns to the page that now holds it instead of keeping the page
  // number. A focused verse wins (#65, below). Also feeds the folio range.
  useLayoutEffect(() => {
    const content = contentRef.current;
    if (!content || scrollMode || stride === 0 || resolvedKey !== chapterKey) return;
    const sig = `${chapterKey}|${stride}|${pageCount}|${layout.columns}|${textSize}|${inlineAnnotations}|${annotationsApi.annotations.length}`;
    const reflow = layoutSig.current.startsWith(`${chapterKey}|`) && sig !== layoutSig.current;
    layoutSig.current = sig;
    const focusedVerse = document.activeElement?.closest?.(`[${VERSE_FOCUS}]`);
    // Arriving backwards (?p=last) holds the LAST page through reflows — the
    // marks loading in widen the lanes and add pages after the first resolve
    const holdLast = wantedPage.current === "last";
    if (reflow && !holdLast && readingPlace.current !== null && wantedVerse.current === null && !focusedVerse) {
      const el = mainRef.current?.querySelector(placeSelector(readingPlace.current));
      const p = reflowPage(el ? pageOf(el, stride) : null, page, pageCount);
      if (p !== null) {
        if (typeof wantedPage.current === "number") wantedPage.current = p;
        restoring.current = true;
        setPage(p);
        return;
      }
    }
    const pageAt = pageReader(content, stride);
    const span = pageSpan(
      Array.from(mainRef.current?.querySelectorAll<HTMLElement>("[data-verse][data-word]") ?? [], (el) => ({
        verse: Number(el.dataset.verse),
        word: Number(el.dataset.word),
        page: pageAt?.(el),
      })),
      page,
    );
    const first = span?.first.verse ?? null;
    const last = span?.lastVerse ?? null;
    setPageVerses((pv) =>
      first === null || last === null
        ? null
        : pv?.first === first && pv.last === last
          ? pv
          : { first, last },
    );
    // A page the reader chose (not our own reflow correction) sets the place:
    // its first verse, or the verse jumped to (?v=) while it is on this page,
    // so switching translation again goes from there (#174: Mal 3,19 → 4:1)
    if (span && first !== null && (readingPlace.current === null || (!reflow && !restoring.current && page !== placePage.current))) {
      const jumped = wantedVerse.current;
      readingPlace.current =
        jumped !== null && last !== null && jumped > first && jumped <= last ? { verse: jumped, word: 0 } : span.first;
    }
    placePage.current = page;
    restoring.current = false;
    if (placeRef) placeRef.current = readingPlace.current?.verse ?? null;
  }, [scrollMode, stride, resolvedKey, chapterKey, pageCount, layout.columns, textSize, inlineAnnotations, annotationsApi.annotations.length, page, placeRef, fontTick]);

  // Off-page controls are inert (no Tab stop on a hidden page); the verse
  // cursor stays on this page, and follows a page turn if it had focus.
  useLayoutEffect(() => {
    const content = contentRef.current;
    if (!content || scrollMode || stride === 0) return;
    const pageAt = pageReader(content, stride);
    for (const el of content.querySelectorAll<HTMLElement>("button, a[href], input, textarea")) {
      const off = pageAt?.(el) !== page;
      if (el.inert !== off) el.inert = off;
    }
  });
  useLayoutEffect(() => {
    const content = contentRef.current;
    if (!content || scrollMode || stride === 0) return;
    const verses = [...(mainRef.current?.querySelectorAll<HTMLElement>(`[${VERSE_FOCUS}]`) ?? [])];
    const pageAt = pageReader(content, stride);
    const onPage = (el: HTMLElement) => pageAt?.(el) === page;
    const byUser = userTurn.current;
    userTurn.current = false;
    const focused = verses.find((el) => el === document.activeElement);
    if (focused && !onPage(focused) && !byUser) {
      // Reflow (panel opened/closed, text size) moved the focused verse
      const p = pageOf(focused, stride);
      if (p !== null) {
        wantedPage.current = null;
        wantedVerse.current = null;
        setPage(Math.min(p, pageCount - 1));
      }
      return;
    }
    const current = verses.find((el) => el.tabIndex === 0);
    if (current && onPage(current)) return;
    const first = verses.find(onPage);
    if (!first) return;
    setRovingVerse(Number(first.getAttribute(VERSE_FOCUS)));
    if (focused) first.focus({ preventScroll: true });
  }, [page, stride, pageCount, scrollMode, chapterKey, layout.columns, textSize, fontTick]);

  /** The end of a chapter that scrolls: the way on, then the attribution
   * and the support line. */
  const chapterEnd = (
    <ChapterEnd
      label={t("reader.chapterEnd")}
      prev={endStep("prev", prevChapter)}
      next={endStep("next", nextChapter)}
      state={endState}
      onNear={() => prefetchNeighbours(chapter.translationId, [nextChapter], { needed: true })}
    >
      <p className="font-sans text-meta text-muted-foreground">
        <CreditParts parts={credit} link={creditLink} source={source} ownLine />
      </p>
      <SupportLine phone className="mt-3 font-sans" />
    </ChapterEnd>
  );

  const chapterText = (
    <ChapterText
      chapter={chapter}
      translationAbbreviation={translation.abbreviation}
      language={translation.language}
      heading={heading}
      bookName={nameOf(chapter.book)}
      highlights={highlights}
      annotations={annotationsApi.annotations}
      noteMarks={noteMarks}
      allNotes={allNotes}
      activeAnnotationId={activeAnnotationId}
      spot={spotPlace}
      flash={flash}
      mobile={scrollMode}
      onAddHighlight={add}
      onRecolorHighlight={recolor}
      onRemoveHighlight={remove}
      onAddAnnotation={annotationsApi.add}
      onEditAnnotation={annotationsApi.edit}
      onMarkAnnotation={(id, mark) => void annotationsApi.place(id, { mark })}
      onRemoveAnnotation={annotationsApi.remove}
      onSelectionChange={onSelectionChange}
      rovingVerse={rovingVerse}
      onRovingVerseChange={setRovingVerse}
      inlineAnnotations={inlineAnnotations}
      firstUseHint={firstUseHint}
      onDismissHint={dismissHint}
      onAddNote={(anchor) => void addNote(anchor)}
      onAttachNote={(noteId, anchor) => void notesApi.attach(noteId, anchor)}
      onOpenNote={openNoteAt}
      onFocusAnnotation={setActiveAnnotationId}
      tool={scrollMode ? undefined : tool}
      verses={flowFrom !== null ? { from: flowFrom, to: Number.MAX_SAFE_INTEGER } : undefined}
    />
  );

  /** Anything that moves the words without resizing a box: ink re-measures. */
  const layoutKey = `${stride}:${layout.columns}:${textSize}:${inlineAnnotations}`;

  // A turn hides the pane-fixed margin ink until the slide lands
  useEffect(() => {
    if (!animate) return;
    setTurning(true);
    const timer = window.setTimeout(() => setTurning(false), 300);
    return () => window.clearTimeout(timer);
  }, [page, animate]);

  /** Ink on the words lives in the content box and carries the text's own
   * transform, so a page turn slides every page's ink with its words
   * (marker behind the text, pen in front). Overflow-clipped like the text. */
  const slide = {
    className: cn("absolute inset-0", animate && "transition-transform duration-300 motion-reduce:transition-none"),
    style: { transform: `translateX(-${page * stride}px)` },
  };
  const wordInk = (
    <>
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
        <div ref={setWashHost} {...slide}>
          <HighlightMarks
            highlights={highlights}
            shown={highlightFilter}
            selection={selection}
            boxRef={contentBoxRef}
            flowRef={contentRef}
            scopeRef={mainRef}
            layoutKey={layoutKey}
            spot={spotPlace}
            hover={refHover.hover}
            open={noteMarks.filter((m) => m.noteId === openNoteId).map((m) => ({ start: m.startVerse, end: m.endVerse }))}
          />
        </div>
      </div>
      <div aria-hidden className="pointer-events-none absolute inset-0 z-10">
        <div ref={setPenHost} {...slide} />
      </div>
    </>
  );

  /** Margin ink (boxes, arrows, note chips) shares the region's box (inset-0). */
  const inkLayers = (
    <div ref={setMarginHost} className="pointer-events-none absolute inset-0">
      <AnnotationMarks
        annotations={annotationsApi.annotations}
        noteMarks={noteMarks}
        flowRef={contentRef}
        scopeRef={mainRef}
        page={scrollMode ? 0 : page}
        stride={scrollMode ? 0 : stride}
        penHost={penHost}
        marginHidden={turning || sliding}
        compact={scrollMode}
        // The drawer full: its passage above shows the note-open wash alone
        noteInkHidden={noteDrawer && !notePeek}
        marginBoxes={marginBoxes}
        railChips={!scrollMode}
        regionRef={regionRef}
        contentRef={contentBoxRef}
        layoutKey={layoutKey}
        activeAnnotationId={activeAnnotationId}
        spot={spotPlace}
        hover={refHover.hover}
        onHoverMark={refHover.onHoverMark}
        openNoteId={openNoteId}
        eraser={!scrollMode && tool.kind === "erase"}
        onFocus={setActiveAnnotationId}
        onEdit={annotationsApi.edit}
        onRemove={annotationsApi.remove}
        onPlace={annotationsApi.place}
        onOpenNote={openNoteAt}
      />
    </div>
  );

  const Group = split?.ResizablePanelGroup ?? PlainGroup;
  const Pane = split?.ResizablePanel ?? PlainPane;

  return (
    // Not <main>: SidebarInset already is the page's one main landmark
    // Safe areas (#251): a landscape notch's sides; the paged sheet also
    // clears the home indicator (text that scrolls runs on beneath it)
    <div
      ref={areaRef}
      className={cn("flex min-h-0 w-full flex-1 flex-col pr-(--safe-right) pl-(--safe-left)", !scrollMode && "pb-(--safe-bottom)")}
    >
      <Group orientation="horizontal" className="min-h-0 w-full flex-1" onLayoutChanged={onSplitChange}>
      <Pane
        id="reader"
        minSize="35%"
        defaultSize={openNote ? `${100 - noteSize}%` : notesBeside ? "72%" : "100%"}
        className="flex min-h-0 flex-col"
      >
      <div ref={paneRef} className="relative min-h-0 flex-1">
        {scrollMode ? (
          /* Phone: one ragged-right column, scrolled vertically. The ink
             layers share the region's box, so they scroll with the text. */
          <ScrollArea
            ref={scrollRef}
            data-chapter-sheet
            className="h-full"
            viewportClassName="max-sm:scroll-pt-[calc(8px+var(--bar-top))] max-sm:scroll-pb-[calc(8px+var(--bar-bottom))]"
          >
            <div ref={regionRef} data-chapter-region className="relative isolate">
              <div
                ref={contentBoxRef}
                // Clear of the floating rows (0 where there are none)
                className="tab-page relative px-4 pt-[calc(2rem+var(--bar-top))]"
                // An open note's peek covers the lower 45%: the chapter's
                // last verses can still scroll up above it (#215)
                style={noteDrawer ? { paddingBottom: "calc(45dvh + 4rem)" } : undefined}
              >
                {/* The way on is at the chapter's end — say it up top */}
                <MarksLoadError
                  failed={marksFailed}
                  onRetry={retryMarks}
                  focusAfter={focusText}
                  className="mx-auto mb-4 max-w-[65ch]"
                />
                <div
                  ref={contentRef}
                  id={CHAPTER_TEXT_ID}
                  tabIndex={-1}
                  // @container: how narrow the column is, in rem (text size
                  // included), sets the text's hyphenation (#240)
                  className="@container mx-auto max-w-[65ch] touch-manipulation text-left font-serif text-reading leading-[1.6] text-foreground outline-none"
                >
                  {chapterText}
                </div>
                {/* As wide as the text: its face and size set the 65ch */}
                <div className="@container mx-auto max-w-[65ch] font-serif text-reading">{chapterEnd}</div>
                {wordInk}
              </div>
              {inkLayers}
            </div>
          </ScrollArea>
        ) : (
          <>
            {/* The SHEET (#51) always fits the pane: a 2-column spread when
                both columns get a proper measure, else one centred column —
                both paged. Annotation lanes (where untouched boxes start)
                flank the content box only when the chapter has annotations;
                see sheet-layout.ts. Overflow is clipped, never scrolled.
                isolate: local stacking context so the -z-10 ink paints behind
                the text but still above the page background.
                ONLY THE PAGE MOVES on a turn: in a chapter the text column
                (+ its word ink) slides; crossing chapters this whole sheet is
                the sliding layer, so every piece of chrome in it (strip,
                foot, error line) must be a turnStill layer — turn-still.ts.
                Chrome that needs no text-box geometry (tool palette, status
                pill, colour key) lives outside the sheet, below. */}
            <div data-chapter-sheet className="h-full overflow-hidden">
              <div ref={regionRef} className="relative isolate h-full w-full">
                {/* Content box: capped height (34em at body size) centered in
                    the pane, so columns never run tall on big screens. The
                    running foot sits under the text block, as wide as it */}
                <div
                  ref={contentBoxRef}
                  className="relative mx-auto flex h-full flex-col justify-center overflow-hidden px-6 pt-6 pb-6"
                  style={{ width: `${layout.contentWidth}rem` }}
                >
                  {/* Running head: the book's chapters, mirroring the foot
                      (half the air: the chapter numeral brings its own) */}
                  {strip && (
                    <ChapterStrip
                      book={chapter.book}
                      chapter={chapter.chapter}
                      spreadEnd={spreadEnd}
                      scheme={scheme}
                      className="-ml-2 mb-[calc(var(--spacing-sheet-air)/2)] shrink-0"
                    />
                  )}
                  <div
                    ref={contentRef}
                    id={CHAPTER_TEXT_ID}
                    tabIndex={-1}
                    className={cn(
                      "max-h-[34em] min-h-0 flex-1 touch-manipulation text-left font-serif text-reading leading-[1.55] text-foreground outline-none [column-fill:auto] gap-x-14 [.style-clean_&]:leading-[1.6]",
                      layout.columns === 2 ? "columns-2" : "columns-1",
                      tool.kind !== "select" && "[&_[data-word]]:cursor-crosshair",
                      animate && "transition-transform duration-300 motion-reduce:transition-none",
                    )}
                    style={{ transform: `translateX(-${page * stride}px)` }}
                  >
                    <div ref={mainRef}>{chapterText}</div>
                    {/* The next chapter's opening fills this chapter's last
                        page (#flow) — off it (inert) on every other page */}
                    {((chainTexts[0] && sectionShown(0)) || pendingSpill) && stride > 0 && (
                      <div ref={spillBoxRef} data-spill inert={page < pageCount - 1}>
                        {chainTexts.map(
                          (text, i) =>
                            text &&
                            sectionShown(i) && (
                              <div key={`${text.translationId}/${text.book}.${text.chapter}`} ref={sectionRefs[i]} className="mt-[1.6em]">
                                <ChapterSpill
                                  chapter={text}
                                  translationAbbreviation={translation.abbreviation}
                                  language={translation.language}
                                  heading={refLabel(text)}
                                  bookName={nameOf(text.book)}
                                  boxRef={sectionRefs[i]}
                                  lastPage={pageCount - 1}
                                  stride={stride}
                                  pageOf={(el) => pageOf(el, stride)}
                                  layoutKey={layoutKey}
                                  inlineAnnotations={inlineAnnotations}
                                  marginBoxes={marginBoxes}
                                  tool={tool}
                                  shown={highlightFilter}
                                  allNotes={allNotes}
                                  activeAnnotationId={activeAnnotationId}
                                  spotOn={spotPlace !== null}
                                  onFocusAnnotation={setActiveAnnotationId}
                                  onOpenNote={setOpenNoteId}
                                  onRunOn={reportRunOn[i]}
                                  washHost={washHost}
                                  marginHost={marginHost}
                                  penHost={penHost}
                                  regionRef={regionRef}
                                  contentBoxRef={contentBoxRef}
                                  flowRef={contentRef}
                                  page={page}
                                  marginHidden={turning || sliding}
                                />
                              </div>
                            ),
                        )}
                        {pendingSpill && (
                          <SkeletonLines lines={6} numeral limited={pendingSpill.limited} className="mt-[1.6em]" />
                        )}
                      </div>
                    )}
                  </div>
                  {/* No room under the foot: the error line joins the flow */}
                  <div {...turnStill("error-flow")} className="shrink-0">
                    <MarksLoadError
                      failed={marksFailed && errorPlace?.inFlow === true}
                      onRetry={retryMarks}
                      focusAfter={focusText}
                      className="mt-2 text-center"
                    />
                  </div>
                  <PageFoot
                    label={t("reader.pagesNav")}
                    position={[shortRange, t("reader.pageOf", { page: page + 1, count: pageCount })]}
                    credit={credit}
                    creditLink={creditLink}
                    source={source}
                    prev={prevButton}
                    next={nextButton}
                    // With the note in a drawer, the line sits on its folded bar
                    spot={sideInDrawer ? null : spotExit}
                    more={more}
                    className="chapter-foot mt-sheet-air shrink-0"
                  />
                  {wordInk}
                </div>
                {inkLayers}
                {/* Just under the running foot, in its bottom margin, laid
                    over the page: it never takes room from the columns (the
                    page count and first verse stay put), and spans the pane
                    between the gutters so it stays one line where it can */}
                <div {...turnStill("error-foot")} className="absolute inset-x-reader-gutter z-10" style={{ top: errorPlace?.top ?? 0 }}>
                  {/* Its size, unseen: does it fit under the foot? */}
                  <p ref={errorGhostRef} aria-hidden className="invisible absolute inset-x-0 top-0 min-h-6 text-center text-control text-balance">
                    {t("reader.marksLoadFailed")}
                    {"\u00a0· "}
                    <span className="px-1 font-medium">{t("notice.retry")}</span>
                  </p>
                  <MarksLoadError
                    failed={marksFailed && errorPlace?.inFlow === false}
                    onRetry={retryMarks}
                    focusAfter={focusText}
                    className="text-center"
                  />
                </div>
              </div>
            </div>

            {/* Tool palette in the left gutter (mouse/trackpad only) */}
            <div className="absolute top-0 left-0 z-20 w-reader-gutter">
              <ToolPalette tool={tool} onChange={setToolPick} />
            </div>
            <ToolStatus tool={tool} onDone={() => setToolPick((p) => ({ ...p, kind: "select" }))} />
            {/* Room left of the text (px) for the key: never over the
                words or the foot's Previous (it spills 0.5rem left), nor
                the margin lane — the note chips and annotation boxes live
                there; without room it waits in the gutter */}
            <ColourKey
              room={
                pane.width
                  ? (pane.width - layout.contentWidth * pane.rem) / 2 - layout.lane * pane.rem + PAD * pane.rem - 0.5 * pane.rem - 20
                  : undefined
              }
            />
          </>
        )}
      </div>
      {/* Errors and Undo on a wide screen with very large text: a line under
          the text, which gets shorter, never covered. Below 640 the tabs'
          message line has them; under a note's drawer, the note */}
      {scrollMode && !noteDrawer && (
        <InlineNotice
          place="page"
          lineClassName="min-h-11 justify-start bg-page px-4 pt-1 pb-[max(var(--corner-bottom),4px)] text-left shadow-dock"
        />
      )}

      {!scrollMode && (
        <p aria-live="polite" className="sr-only">
          {t("reader.announce", { ref: rangeLabel, page: page + 1, count: pageCount })}
        </p>
      )}
      {/* The spotlight says what it shows, and the way out (#210) */}
      <p role="status" className="sr-only">
        {spotLabel ? t("reader.spotAnnounce", { ref: spotLabel }) : ""}
      </p>
      </Pane>

      {/* An open note takes the side slot; closing it brings connections back.
          Desktop: resizable side panels. Phone (#13): bottom drawers — the
          same content in its mobile build, app-sheet feel. */}
      {split && notesBeside && (
        <>
          <split.ResizableHandle withHandle />
          <split.ResizablePanel id="connections" defaultSize="28%" minSize="20rem" maxSize="40%">
            <BookNotes
              translationId={chapter.translationId}
              translations={translations}
              book={chapter.book}
              chapter={chapter.chapter}
              onOpenNote={setOpenNoteId}
              onClose={closeConnections}
            />
          </split.ResizablePanel>
        </>
      )}

      {split && !sideInDrawer && openNote && (
        <>
          <split.ResizableHandle withHandle />
          {/* min = the editor toolbar in two rows; one from ~42rem. More would
              crush the text on a 1024px screen */}
          <split.ResizablePanel id="note" defaultSize={`${noteSize}%`} minSize="35rem" maxSize="65%">
            <NotePanel
              // One panel per note: no text carries over to the next
              key={openNote.id}
              note={openNote}
              onEdit={notesApi.edit}
              onRemove={notesApi.remove}
              onDiscard={notesApi.discard}
              onDetach={notesApi.detach}
              onAttach={notesApi.attach}
              onOpenInNotes={() => navigate(`/notes/${openNote.id}`)}
              onShowAnchor={showAnchor}
              onReadRef={readRef}
              spot={spotId}
              place={chapter}
              locator={refLocator}
              onClose={closeNote}
            />
          </split.ResizablePanel>
        </>
      )}
      </Group>

      {sideInDrawer && (
        <>
          <Drawer
            open={sideView === "connections" && !openNote}
            onOpenChange={(open) => !open && closeConnections()}
            showSwipeHandle
          >
            {/* Content-sized (#62): short lists get a short sheet, capped at 92dvh */}
            <DrawerContent
              aria-label={t("connections.title", { book: nameOf(chapter.book) })}
              className="[--drawer-content-max-height:92dvh]"
            >
              <BookNotes
                translationId={chapter.translationId}
                translations={translations}
                book={chapter.book}
                chapter={chapter.chapter}
                onOpenNote={setOpenNoteId}
                onClose={closeConnections}
                mobile
              />
            </DrawerContent>
          </Drawer>

          <Drawer
            open={!!openNote}
            onOpenChange={(open) => !open && closeNote()}
            showSwipeHandle
            // [peek, full] (#215): opening from the text and any spotlight
            // peek; a drag or "Back to note" goes full (ending a spotlight)
            snapPoints={noteSnaps}
            // A drag goes one step (full → peek → closed), however fast
            snapToSequentialPoints
            snapPoint={notePeek ? notePeekPoint : NOTE_FULL}
            onSnapPointChange={(point) => {
              if (point === NOTE_FULL) {
                if (notePeek) unfoldNote();
              } else if (point !== null && !notePeek) peekNote();
            }}
            // The peek (#195): the text is the reader's again — scroll it, tap
            // it (ends the spotlight, #190), no overlay, focus not trapped
            modal={!notePeek}
            disablePointerDismissal={notePeek}
          >
            <DrawerContent
              aria-label={openNote?.title || t("note.untitled")}
              // A drawer opened on the note (a chip's preview, #281; the
              // verse picker, #277 F14) leaves its sheet as it is
              stack={false}
            >
              {/* The spotlight's exit line (#210): above the bar, which
                  stays where the thumb found it. Phones (#235): one row
                  with the bar instead, so large text keeps the room */}
              {openNote && notePeek && spotExit && !scrollMode && (
                <p data-spot-line="" className="mx-3 mt-1 flex min-h-11 min-w-0 items-center gap-1 px-3 text-control text-muted-foreground">
                  <span aria-hidden className="min-w-0 truncate">
                    {spotExit.label}
                  </span>
                  <span aria-hidden>·</span>
                  {showAll()}
                </p>
              )}
              {openNote && notePeek && (
                // A narrow bar (320px at large text, #240): the long label
                // gives way to the short one, and the spot line takes a row
                // of its own under it — nothing runs into the ×
                <div className={cn("@container mt-1 shrink-0", scrollMode ? "mx-2" : "mx-3 mb-3")}>
                <div className="flex items-center gap-1 @max-[12rem]:flex-wrap">
                  {scrollMode && spotExit ? (
                    <>
                      {/* "‹ Note · John 3:3 · Show all · ×" */}
                      <button
                        ref={peekRef}
                        type="button"
                        data-note-peek=""
                        // Ends the spotlight itself: ended first, this button is gone before its click
                        data-spot-own=""
                        aria-label={`${t("note.backToNote")}: ${openNote.title || t("note.untitled")}`}
                        onClick={() => unfoldNote()}
                        className={cn("flex min-h-11 shrink-0 items-center gap-1 rounded-control px-1.5 py-2 text-left font-medium hover:bg-wash", focusRing)}
                      >
                        <ChevronUp aria-hidden className="size-4 shrink-0" />
                        {t("note.backToNoteShort")}
                      </button>
                      {/* Large text: "Show all" wraps under the passage's name */}
                      <p data-spot-line="" className="flex min-h-11 min-w-0 flex-1 flex-wrap items-center gap-x-2 py-0.5 text-control leading-tight text-muted-foreground @max-[12rem]:order-last @max-[12rem]:basis-full @max-[12rem]:px-1.5">
                        <span aria-hidden className="min-w-0 max-w-full truncate">
                          {spotExit.short}
                        </span>
                        <span className="sr-only">{spotExit.label}</span>
                        {/* Wrapped, a 44px target (not 2.75rem): the row stays one bar tall */}
                        {showAll("min-h-[44px]")}
                      </p>
                    </>
                  ) : (
                    <button
                      ref={peekRef}
                      type="button"
                      data-note-peek=""
                      onClick={() => unfoldNote()}
                      className={cn("flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-control px-3 py-2 text-left hover:bg-wash", focusRing)}
                    >
                      <ChevronUp aria-hidden className="size-4 shrink-0" />
                      <span className="shrink-0 font-medium @max-[12rem]:hidden">{t("note.backToNote")}</span>
                      <span className="hidden shrink-0 font-medium @max-[12rem]:inline">{t("note.backToNoteShort")}</span>
                      <span className="min-w-0 truncate text-muted-foreground">{openNote.title || t("note.untitled")}</span>
                    </button>
                  )}
                  {/* Phones: the peeking note's own header steps aside for its
                      references (#215) — the bar names it and closes it */}
                  {scrollMode && (
                    // A word with the × (#261 panel): Close never a lone glyph
                    // — a narrow bar keeps the 44px × alone, still named
                    <button
                      type="button"
                      aria-label={t("note.close")}
                      onClick={closeNote}
                      className={cn("inline-flex h-11 min-w-11 shrink-0 items-center justify-center gap-1 rounded-control px-2 font-medium hover:bg-wash @max-[12rem]:ml-auto", focusRing)}
                    >
                      <X aria-hidden className="size-[1.125rem]" />
                      <span className="@max-[16rem]:hidden">{t("note.closeShort")}</span>
                    </button>
                  )}
                </div>
                </div>
              )}
              {openNote && (
                // Phones peek with the note's title and references (#215); a
                // paged sheet's peek is the bar alone
                <div ref={setNoteSheet} className={cn("flex min-h-0 flex-1 flex-col", notePeek && !scrollMode && "hidden")}>
                <NotePanel
                  // One panel per note: no text carries over to the next
                  key={openNote.id}
                  note={openNote}
                  onEdit={notesApi.edit}
                  onRemove={notesApi.remove}
                  onDiscard={notesApi.discard}
                  onDetach={notesApi.detach}
                  onAttach={notesApi.attach}
                  onOpenInNotes={() => navigate(`/notes/${openNote.id}`)}
                  onShowAnchor={showAnchor}
                  onReadRef={readRef}
                  spot={spotId}
                  place={chapter}
                  locator={refLocator}
                  onClose={closeNote}
                  mobile
                  peek={notePeek}
                />
                </div>
              )}
            </DrawerContent>
          </Drawer>
        </>
      )}
    </div>
  );
}
