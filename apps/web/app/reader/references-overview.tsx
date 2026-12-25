import { useTranslation } from "react-i18next";
import { formatScriptureHref, type Anchor, type Chapter, type Note, type NoteAnchor, type ScriptureRef, type Translation } from "@biblestdy/shared";
import { useQueries, useQuery } from "@tanstack/react-query";
import { Ellipsis, LocateFixed, Plus, TextQuote, Trash2 } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { UndoInPlace } from "~/components/undo-in-place";
import { Button } from "~/components/ui/button";
import type { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "~/components/ui/dropdown-menu";
import { ScrollArea } from "~/components/ui/scroll-area";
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
import { canonicalRef, localRef } from "@biblestdy/shared/versification";
import { makeLocalizer } from "./localizer";
import type { PagePlace, ReadRef } from "./ref-context";
import { useMarkStateWords, useRefMarkState } from "./ref-mark";
import { ScriptureCredit } from "./scripture-credit";
import { refTag, stepIndex, type RefLocator } from "./ref-location";
import { STEP_REF, type StepRefDetail } from "./dialog-events";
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

/** Snippets are cut here; the cell truncates too (narrow panels). */
const SNIPPET_MAX = 90;
/** Below this pane width (rem: 150–200% text on a phone, a slim pane at
 * 200%), a row's words take two lines and its actions one "…" (#235). */
const TIGHT_REM = 22;
/** What the words leave for a row's actions, while those show. */
const ROOM = "group-focus-within:pr-38 group-hover:pr-38";

/**
 * A note's references overview (#161; owner: "a clear view of all
 * references without having to read the note itself"). The references in the
 * text in text order (derived from the live body), then the reader's
 * selections in Bible order — two subheads only when both kinds exist. Each
 * row: the label, a snippet cut on a word, and the translation it quotes
 * (whole-verse refs: the one being read; selections: their own). Rows have
 * fixed heights, so snippets arriving never move anything. Click shows it
 * in the Bible ("Vis i Bibelen", + the translation when the row quotes
 * another); "Find i noten" selects the chip, "Tilføj i noten" puts a
 * selection into the text; × removes either kind with Undo (a text
 * reference: its chips leave the text). A row's actions stand in its source's
 * place while it is pointed at or holds the focus; a finger has one "…".
 * Text refs are canonical numbers, shown where the reading translation has
 * them (#163), a bridge or renumbering said: "Joh 3,16 … = BPH 3,15–16".
 * Beside the reader each row says where it is: "denne side", "s. 3",
 * "Rom 8" (ref-location.ts).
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
  bare = false,
  onNaturalHeight,
  mobile = false,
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
  /** "+ Verse": the same dialog as the editor's toolbar button. */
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
  /** Under the note's foot row, which counts them and has "+ Verse": no
   * heading of its own. */
  bare?: boolean;
  /** The content's natural height in px (heading + rows + credit, or the
   * empty line), for the pane to hug. */
  onNaturalHeight?: (px: number) => void;
  mobile?: boolean;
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

  const rows = useMemo(() => overviewRows(body, note.anchors), [body, note.anchors]);
  const [asked, setAsked] = useState<ReadonlySet<string>>(() => new Set());
  const chapters = snippetChapters(rows, readingId, { asked, localize });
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
    for (const token of tokens.split(" ")) if (token) noteView(token);
  }, [tokens]);

  const text = rows.filter((r) => r.kind === "text");
  const marked = rows.filter((r) => r.kind === "marked");
  const both = text.length > 0 && marked.length > 0;
  // The credit names what is quoted: the reading translation for text refs,
  // each selection's own
  const quoted = [
    ...new Set([...(text.length ? [readingAbbr] : []), ...marked.map((r) => abbrOf(r.anchor.translationId))]),
  ].filter(Boolean);

  // Focus after a removal: the next row, else the previous, else "+ Verse"
  const sectionRef = useRef<HTMLElement>(null);
  // (after the list has re-rendered without the row)
  const [focusNext, setFocusNext] = useState<{ key: string | null } | null>(null);
  useEffect(() => {
    if (!focusNext) return;
    const root = sectionRef.current;
    const el =
      (focusNext.key && root?.querySelector<HTMLElement>(`[data-row="${CSS.escape(focusNext.key)}"]`)) ||
      root?.querySelector<HTMLElement>("[data-add-verse]");
    el?.focus({ preventScroll: true });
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
  async function remove(a: NoteAnchor, fromMenu: boolean) {
    const at = marked.findIndex((r) => r.anchor.id === a.id);
    const next = marked[at + 1] ?? marked[at - 1] ?? text.at(-1);
    const hadFocus = fromMenu || !!sectionRef.current?.contains(document.activeElement);
    const updated = await onDetach(note.id, a.id);
    if (updated === null) return; // failed: its notice said so
    if (!onAttach) {
      focusAfter(next?.key ?? null);
      return;
    }
    const { id: _id, ...anchor } = a;
    const key = `gone:${a.id}`;
    setGone((g) => [...g, { key, label: anchorChip(a, locale), anchor, at, next: next?.key ?? null, focus: hadFocus }]);
  }
  function dropGone(key: string, hadFocus: boolean) {
    const g = gone.find((x) => x.key === key);
    setGone((all) => all.filter((x) => x.key !== key));
    if (hadFocus) focusAfter(g?.next ?? null);
  }
  const ghostRow = (g: (typeof gone)[number]) => (
    <li key={g.key} className={cn("flex min-h-10 items-center px-[12px] font-sans text-control pointer-coarse:min-h-[48px]", !stacked && "col-span-full")}>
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

  // The natural height: the section's padding + heading + the body's own
  // height (inside the scroll viewport it isn't squeezed)
  const onHeight = useRef(onNaturalHeight);
  useEffect(() => {
    onHeight.current = onNaturalHeight;
  });
  const empty = rows.length === 0 && gone.length === 0;
  useLayoutEffect(() => {
    const section = sectionRef.current;
    if (!section || !onHeight.current) return;
    const parts = () => [...section.querySelectorAll<HTMLElement>("[data-measure]")];
    const measure = () => {
      const style = getComputedStyle(section);
      const pad = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
      onHeight.current?.(Math.ceil(pad + parts().reduce((h, el) => h + el.offsetHeight, 0)));
    };
    const ro = new ResizeObserver(measure);
    for (const el of parts()) ro.observe(el);
    measure();
    return () => ro.disconnect();
  }, [bare, empty]);

  // A pane too narrow for one line per row (large text, a slim panel):
  // the phone's two lines. Narrower still (150–200% text, #235): the
  // actions step under the words. Width in rem, so 200% text gets there too
  const [narrow, setNarrow] = useState(false);
  const [tight, setTight] = useState(false);
  useLayoutEffect(() => {
    const section = sectionRef.current;
    if (!section) return;
    const ro = new ResizeObserver(() => {
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      const style = getComputedStyle(section);
      const w = (section.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)) / rem;
      setNarrow(w < 36);
      setTight(w < TIGHT_REM);
    });
    ro.observe(section);
    return () => ro.disconnect();
  }, []);
  const stacked = mobile || narrow;
  // A finger has no hover: one "…" in the row
  const [touch] = useState(() => window.matchMedia("(pointer: coarse)").matches);
  const menu = mobile || touch || tight;
  /** What was chosen in a row's menu: done once it has closed, so the focus
   * goes where that puts it (the chip, the next row). */
  const chosen = useRef<(() => void) | null>(null);

  // Said to a screen reader when "Show in text" has moved focus to a chip
  const [said, setSaid] = useState("");

  const heading = (
    <h3 className="label min-w-0 font-sans whitespace-nowrap">
      {t("note.references")}
      {rows.length > 0 && <span className="tabular-nums"> · {rows.length}</span>}
    </h3>
  );
  const addVerse = (inline: boolean) =>
    inline ? (
      <button
        type="button"
        data-add-verse=""
        aria-label={t("note.insertVerseTitle")}
        onClick={onAddVerse}
        className={cn(
          "inline-flex items-center rounded-chip align-baseline text-foreground underline decoration-foreground/30 underline-offset-4 answers hover:decoration-foreground",
          mobile ? "min-h-[48px]" : "pointer-coarse:min-h-[48px]",
          focusRing,
        )}
      >
        {t("note.verseButton")}
      </button>
    ) : (
      <Button
        variant="ghost"
        size="compact"
        data-add-verse=""
        aria-label={t("note.insertVerseTitle")}
        title={tight ? t("note.insertVerseTitle") : undefined}
        onClick={onAddVerse}
        // Phones: the note's foot has "+ Verse" (same dialog): once is enough (#262, Freja)
        className={cn("shrink-0 pointer-coarse:min-h-[48px]", mobile && "max-md:hidden", tight && "min-w-12")}
      >
        <Plus aria-hidden />
        {!tight && t("note.verseButton")}
      </Button>
    );

  // `]` / `[` beside the reader (#213): the next / previous reference in
  // the list's order, spotlit (another chapter: there). Text references
  // this translation lacks are skipped — they'd switch translation
  const step = (dir: 1 | -1): boolean => {
    const stops = rows.filter((r) => r.kind === "marked" || !loc || loc.local(r.ref) !== null);
    const spotOf = (r: OverviewRow) => (r.kind === "text" ? refSpot(note.id, r.ref) : noteMarkId({ noteId: note.id, id: r.anchor.id }));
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
    const capped = !!key && !result;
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
    let readName = t("note.readPassage");
    /** What else the row does: finds its chip, or puts it in the text. */
    let act: { label: string; run: () => void; icon: ReactNode } | null = null;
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

    const actionClass = cn(
      "row-answers inline-flex min-h-8 items-center rounded-chip px-2 font-sans text-control font-medium whitespace-nowrap",
      muted,
      menu ? "min-h-[48px] text-foreground" : "hover:text-foreground",
    );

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
      if (pressed) readName = t("note.deselect");
      const got = local === null ? "notInTranslation" : local && chapter !== undefined ? refSnippet(local.ref, chapter, SNIPPET_MAX) : null;
      if (got === "notInTranslation") {
        snippet = t("note.notInShort", { abbr: readingAbbr });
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
            ? t("note.bridgeNote", { abbr: readingAbbr, ref: `${local.ref.chapter}${sep}${verses}` })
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
        label: t("note.showInText"),
        icon: <LocateFixed aria-hidden />,
        run: () => {
          if (onShowInText(r)) setSaid(t("note.shownInText", { ref: full }));
        },
      };
    } else {
      const a = row.anchor;
      label = anchorChip(a, locale);
      full = anchorLabel(a, nameOf, locale);
      pressed = on;
      if (pressed) readName = t("note.deselect");
      read = () => onShowAnchor(a);
      spotKey = noteMarkId({ noteId: note.id, id: a.id });
      at =
        a.translationId === readingId
          ? { book: a.book, chapter: a.chapter }
          : (loc?.fromTranslation({ book: a.book, chapter: a.chapter, verse: a.startVerse }, a.translationId)?.ref ?? null);
      // Quoted in another translation, shown in the reader's: say which
      if (!pressed && readingAbbr && a.translationId !== readingId) readName = t("note.readPassageIn", { abbr: readingAbbr });
      if (chapter) snippet = anchorSnippet(chapter, a, SNIPPET_MAX);
      const home = abbrOf(a.translationId);
      // Written in another translation: say so (#159's "Skrevet i WEB")
      source = home && a.translationId !== readingId ? t("connections.writtenIn", { abbr: home }) : home;
      // The href stores canonical numbers: BPH Mal 3,23 → bible:MAL.4.5; a
      // psalm title alone (no English verse) → the whole psalm
      if (loc)
        act = {
          label: t("note.insertInText"),
          icon: <TextQuote aria-hidden />,
          run: () => onInsertInText(loc.canonical(anchorRef(a), a.translationId) ?? { book: a.book, chapter: a.chapter }),
        };
    }

    const showText = capped && key && (
      <button
        type="button"
        aria-label={`${t("note.showText")}, ${full}`}
        onClick={() => setAsked((s) => new Set(s).add(key))}
        className={actionClass}
      >
        {t("note.showText")}
      </button>
    );
    // Its words aren't there to find or quote from until they are asked for
    const does = menu || !capped ? act : null;
    const removes = row.kind === "marked" || !!onRemoveRef;
    const take = (fromMenu: boolean) => (row.kind === "marked" ? void remove(row.anchor, fromMenu) : removeText(row));
    const actions = menu ? (
      (does || removes) && (
        <DropdownMenu
          onOpenChange={(open) => open && (chosen.current = null)}
          onOpenChangeComplete={(open) => !open && requestAnimationFrame(() => chosen.current?.())}
        >
          <DropdownMenuTrigger
            aria-label={t("noteEditor.refMore", { ref: full })}
            className="row-answers inline-flex size-[48px] shrink-0 items-center justify-center rounded-control text-muted-foreground aria-expanded:bg-wash-current aria-expanded:text-foreground"
          >
            <Ellipsis aria-hidden className="size-[1.125rem]" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" finalFocus={() => !chosen.current}>
            {does && (
              <DropdownMenuItem onClick={() => (chosen.current = does.run)}>
                {does.icon}
                {does.label}
              </DropdownMenuItem>
            )}
            {removes && (
              <DropdownMenuItem variant="destructive" onClick={() => (chosen.current = () => take(true))}>
                <Trash2 aria-hidden />
                {t("note.remove")}
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      )
    ) : (
      <span className={cn("absolute inset-y-0 flex items-center opacity-0 group-focus-within:opacity-100 group-hover:opacity-100", capped ? "right-20" : "right-1")}>
        {does && (
          <button type="button" aria-label={`${does.label}, ${full}`} onClick={does.run} className={actionClass}>
            {does.label}
          </button>
        )}
        {removes && (
          <button type="button" aria-label={t("note.removeReferenceNamed", { ref: full })} title={t("note.removeReference")} onClick={() => take(false)} className={actionClass}>
            {t("note.remove")}
          </button>
        )}
      </span>
    );

    // "denne side" / "s. 3" / "Rom 8" (spoken whole: "på side 3")
    const tag = refTag(locator, spotKey, at);
    const tagText =
      tag?.kind === "thisPage"
        ? t("note.tagThisPage")
        : tag?.kind === "page"
          ? t("note.tagPage", { page: tag.page })
          : tag?.kind === "chapter"
            ? chipLabel({ book: tag.book, chapter: tag.chapter }, locale)
            : "";
    const tagName =
      tag?.kind === "thisPage"
        ? t("note.tagThisPageName")
        : tag?.kind === "page"
          ? t("note.tagPageName", { page: tag.page })
          : tag?.kind === "chapter"
            ? t("note.tagChapterName", { ref: referenceLabel({ book: tag.book, chapter: tag.chapter }, nameOf, locale) })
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

    const labelEl = <span className={cn("font-sans text-phone font-medium whitespace-nowrap tabular-nums", blue)}>{label}</span>;
    // Quoted scripture: roman, never italic (Mads)
    const face = plain ? "font-sans" : "font-serif";
    const sourceEl = (
      <span data-mark-fallback={markLine || undefined} className={cn("font-sans text-control whitespace-nowrap", muted)}>
        {source}
        {tagEl}
      </span>
    );

    const sourceName = (source || tagEl) && (
      <span data-mark-fallback={markLine || undefined} className={cn("min-w-0 max-w-full truncate font-sans text-control", muted)}>
        · {source}
        {tagEl}
      </span>
    );
    const rowClass = cn("group relative rounded-control", pressed ? "bg-wash-current" : "row-answers", lit && LIT_ROW);
    const readProps = {
      type: "button" as const,
      "data-row": row.key,
      "data-spot-own": "",
      "aria-pressed": pressed,
      onClick: read,
      ...hoverProps,
    };
    // Its words make room for the actions that come over their end
    const room = !menu && (removes || does) && ROOM;

    return stacked ? (
      // Phone, or a narrow pane (large text): two lines (label · translation
      // / snippet), fixed height. Tight (#235): the source on its own line
      // when it won't fit, two lines of the words
      <li key={row.key} data-ref-lit={lit || undefined} data-row-tight={tight ? "" : undefined} className={cn("flex items-center", rowClass)}>
        <button {...readProps} className={cn("flex min-h-14 min-w-0 flex-1 flex-col justify-center rounded-control pl-[12px] text-left", tight && "py-1.5", menu ? "pr-1" : "pr-[12px]", !capped && room, focusRing)}>
          <span className={cn("flex min-w-0 items-baseline gap-x-1.5", tight && "flex-wrap")}>
            {labelEl}
            {sourceName}
          </span>
          {(snippet || !tight) && <span className={cn("block min-w-0 text-phone", tight ? "line-clamp-2" : "h-6 truncate", muted, face)}>{snippet}</span>}
          <span className="sr-only">. {readName}</span>
        </button>
        {showText && <span className={cn("flex shrink-0", !menu && "mr-1")}>{showText}</span>}
        {actions}
      </li>
    ) : (
      // Desktop: one line in the list's columns (label | snippet and
      // translation), so snippets line up
      <li key={row.key} data-ref-lit={lit || undefined} className={cn("col-span-full grid grid-cols-subgrid items-center", rowClass)}>
        <button
          {...readProps}
          title={`${full}: ${readName}`}
          className={cn("col-span-2 grid h-10 grid-cols-subgrid content-center items-baseline rounded-control px-[12px] text-left pointer-coarse:h-[48px]", focusRing)}
        >
          {/* Named by what it shows (label, words, translation), then what
              it does */}
          {labelEl}
          <span className={cn("flex min-w-0 items-baseline gap-3", !capped && room, menu && "pr-10")}>
            <span className={cn("min-w-0 flex-1 truncate text-phone", muted, face)}>{snippet}</span>
            <span className={cn(room && "group-focus-within:hidden group-hover:hidden", capped && (menu ? "mr-20" : "mr-18"))}>
              {sourceEl}
              <span className="sr-only">. {readName}</span>
            </span>
          </span>
        </button>
        {showText && <span className={cn("absolute inset-y-0 flex items-center", menu ? "right-12" : "right-1")}>{showText}</span>}
        {menu && <span className="absolute inset-y-0 right-0 flex items-center">{actions}</span>}
        {!menu && actions}
      </li>
    );
  };

  const group = (title: string, items: OverviewRow[], ghosts: typeof gone = []) => {
    const out: React.ReactNode[] = items.map(renderRow);
    for (const g of [...ghosts].sort((a, b) => a.at - b.at)) out.splice(Math.min(g.at, out.length), 0, ghostRow(g));
    const list = (
      <ul aria-label={both ? undefined : t("note.references")} className={cn(!stacked && "col-span-full grid grid-cols-subgrid", stacked && "flex flex-col")}>
        {out}
      </ul>
    );
    // One shape either way (the subhead comes and goes): React keeps the
    // rows, and focus in them, when a group appears or empties
    return (
      <div
        key={title}
        role={both ? "group" : undefined}
        aria-label={both ? title : undefined}
        className={cn(!stacked && "col-span-full grid grid-cols-subgrid")}
      >
        {both && <h4 className="label col-span-full px-[12px] pt-2 pb-1 font-sans">{title}</h4>}
        {list}
      </div>
    );
  };

  return (
    <section ref={sectionRef} className="flex h-full min-h-0 flex-col px-[calc(var(--note-edge)-12px)] pt-1 pb-1.5">
      <div className="flex min-h-0 flex-1 flex-col">
        {bare ? (
          <h3 className="sr-only">{t("note.references")}</h3>
        ) : (
          <div data-measure="head" className="flex min-h-12 shrink-0 items-center justify-between gap-2 pl-[12px]">
            {heading}
            {rows.length > 0 && addVerse(false)}
          </div>
        )}
        {empty ? (
          <p data-measure="body" className="px-[12px] pb-2 font-serif text-phone text-muted-foreground">
            {t("note.emptyBefore")} {addVerse(true)}
            {t("note.emptyAfter")}
          </p>
        ) : (
          // The scrollbar's lane, never wider than the edge it stands in; at
          // large text the bar grows, and the rows end before it
          <ScrollArea className="mr-[max(-8px,calc(12px-var(--note-edge)))] min-h-0 flex-1" viewportClassName={mobile ? "max-h-[inherit]" : undefined}>
            <div data-measure="body" className="pr-[max(min(8px,var(--note-edge)-12px),0.625rem-2px)]">
              <div
                className={cn(
                  !stacked && "grid grid-cols-[minmax(5.5rem,auto)_minmax(0,1fr)] gap-x-3",
                  stacked && "flex flex-col",
                )}
              >
                {text.length > 0 && group(t("note.groupText"), text)}
                {(marked.length > 0 || gone.length > 0) && group(t("note.groupMarked"), marked, gone)}
              </div>
            </div>
          </ScrollArea>
        )}
        {/* The snippets quote Bible text: its copyright link (ToS §7.2),
            naming what's quoted. Under the scroller, never cut by it */}
        {!empty && (
          <div data-measure="credit" className="shrink-0 px-[12px] pt-2">
            <ScriptureCredit quoted={quoted} />
          </div>
        )}
      </div>
      <span role="status" className="sr-only">
        {said}
      </span>
    </section>
  );
}
