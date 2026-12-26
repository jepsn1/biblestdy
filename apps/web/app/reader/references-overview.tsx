import { useTranslation } from "react-i18next";
import { formatScriptureHref, type Anchor, type Chapter, type Note, type NoteAnchor, type ScriptureRef, type Translation } from "@biblestdy/shared";
import { useQueries, useQuery } from "@tanstack/react-query";
import { ChevronDown, Ellipsis, LocateFixed, Trash2 } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { UndoInPlace } from "~/components/undo-in-place";
import { Button } from "~/components/ui/button";
import type { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "~/components/ui/dropdown-menu";
import { bookLocale, useBookName } from "~/lib/book-name";
import { noteView } from "~/lib/fums";
import { ApiError, api } from "~/lib/query";
import { chipLabel, referenceLabel } from "~/lib/reference-label";
import { cn, focusRing } from "~/lib/utils";
import "../locales/note-editor";
import { useReadingTranslationId } from "../notes/add-reference";
import {
  anchorLabel,
  anchorSnippet,
  chapterKey,
  overviewRows,
  refSnippet,
  snippetChapterOf,
  snippetChapters,
  type LocalizeRef,
  type OverviewRow,
  headedBy,
} from "../notes/note-list";
import { attachedOnly, eachOnce, snippetMax } from "../notes/verse-rows";
import { canonicalRef, localRef } from "@biblestdy/shared/versification";
import { makeLocalizer } from "./localizer";
import type { PagePlace, ReadRef } from "./ref-context";
import { useMarkStateWords, useRefMarkState } from "./ref-mark";
import { ScriptureCredit } from "./scripture-credit";
import { refTag, stepIndex, type RefLocator } from "./ref-location";
import { STEP_REF, type StepRefDetail } from "./dialog-events";
import { noteScroller } from "./note-scroll";
import { hoverRef, noteMarkId, refSpot, useRefHover } from "./spotlight";

/** A note's reader selection as a chip label ("Joh 3,14–15"). */
const anchorChip = (a: Anchor, locale: "da" | "en") =>
  chipLabel({ book: a.book, chapter: a.chapter, verse: a.startVerse, endVerse: a.endVerse }, locale);

/** An anchor's verses as a reference (its own translation's numbers). */
const anchorRef = (a: Anchor): ScriptureRef => ({
  book: a.book,
  chapter: a.chapter,
  verse: a.startVerse,
  ...(a.endVerse !== a.startVerse && { endVerse: a.endVerse }),
});

/** A row whose link the reader hovers on the page (#213): outlined in the
 * note's ink, like its chip — never by colour alone (the ring is a shape). */
const LIT_ROW = "shadow-[inset_0_0_0_1.5px_var(--note-ink)]";

/** A word to press at the note's end: small and muted, a finger's height. */
const QUIET =
  "row-answers inline-flex min-h-[48px] items-center gap-1.5 rounded-control px-[12px] text-left font-sans text-control font-medium text-muted-foreground hover:text-foreground pointer-fine:min-h-[36px]";

/** A longer list shows its first few until asked (panel Q8). */
const LONG = 10;
const FIRST = 8;
/**
 * The verses in a note, at its end: one quiet line, "Verses in this note · 4",
 * closed, with "Insert verse" beside it (margin-notes-spec 3.9: the note comes
 * first, its verses second). No Bible text is fetched until it is opened. It
 * starts open when a verse was attached to the note but isn't in its text,
 * which nothing else on the page would show; that row offers to put it there.
 *
 * Opened: the references in the text in text order (derived from the live
 * body), then those attached to the note in Bible order — two subheads only
 * when both kinds exist. Each row: the label, the translation it quotes
 * (whole-verse refs: the one being read; attached words: their own), the verse,
 * and "…" for the rest. A tap shows it in the Bible. Text refs are canonical
 * numbers, shown where the reading translation has them (#163), a bridge or
 * renumbering said: "Joh 3,16 · = BPH 3,15–16". Beside the reader each row says
 * where it is: "denne side", "s. 3", "Rom 8" (ref-location.ts).
 */
/** The app's menu, handed over by the note's panel: this lazy chunk importing
 * it re-splits the reader's first paint (+2 KB gz measured). */
export type MenuKit = {
  DropdownMenu: typeof DropdownMenu;
  DropdownMenuContent: typeof DropdownMenuContent;
  DropdownMenuItem: typeof DropdownMenuItem;
  DropdownMenuTrigger: typeof DropdownMenuTrigger;
};

export type ReferencesOverviewProps = Parameters<typeof ReferencesOverview>[0];

export function ReferencesOverview({
  note,
  body,
  spot,
  onShowAnchor,
  onReadRef,
  onDetach,
  onAttach,
  onAddVerse,
  onShowInText,
  onInsertInText,
  onRemoveRef,
  locator,
  page,
  menuKit: { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger },
}: {
  note: Note;
  /** The live body (ahead of the save). */
  body: string;
  /** The spotlit reference's id (spotlight.ts): its row is pressed. */
  spot: string | null;
  onShowAnchor: (anchor: NoteAnchor) => void;
  onReadRef?: ReadRef;
  /** Resolves to the updated note, or null when it failed (its notice said so). */
  onDetach: (id: string, anchorId: string) => Promise<unknown> | void;
  /** Undo of a removal: the same selection back. */
  onAttach?: (id: string, anchor: Anchor) => Promise<unknown>;
  /** "Insert verse": the same dialog as the editor's toolbar button. */
  onAddVerse: () => void;
  /** Selects the reference's chip in the text; its spoken confirmation. */
  onShowInText: (ref: ScriptureRef) => boolean;
  /** A selection as a canonical (English-numbered) ref, for its href. */
  onInsertInText: (ref: ScriptureRef) => void;
  /** × on a text reference: its chips out of the text (Undo: the note's
   * notice line). */
  onRemoveRef?: (ref: ScriptureRef) => void;
  /** The reader beside it: the rows' location tags. */
  locator?: RefLocator;
  /** The chapter open beside it: a tagged ref's mark is looked up there (#216). */
  page?: PagePlace;
  menuKit: MenuKit;
}) {
  const { t, i18n } = useTranslation();
  const nameOf = useBookName();
  const locale = bookLocale(i18n.language);
  const readingId = useReadingTranslationId();
  const translations = useQuery({
    queryKey: ["translations"],
    queryFn: () => api<Translation[]>("/api/translations"),
    staleTime: Infinity,
  });
  const abbrOf = (id: string | undefined) => translations.data?.find((tr) => tr.id === id)?.abbreviation ?? "";
  const readingAbbr = abbrOf(readingId);
  // Not in the reading translation: the canonical (English-numbered) one
  const web = translations.data?.find((tr) => tr.abbreviation === "WEB" && tr.id !== readingId);

  // Stored numbers ↔ the reading translation's (#163); null until the
  // translation list is in (text rows wait rather than guess)
  const loc = useMemo(
    () => (translations.data && readingId ? makeLocalizer({ localRef, canonicalRef }, translations.data, readingId) : null),
    [translations.data, readingId],
  );
  const localize: LocalizeRef = (r) => loc?.local(r)?.ref ?? null;
  // A ref tagged with a mark (#216): live, or why not ("Mark removed")
  const markStateOf = useRefMarkState(page, note.refs, readingId);
  const markWords = useMarkStateWords();

  const rows = useMemo(() => {
    const every = overviewRows(body, note.anchors);
    return loc ? eachOnce(every, loc) : every;
  }, [body, note.anchors, loc]);
  /** Attached, and nowhere in the text. */
  const loose = useMemo(() => (loc ? attachedOnly(rows, loc) : null), [rows, loc]);
  // Those open the line by themselves, once; from then on it is the reader's
  const [open, setOpen] = useState(false);
  const [settled, setSettled] = useState(false);
  if (loose?.size && !settled) {
    setSettled(true);
    setOpen(true);
  }
  const [asked, setAsked] = useState<ReadonlySet<string>>(() => new Set());
  // A long list: its first rows, all of them once asked for. A verse lit from
  // the page or by `]` is never one that doesn't show
  const [all, setAll] = useState(false);
  const spotOf = (r: OverviewRow) => (r.kind === "text" ? refSpot(note.id, r.ref) : noteMarkId({ noteId: note.id, id: r.anchor.id }));
  const long = rows.length > LONG && !all;
  if (open && long && spot !== null && rows.slice(FIRST).some((r) => spotOf(r) === spot)) setAll(true);
  const listed = long ? rows.slice(0, FIRST) : rows;
  // The Bible's words are fetched when the list is near, and count as read when
  // it is seen: a note may be long, and never scrolled to its end
  const sectionRef = useRef<HTMLElement>(null);
  const listId = useId();
  const [near, setNear] = useState(false);
  const [viewed, setViewed] = useState(false);
  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const root = noteScroller(el);
    const watch = (rootMargin: string, then: (on: true) => void) => {
      const io = new IntersectionObserver(([e]) => e?.isIntersecting && (then(true), io.disconnect()), { root, rootMargin });
      io.observe(el);
      return io;
    };
    const both = [watch("400px 0px", setNear), watch("0px", setViewed)];
    return () => both.forEach((io) => io.disconnect());
  }, []);
  const chapters = open && near ? snippetChapters(listed, readingId, { asked, localize }) : [];
  const results = useQueries({
    queries: chapters.map((c) => ({
      queryKey: ["chapter", c.translationId, c.book, c.chapter],
      queryFn: () => api<Chapter>(`/api/passages/${c.translationId}/${c.book}/${c.chapter}`),
      staleTime: 60 * 60 * 1000, // scripture text is immutable, cache hard
      retry: (n: number, e: Error) => !(e instanceof ApiError && e.status === 404) && n < 2,
    })),
  });
  const fetched = new Map(chapters.map((c, i) => [chapterKey(c), results[i]]));
  // The snippets show their words: each chapter shown counts as a view (FUMS)
  const tokens = results.map((r) => r.data?.fumsToken ?? "").join(" ");
  useEffect(() => {
    if (open && viewed) for (const token of tokens.split(" ")) if (token) noteView(token);
  }, [tokens, open, viewed]);

  const text = rows.filter((r) => r.kind === "text");
  const marked = rows.filter((r) => r.kind === "marked");
  const both = text.length > 0 && marked.length > 0;
  // The credit names what is quoted: the reading translation for text refs,
  // each selection's own. Strips torn out of the Bible (clipping.ts) stand in
  // the note itself, so theirs is there with the list closed too
  const strips = [...new Set([...body.matchAll(/#clip=([\w-]+),/g)].map((m) => abbrOf(m[1])))].filter(Boolean);
  const quoted = [
    ...new Set([...(open && text.length ? [readingAbbr] : []), ...(open ? marked.map((r) => abbrOf(r.anchor.translationId)) : []), ...strips]),
  ].filter(Boolean);

  // Focus after a removal: the next row, else the previous, else "Insert verse"
  // (after the list has re-rendered without the row)
  const [focusNext, setFocusNext] = useState<{ key: string | null } | null>(null);
  useEffect(() => {
    if (!focusNext) return;
    const root = sectionRef.current;
    const el =
      (focusNext.key && root?.querySelector<HTMLElement>(`[data-row="${CSS.escape(focusNext.key)}"]`)) ||
      root?.querySelector<HTMLElement>("[data-add-verse]");
    el?.focus();
    setFocusNext(null);
  }, [focusNext, rows]);
  const focusAfter = (key: string | null) => setFocusNext({ key });
  /** The row focus goes to once `key`'s row is gone. */
  const neighbour = (key: string) => {
    const at = rows.findIndex((r) => r.key === key);
    return (rows[at + 1] ?? rows[at - 1])?.key ?? null;
  };
  function removeText(row: OverviewRow & { kind: "text" }) {
    if (!onRemoveRef) return;
    const next = neighbour(row.key);
    onRemoveRef(row.ref);
    focusAfter(next);
  }
  /** Removed selections, in their rows' places: "John 3:16 removed · Undo"
   * (#257 panel D4) until the time is up. */
  const [gone, setGone] = useState<{ key: string; label: string; anchor: Anchor; at: number; next: string | null; focus: boolean }[]>([]);
  async function remove(a: NoteAnchor) {
    const at = marked.findIndex((r) => r.anchor.id === a.id);
    const next = marked[at + 1] ?? marked[at - 1] ?? text.at(-1);
    const updated = await onDetach(note.id, a.id);
    if (updated === null) return; // failed: its notice said so
    if (!onAttach) {
      focusAfter(next?.key ?? null);
      return;
    }
    const { id: _id, ...anchor } = a;
    const key = `gone:${a.id}`;
    setGone((g) => [...g, { key, label: anchorChip(a, locale), anchor, at, next: next?.key ?? null, focus: true }]);
  }
  function dropGone(key: string, hadFocus: boolean) {
    const g = gone.find((x) => x.key === key);
    setGone((all) => all.filter((x) => x.key !== key));
    if (hadFocus) focusAfter(g?.next ?? null);
  }
  const ghostRow = (g: (typeof gone)[number]) => (
    <li key={g.key} className="flex min-h-[48px] items-center px-[12px] font-sans text-control">
      <UndoInPlace
        label={t("note.refRemoved", { ref: g.label })}
        focus={g.focus}
        onUndo={() => {
          setGone((all) => all.filter((x) => x.key !== g.key));
          void onAttach?.(note.id, g.anchor);
        }}
        onGone={(hadFocus) => dropGone(g.key, hadFocus)}
      />
    </li>
  );

  const empty = rows.length === 0 && gone.length === 0;

  /** What was chosen in a row's menu: done once it has closed, so the focus
   * goes where that puts it (the chip, the next row). */
  const chosen = useRef<(() => void) | null>(null);

  // Said to a screen reader when "Show in text" has moved focus to a chip
  const [said, setSaid] = useState("");

  /** All of a long list: on to the first row that wasn't there. */
  function showAll() {
    setAll(true);
    setFocusNext({ key: rows[FIRST]?.key ?? null });
  }

  // `]` / `[` beside the reader (#213): the next / previous reference in
  // the list's order, spotlit (another chapter: there). Text references
  // this translation lacks are skipped — they'd switch translation
  const step = (dir: 1 | -1): boolean => {
    const stops = rows.filter((r) => r.kind === "marked" || !loc || loc.local(r.ref) !== null);
    const at = stops.findIndex((r) => spot !== null && spotOf(r) === spot);
    const next = stops[stepIndex(stops.length, at, dir)];
    if (!next) return false;
    if (next === stops[at]) return true; // one reference, already lit
    if (next.kind === "text") onReadRef?.(next.ref, loc?.local(next.ref)?.ref ?? next.ref);
    else onShowAnchor(next.anchor);
    return true;
  };
  const stepRef = useRef(step);
  useEffect(() => {
    stepRef.current = step;
  });
  const beside = !!locator;
  useEffect(() => {
    if (!beside) return;
    const on = (e: Event) => {
      const detail = (e as CustomEvent<StepRefDetail>).detail;
      if (stepRef.current(detail.dir)) detail.done = true;
    };
    window.addEventListener(STEP_REF, on);
    return () => window.removeEventListener(STEP_REF, on);
  }, [beside]);

  // Chip ↔ page (#213): a row's hover or focus lights its link on the
  // page; the page's hover on the open note's link marks its row
  const hovered = useRefHover();
  const pageHover = hovered?.from === "page" ? hovered.keys : null;
  useEffect(() => () => hoverRef(null), []);

  const renderRow = (row: OverviewRow): ReactNode => {
    const c = snippetChapterOf(row, readingId, localize);
    const key = c && chapterKey(c);
    const result = key ? fetched.get(key) : undefined;
    const capped = open && near && !!key && !result;
    const missing = result?.error instanceof ApiError && result.error.status === 404;
    const chapter = missing ? null : result?.data;
    let label: string;
    let full: string;
    let snippet = "";
    // A note about the text, not its words: UI font
    let plain = false;
    let source = "";
    /** The source says why a tagged ref can't follow its mark (#216). */
    let markLine = false;
    let read: () => void;
    let readName = t("noteEditor.readPassage");
    /** Finds its chip in the text. */
    let act: { label: string; run: () => void; icon: ReactNode } | null = null;
    /** Attached only: a way into the text, in sight. */
    let putIn: (() => void) | null = null;
    let pressed: boolean | undefined;
    const on =
      spot !== null &&
      spot === (row.kind === "text" ? refSpot(note.id, row.ref) : noteMarkId({ noteId: note.id, id: row.anchor.id }));
    // Lit is full ink: the grey falls short of 4.5:1 on its tone (#196)
    const muted = on ? "text-foreground" : "text-muted-foreground";
    // The reference itself in the note's ink: one relation, one colour (#214)
    const blue = on ? "text-foreground" : "text-(--note-ink-text)";
    // Its key on the page (hoverRef, spotlight.ts)
    const hoverKey = row.kind === "text" ? formatScriptureHref(row.ref) : noteMarkId({ noteId: note.id, id: row.anchor.id });
    const lit = !on && !!hoverKey && !!pageHover?.includes(hoverKey);
    const hoverProps = hoverKey
      ? {
          onPointerEnter: () => hoverRef({ from: "note", keys: [hoverKey] }),
          onPointerLeave: () => hoverRef(null),
          onFocus: () => hoverRef({ from: "note", keys: [hoverKey] }),
          onBlur: () => hoverRef(null),
        }
      : {};
    // Where it is (its chapter in the reading translation's numbers)
    let spotKey: string | null;
    let at: { book: string; chapter: number } | null = null;

    if (row.kind === "text") {
      const r = row.ref;
      // undefined: not known yet; null: no counterpart here (Neh 7:68 in BPH)
      const local = loc ? loc.local(r) : undefined;
      const head = headedBy(row, local);
      label = chipLabel(head, locale);
      full = referenceLabel(head, nameOf, locale);
      read = () => onReadRef?.(r, local?.ref ?? r, undefined, true);
      spotKey = refSpot(note.id, r);
      if (local) at = local.ref;
      pressed = on;
      if (pressed) readName = t("noteEditor.deselect");
      const got = local === null ? "notInTranslation" : local && chapter !== undefined ? refSnippet(local.ref, chapter, snippetMax(local.ref)) : null;
      if (got === "notInTranslation") {
        snippet = t("noteEditor.notInShort", { abbr: readingAbbr });
        plain = true;
        if (web) {
          source = t("note.readIn", { abbr: web.abbreviation });
          readName = source;
          read = () => onReadRef?.(r, r, web.id);
        }
      } else {
        if (got) snippet = got.text;
        const sep = locale === "da" ? "," : ":";
        // Numbered differently here, or a bridge: say where ("i BPH 3,23")
        const printed = got?.at;
        const verses = printed && (printed.printedEnd > printed.printedStart ? `${printed.printedStart}–${printed.printedEnd}` : `${printed.printedStart}`);
        // "Joh 3,16 … = BPH 3,15–16": the reader's translation prints it so
        source =
          printed && local && (printed.bridged || (local.renumbered && head === r))
            ? t("noteEditor.bridgeNote", { abbr: readingAbbr, ref: `${local.ref.chapter}${sep}${verses}` })
            : readingAbbr;
      }
      // Tagged with a mark: its kind as it is now, or — never silently
      // (Ruth) — why it shows the whole verse instead
      const state = r.mark ? markStateOf(r, r.mark) : null;
      const said = state ? markWords(state) : "";
      if (said) {
        markLine = state?.state === "removed" || state?.state === "elsewhere";
        // The reason alone (it fits a phone's line); live: "WEB · Fremhævning (guld)"
        source = markLine || !source ? said : `${source} · ${said}`;
      }
      act = {
        label: t("noteEditor.showInText"),
        icon: <LocateFixed aria-hidden />,
        run: () => {
          if (onShowInText(r)) setSaid(t("noteEditor.shownInText", { ref: full }));
        },
      };
    } else {
      const a = row.anchor;
      label = anchorChip(a, locale);
      full = anchorLabel(a, nameOf, locale);
      pressed = on;
      if (pressed) readName = t("noteEditor.deselect");
      read = () => onShowAnchor(a);
      spotKey = noteMarkId({ noteId: note.id, id: a.id });
      at =
        a.translationId === readingId
          ? { book: a.book, chapter: a.chapter }
          : (loc?.fromTranslation({ book: a.book, chapter: a.chapter, verse: a.startVerse }, a.translationId)?.ref ?? null);
      // Quoted in another translation, shown in the reader's: say which
      if (!pressed && readingAbbr && a.translationId !== readingId) readName = t("noteEditor.readPassageIn", { abbr: readingAbbr });
      if (chapter) snippet = anchorSnippet(chapter, a, snippetMax(anchorRef(a)));
      const home = abbrOf(a.translationId);
      // Written in another translation: say so (#159's "Skrevet i WEB")
      source = home && a.translationId !== readingId ? t("connections.writtenIn", { abbr: home }) : home;
      // The href stores canonical numbers: BPH Mal 3,23 → bible:MAL.4.5; a
      // psalm title alone (no English verse) → the whole psalm
      if (loc && loose?.has(row.key)) putIn = () => onInsertInText(loc.canonical(anchorRef(a), a.translationId) ?? { book: a.book, chapter: a.chapter });
    }

    const removes = row.kind === "marked" || !!onRemoveRef;
    const take = () => (row.kind === "marked" ? void remove(row.anchor) : removeText(row));
    const actions = (act || removes) && (
      <DropdownMenu
        onOpenChange={(open) => open && (chosen.current = null)}
        onOpenChangeComplete={(open) => !open && requestAnimationFrame(() => chosen.current?.())}
      >
        <DropdownMenuTrigger
          aria-label={t("noteEditor.refMore", { ref: full })}
          className="row-answers inline-flex size-[48px] shrink-0 items-center justify-center rounded-control text-muted-foreground aria-expanded:bg-wash-current aria-expanded:text-foreground pointer-fine:size-[36px]"
        >
          <Ellipsis aria-hidden className="size-[1.125rem]" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" finalFocus={() => !chosen.current}>
          {act && (
            <DropdownMenuItem onClick={() => (chosen.current = act.run)}>
              {act.icon}
              {act.label}
            </DropdownMenuItem>
          )}
          {removes && (
            <DropdownMenuItem variant="destructive" onClick={() => (chosen.current = take)}>
              <Trash2 aria-hidden />
              {t("noteEditor.remove")}
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    );

    // "denne side" / "s. 3" / "Rom 8" (spoken whole: "på side 3")
    const tag = refTag(locator, spotKey, at);
    const tagText =
      tag?.kind === "thisPage"
        ? t("noteEditor.tagThisPage")
        : tag?.kind === "page"
          ? t("note.tagPage", { page: tag.page })
          : tag?.kind === "chapter"
            ? chipLabel({ book: tag.book, chapter: tag.chapter }, locale)
            : "";
    const tagName =
      tag?.kind === "thisPage"
        ? t("noteEditor.tagThisPageName")
        : tag?.kind === "page"
          ? t("noteEditor.tagPageName", { page: tag.page })
          : tag?.kind === "chapter"
            ? t("noteEditor.tagChapterName", { ref: referenceLabel({ book: tag.book, chapter: tag.chapter }, nameOf, locale) })
            : "";
    const tagEl = tagText && (
      <span data-ref-tag="" className="whitespace-nowrap">
        <span aria-hidden>
          {source ? " · " : ""}
          {tagText}
        </span>
        <span className="sr-only">, {tagName}</span>
      </span>
    );

    // Quoted scripture: roman, never italic (Mads)
    const face = plain ? "font-sans" : "font-serif";
    // What a row offers in sight, under its words
    const offer = putIn
      ? { label: t("noteEditor.putInText"), run: putIn }
      : capped && key
        ? { label: t("noteEditor.showText"), run: () => setAsked((s) => new Set(s).add(key)) }
        : null;
    return (
      <li key={row.key} data-ref-lit={lit || undefined} className={cn("relative flex items-start rounded-control", pressed ? "bg-wash-current" : "row-answers", lit && LIT_ROW)}>
        <div className="min-w-0 flex-1">
          <button
            type="button"
            data-row={row.key}
            data-spot-own=""
            aria-pressed={pressed}
            onClick={read}
            {...hoverProps}
            className={cn("flex min-h-[48px] w-full flex-col justify-center rounded-control py-[10px] pl-[12px] text-left", !actions && "pr-[12px]", focusRing)}
          >
            <span className="flex min-w-0 flex-wrap items-baseline gap-x-1.5">
              <span className={cn("font-sans text-phone font-medium whitespace-nowrap tabular-nums", blue)}>{label}</span>
              {(source || tagEl) && (
                <span data-mark-fallback={markLine || undefined} className={cn("min-w-0 font-sans text-control", muted)}>
                  · {source}
                  {tagEl}
                </span>
              )}
            </span>
            {snippet && <span className={cn("block min-w-0 text-phone text-pretty break-words", muted, face)}>{snippet}</span>}
            <span className="sr-only">. {readName}</span>
          </button>
          {offer && (
            <Button variant="soft" size="compact" aria-label={`${offer.label}, ${full}`} onClick={offer.run} className="mb-[10px] ml-[12px]">
              {offer.label}
            </Button>
          )}
        </div>
        {actions}
      </li>
    );
  };

  const group = (title: string, items: OverviewRow[], ghosts: typeof gone = []) => {
    const out: React.ReactNode[] = items.filter((r) => listed.includes(r)).map(renderRow);
    if (!out.length && !ghosts.length) return null;
    for (const g of [...ghosts].sort((a, b) => a.at - b.at)) out.splice(Math.min(g.at, out.length), 0, ghostRow(g));
    // One shape either way (the subhead comes and goes): React keeps the
    // rows, and focus in them, when a group appears or empties
    return (
      <div key={title} role={both ? "group" : undefined} aria-label={both ? title : undefined}>
        {both && <h4 className="px-[12px] pt-2 pb-1 font-sans text-control text-muted-foreground">{title}</h4>}
        <ul aria-label={both ? undefined : t("noteEditor.verses")} className="flex flex-col gap-0.5">
          {out}
        </ul>
      </div>
    );
  };

  return (
    <section ref={sectionRef} data-note-verses="" aria-label={t("noteEditor.verses")} className="min-w-0">
      {/* Words on the text's own two edges: the tint reaches past them */}
      <div className="-mx-[12px] flex flex-wrap items-center justify-between gap-x-2 text-muted-foreground">
        {!empty && (
          <h3 className="min-w-0">
            <button
              type="button"
              aria-expanded={open}
              aria-controls={listId}
              onClick={() => {
                setSettled(true);
                setOpen(!open);
              }}
              className={QUIET}
            >
              <span className="min-w-0">
                {t("noteEditor.verses")}
                {rows.length > 0 && <span className="tabular-nums"> · {rows.length}</span>}
              </span>
              <ChevronDown aria-hidden className={cn("size-4 shrink-0 transition-transform duration-150 motion-reduce:transition-none", open && "rotate-180")} />
            </button>
          </h3>
        )}
        <button type="button" data-add-verse="" aria-haspopup="dialog" onClick={onAddVerse} className={QUIET}>
          {t("note.insertVerseTitle")}
        </button>
      </div>
      <div id={listId} hidden={!open || empty} className="-mx-[12px] pt-1">
        {open && !empty && (
          <>
            {text.length > 0 && group(t("noteEditor.groupText"), text)}
            {(marked.length > 0 || gone.length > 0) && group(t("noteEditor.groupMarked"), marked, gone)}
            {long && (
              <button type="button" onClick={showAll} className={QUIET}>
                {t("noteEditor.showAll", { n: rows.length })}
              </button>
            )}
          </>
        )}
      </div>
      {/* The rows, and strips in the text, quote Bible text: its copyright
          link (ToS §7.2), naming what's quoted */}
      {((open && !empty) || strips.length > 0) && <ScriptureCredit quoted={quoted} className="pt-[8px]" />}
      <span role="status" className="sr-only">
        {said}
      </span>
    </section>
  );
}
