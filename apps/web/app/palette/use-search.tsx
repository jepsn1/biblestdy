import type { HighlightColor, Tag } from "@biblestdy/shared";
import { useQuery } from "@tanstack/react-query";
import { Check, CornerDownLeft, Search } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { modKey } from "~/components/hint";
import { announce } from "~/lib/announce";
import { bookLocale, useBookName } from "~/lib/book-name";
import { setHighlightFilter } from "~/lib/highlight-filter";
import { useColorName } from "~/lib/highlight-labels";
import i18n from "~/lib/i18n";
import "../locales/search";
import { api } from "~/lib/query";
import { clearRecent, readRecent, restoreRecent } from "~/lib/recent-passages";
import { cn, focusRing } from "~/lib/utils";
import { openCompare } from "../reader/dialog-events";
import { HIGHLIGHT_SWATCH } from "../reader/highlight-colors";
import { useAllAnnotationsQuery } from "../reader/use-annotations";
import { useAllHighlightsQuery } from "../reader/use-highlights";
import { useAllNotesQuery } from "../reader/use-notes";
import { both, type Command, type ReaderActions } from "./commands";
import { paletteOpener, takeTypeahead } from "./open-palette";
import { matchRanges, search, type GroupId, type PaletteItem } from "./palette-results";

const GROUP_LABEL: Record<GroupId, string> = {
  recent: "palette.groupRecent",
  start: "place.start",
  passage: "palette.groupPassage",
  books: "palette.groupBooks",
  actions: "palette.groupActions",
  notes: "palette.groupNotes",
  annotations: "palette.groupAnnotations",
  highlights: "palette.groupHighlights",
  colors: "palette.groupColors",
  topics: "palette.groupTopics",
  hint: "",
};

/** Rows that name something of the Bible's or the reader's own: in the reading
 * face. Commands and topics are the app talking. */
const CONTENT = new Set<GroupId>(["recent", "start", "passage", "books", "notes", "annotations", "highlights"]);

/** Bold where the typed words hit (visual only: a plain <b>, so screen
 * readers read the row's name in one piece, without "highlighted" noise). */
function Marked({ text, match }: { text: string; match?: string }) {
  const ranges = match ? matchRanges(text, match) : [];
  if (!ranges.length) return text;
  const out: React.ReactNode[] = [];
  let at = 0;
  for (const [a, b] of ranges) {
    if (a > at) out.push(text.slice(at, a));
    out.push(
      <b key={a} className="font-semibold text-foreground">
        {text.slice(a, b)}
      </b>,
    );
    at = b;
  }
  if (at < text.length) out.push(text.slice(at));
  return out;
}

/** Where the search stands: the dialog on a wide screen, the dialog as a full
 * screen (640–767), or the phone's Search page. */
export type SearchIn = "dialog" | "screen" | "page";

/** What choosing a row does to the surface it stood on. */
export interface SearchWays {
  /** A place, a note, a topic: there. */
  go: (href: string, item: PaletteItem) => void;
  /** Something that opens over the page; `inRead`: over the text. */
  over: (run: () => void, inRead?: boolean) => void;
  /** Back to the text, which now looks different. */
  toText: () => void;
  /** Done where it stood (another theme). */
  done: () => void;
}

/** The groups shown in full for these words; `last`: the one just opened. */
type Opened = { query: string; groups: ReadonlySet<GroupId>; last?: GroupId };
/** The Search page's, while another page is on: Back finds the list as it was. */
let keptOpen: Opened | null = null;

/**
 * The search itself, whatever it stands in: the results for what is typed, the
 * row Enter takes, the keys, and what each row does. Its surface gives the field
 * (`fieldProps`) and the list their place.
 */
export function useSearch({
  on,
  place,
  query,
  setQuery,
  inputRef,
  reader,
  commands,
  ways,
  typing = true,
}: {
  /** On screen: it asks for nothing before. */
  on: boolean;
  place: SearchIn;
  query: string;
  setQuery: (next: string | ((q: string) => string)) => void;
  inputRef: RefObject<HTMLInputElement | null>;
  reader: ReaderActions;
  commands: Command[];
  ways: SearchWays;
  /** The field has the focus; without it no row is Enter's. */
  typing?: boolean;
}) {
  const { t } = useTranslation();
  const nameOf = useBookName();
  const locale = bookLocale(i18n.language);
  const listId = useId();
  const [active, setActive] = useState(-1);
  const page = place === "page";
  const touch = place !== "dialog";
  const { notes } = useAllNotesQuery(on);
  const { annotations } = useAllAnnotationsQuery(on);
  const { highlights } = useAllHighlightsQuery(on);
  const { data: tags = [] } = useQuery({
    queryKey: ["tags", "all"],
    queryFn: () => api<Tag[]>("/api/tags").catch(() => []),
    enabled: on,
  });
  const { name: colorNameOf, title: colorTitle, custom: colorLabel } = useColorName();
  // "Ryd" (spec 4) re-reads the list
  const [recentRev, setRecentRev] = useState(0);

  // "Show all 12": until the words change
  const [opened, setOpened] = useState<Opened | null>(() => (page && keptOpen?.query === query ? { ...keptOpen, last: undefined } : null));
  if (opened && opened.query !== query) setOpened(null);
  useEffect(() => {
    if (page) keptOpen = opened;
  }, [page, opened]);

  const { items, words } = useMemo<ReturnType<typeof search>>(() => {
    if (!on) return { items: [], words: false };
    return search(query, {
      locale,
      bookName: nameOf,
      notes,
      annotations,
      highlights,
      tags,
      actions: commands,
      recent: readRecent(),
      here: { book: reader.book, chapter: reader.chapter },
      phone: touch,
      page,
      translationId: reader.translationId,
      translationAbbr: (id) => reader.translations.find((tr) => tr.id === id)?.abbreviation ?? id,
      colorLabel,
      colorWords: (c) => [i18n.t(`menu.colors.${c}`), ...both(`menu.colors.${c}`)],
      labels: {
        closest: t("palette.closest"),
        morePassages: (n) => t("palette.morePassages", { count: n }),
        invalid: t("nav.jumpInvalid"),
        noMatches: (q) => t("palette.noMatches", { q }),
        showAll: (n) => t("searchPage.showAll", { n }),
        focusColor: (name) => t("palette.focusColor", { name }),
        colorDetail: (n) => t("palette.colorDetail", { count: n }),
        untitled: t("palette.untitled"),
        mark: t("palette.kindMark"),
        continueAt: (place, page) =>
          page ? t("place.continueAtPage", { place, page: page + 1 }) : t("place.continueAt", { place }),
        startLine: (line) => t(`place.lines.${line}`),
        compareRef: (ref) => t("palette.compareRef", { ref }),
        writtenOn: (ref) => t("searchPage.writtenOn", { ref }),
      },
    }, opened?.query === query ? opened.groups : undefined);
    // commands is rebuilt each render; its labels follow the state it reads
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, query, notes, annotations, highlights, tags, locale, reader, t, nameOf, colorLabel, touch, page, recentRev, opened, commands.map((a) => a.label + a.checked).join()]);

  const selectable = items.map((it, i) => (it.disabled ? -1 : i)).filter((i) => i >= 0);
  // The first selectable row is highlighted while typing (Enter = top row);
  // on a phone none before typing (spec 4: a finger picks, not Enter)
  const empty = !query.trim();
  useEffect(() => setActive((touch && empty) || !typing ? -1 : (selectable[0] ?? -1)), [query, on, typing]); // eslint-disable-line react-hooks/exhaustive-deps
  // Enter typed ahead (open-palette.ts): go to the top row once it's there
  const [submitAhead, setSubmitAhead] = useState(false);
  useEffect(() => {
    if (!on) setSubmitAhead(false);
  }, [on]);

  const rowId = (i: number) => (items[i] ? `${listId}-${items[i].id}` : undefined);
  const activeId = rowId(active);
  // Keep the highlighted row in view; the focus is on it when the field's isn't
  const focusRow = useRef(false);
  useEffect(() => {
    const el = activeId ? document.getElementById(activeId) : null;
    el?.scrollIntoView({ block: "nearest" });
    if (el && (focusRow.current || document.getElementById(listId)?.contains(document.activeElement))) el.focus({ preventScroll: true });
    focusRow.current = false;
  }, [activeId, listId]);

  function run(item: PaletteItem, newTab = false) {
    if (item.disabled) return;
    if (item.opens) {
      // Its first new row takes this one's place. The field keeps the focus
      // (and the keyboard) if it has it, else the row gets it
      focusRow.current = document.activeElement !== inputRef.current;
      setActive(items.indexOf(item));
      setOpened({ query, groups: new Set([...(opened?.groups ?? []), item.opens]), last: item.opens });
      return;
    }
    if (item.compare) {
      // The dialog over the reader, which stays where it is
      const range = item.compare;
      ways.over(() => openCompare({ range, returnTo: paletteOpener() }), true);
      return;
    }
    if (item.filterColor) {
      // As the colour key: this colour in full, the others faded (the key
      // shows it and resets it; read out, no toast — #257)
      setHighlightFilter(new Set<HighlightColor>([item.filterColor]));
      announce(t("colourKey.showing", { colors: colorTitle(item.filterColor) }));
      ways.toText();
      return;
    }
    if (item.action) {
      const a = commands.find((x) => x.id === item.action);
      if (!a) return;
      if (a.keepOpen) return a.run();
      if (a.id === "prev" || a.id === "next") return ways.go((a.id === "prev" ? reader.prevHref : reader.nextHref)!, item);
      if (a.opensDialog) return ways.over(a.run, a.inRead);
      a.run();
      ways.done();
      return;
    }
    if (!item.href) return;
    // A margin note in another version: read in that one (the reader's sticky
    // choice, as the translation chooser sets it), so it's there on arrival
    if (item.translationId) localStorage.setItem("translationId", item.translationId);
    if (newTab) window.open(item.href, "_blank", "noopener");
    else ways.go(item.href, item);
  }

  useEffect(() => {
    if (!submitAhead) return;
    const i = selectable[0];
    if (touch && empty) return setSubmitAhead(false); // phone: Enter on nothing typed does nothing
    if (i === undefined) return; // results still coming
    setSubmitAhead(false);
    run(items[i]);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once results exist
  }, [submitAhead, items]);

  function move(dir: 1 | -1) {
    if (selectable.length === 0) return;
    const i = selectable.indexOf(active);
    setActive(selectable[(i + dir + selectable.length) % selectable.length]);
  }

  function onKeyDown(e: KeyboardEvent<HTMLElement>) {
    if (e.key === "ArrowDown" || (e.ctrlKey && e.key === "n")) {
      e.preventDefault();
      move(1);
    } else if (e.key === "ArrowUp" || (e.ctrlKey && e.key === "p")) {
      e.preventDefault();
      move(-1);
    } else if (e.key === "Enter") {
      if (e.nativeEvent.isComposing) return; // the IME's own Enter
      e.preventDefault();
      const item = items[active];
      if (item) run(item, e.metaKey || e.ctrlKey);
    } else if (e.key === "Tab" && !e.shiftKey && items[active]?.complete) {
      e.preventDefault();
      setQuery(items[active].complete!);
    }
  }

  const count = selectable.filter((i) => !items[i].opens).length;
  /** A group just opened: its name and how many it holds. */
  const openedNow = opened?.last ? `${t(GROUP_LABEL[opened.last])}: ${items.filter((it) => it.group === opened.last).length}` : "";
  const quotesShown = items.some((it) => it.group === "highlights" || it.group === "annotations");
  // Result count for screen readers, settled (not every keystroke)
  const [status, setStatus] = useState("");
  useEffect(() => {
    const id = window.setTimeout(() => setStatus(openedNow || (count > 0 ? t("palette.count", { count }) : t("palette.noResults"))), 400);
    return () => window.clearTimeout(id);
  }, [count, openedNow, t]);

  // Rows by group, each a labelled role=group for screen readers
  const groups: { group: GroupId; rows: { item: PaletteItem; i: number }[] }[] = [];
  items.forEach((item, i) => {
    const last = groups[groups.length - 1];
    if (last?.group === item.group) last.rows.push({ item, i });
    else groups.push({ group: item.group, rows: [{ item, i }] });
  });

  function row(item: PaletteItem, i: number) {
    return (
      // Keyboard goes through the input (aria-activedescendant), as in any
      // combobox; a row has the focus only after "Show all" without the field
      <li
        key={item.id}
        id={rowId(i)}
        tabIndex={-1}
        onKeyDown={(e) => e.key !== "Tab" && onKeyDown(e)}
        role="option"
        aria-selected={i === active}
        aria-disabled={item.disabled || undefined}
        aria-checked={item.checked}
        // Keep focus in the input; activation is a click (screen readers and
        // voice control send only click). Middle-click = new tab.
        onMouseDown={(e) => e.preventDefault()}
        onClick={(e) => run(item, e.metaKey || e.ctrlKey)}
        onAuxClick={(e) => e.button === 1 && run(item, true)}
        onMouseMove={() => !item.disabled && active !== i && setActive(i)}
        className={cn("palette-row", focusRing, "focus-visible:ring-inset", !item.disabled && "cursor-pointer", item.group === "hint" && "font-serif text-reading")}
      >
        {item.color && (
          <span className="size-3 shrink-0 rounded-full ring-1 ring-foreground/15" style={{ backgroundColor: HIGHLIGHT_SWATCH[item.color] }} aria-hidden />
        )}
        <span className="min-w-0 flex-1">
          <span
            data-quiet={item.opens && ""}
            className={cn(
              "block break-words",
              item.opens ? "font-medium" : CONTENT.has(item.group) && !item.disabled && "font-serif",
              page && item.group === "recent" && "py-[2px] text-lead font-medium",
              page && item.group === "start" && "text-reading font-semibold",
            )}
          >
            <Marked text={item.label} match={item.match} />
            {item.color && !item.filterColor && !colorLabel(item.color) && (
              <span className="sr-only">{` (${colorNameOf(item.color)})`}</span>
            )}
          </span>
          {item.detail && (
            <span data-quiet="" className={cn("block font-sans text-control", !item.disabled && "truncate")}>
              <Marked text={item.detail} match={item.match} />
            </span>
          )}
        </span>
        {item.kind && (
          <span data-quiet="" className="shrink-0 text-control">
            <Marked text={item.kind} match={item.match} />
          </span>
        )}
        {item.checked && <Check className="size-4 shrink-0" aria-hidden />}
        {item.shortcut && (
          <kbd data-quiet="" className="shrink-0 font-sans text-control pointer-coarse:hidden">
            {item.shortcut}
          </kbd>
        )}
        {i === active && !item.disabled && (
          <CornerDownLeft className="size-4 shrink-0 text-muted-foreground pointer-coarse:hidden" aria-hidden />
        )}
      </li>
    );
  }

  // "Ryd" (spec 4): forget the chapters read; "Recent cleared · Undo" in
  // the same spot until the search is left (#257 panel D4)
  const [cleared, setCleared] = useState<ReturnType<typeof clearRecent> | null>(null);
  // Phone, nothing typed: "Senest læst" heads the list with its "Ryd" — a
  // button can't sit in the listbox, so its heading sits just above it
  const recentAbove = touch && empty && groups[0]?.group === "recent";
  const recent = {
    /** The list starts with them, and the surface gives them their heading. */
    above: recentAbove,
    headingId: `${listId}-g-recent`,
    cleared: touch && empty && !recentAbove && cleared !== null,
    clear() {
      // On the page no chapter is on screen: all of them
      setCleared(clearRecent(page ? null : { book: reader.book, chapter: reader.chapter }));
      setRecentRev((r) => r + 1);
    },
    restore() {
      if (cleared) restoreRecent(cleared);
      setCleared(null);
      setRecentRev((r) => r + 1);
    },
    forget: () => setCleared(null),
  };

  const fieldProps = {
    ref: inputRef,
    role: "combobox",
    "aria-expanded": true,
    "aria-controls": listId,
    "aria-autocomplete": "list",
    "aria-activedescendant": activeId,
    "aria-label": t("palette.title"),
    autoComplete: "off",
    autoCapitalize: "off",
    autoCorrect: "off",
    spellCheck: false,
    // Phone: the keyboard's blue "Søg" key (spec 5); type=text, never
    // type=search (WebKit's own cancel button, Esc-clears)
    inputMode: touch ? "search" : undefined,
    enterKeyHint: touch ? "search" : "go",
    value: query,
    // Keys typed before it had focus (open-palette.ts) come in here;
    // writing carries on at their end
    onFocus: (e: React.FocusEvent<HTMLInputElement>) => {
      const ahead = takeTypeahead();
      if (ahead.text) setQuery((q) => q + ahead.text);
      else e.currentTarget.setSelectionRange(query.length, query.length);
      if (ahead.enter) setSubmitAhead(true);
    },
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
      setSubmitAhead(false); // typing on: no stale Enter
      setQuery(e.target.value);
    },
    onKeyDown,
  } as const;

  const list = (
    <>
      <ul id={listId} role="listbox" aria-label={t("palette.title")} className={touch ? cn("palette-cards", page && "px-0!") : "palette-list"}>
        {groups.map(({ group, rows }, g) => {
          const heading = GROUP_LABEL[group];
          if (!heading) return rows.map(({ item, i }) => row(item, i));
          const hid = `${listId}-g-${group}`;
          return (
            // A section: space above it, its name staying put while its rows
            // scroll; on a phone its rows lie on a card, as on Notes
            <li key={`${group}-${g}`} role="presentation" >
              {!(recentAbove && g === 0) && (
                <div id={hid} className="label" aria-hidden>
                  {t(heading)}
                </div>
              )}
              <ul role="group" aria-labelledby={hid}>
                {rows.map(({ item, i }) => row(item, i))}
              </ul>
            </li>
          );
        })}
      </ul>
      {words && (
        <p className={cn("max-w-[36rem] text-control text-pretty text-muted-foreground", page ? "pt-[20px]" : touch ? "px-[20px] pt-[20px]" : "px-[20px] pb-[12px]")}>
          {t("searchPage.notTheText")}
        </p>
      )}
    </>
  );

  return { fieldProps, list, listId, count, empty, status, quotesShown, recent };
}

/** The magnifier in the field. */
export function FieldGlass() {
  return <Search className="pointer-events-none absolute top-1/2 left-[14px] z-10 size-5 -translate-y-1/2 text-muted-foreground" aria-hidden />;
}

/** Search tips (folded away under the list): what you can type. */
const TIPS = ["passage", "words", "color", "prefix"] as const;

/** The tips' lines; the keys only where there are some. */
export function TipsList({ id, className }: { id: string; className?: string }) {
  const { t } = useTranslation();
  return (
    <dl id={id} className={cn("palette-tips", className)}>
      {TIPS.map((k) => (
        <div key={k}>
          <dt>{t(`palette.tip.${k}`)}</dt>
          <dd>{t(`palette.tip.${k}Says`)}</dd>
        </div>
      ))}
      <div>
        <dt>↑ ↓ ↵</dt>
        <dd>{t("palette.tip.keysSays", { mod: modKey() })}</dd>
      </div>
    </dl>
  );
}
