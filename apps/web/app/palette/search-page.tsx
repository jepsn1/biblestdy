import { ChevronDown, X } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router";
import { UndoInPlace } from "~/components/undo-in-place";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { opensPalette } from "~/lib/shortcuts";
import { cn, focusRing } from "~/lib/utils";
import "../locales/search";
import { replayTours } from "../notes/tour-memory";
import { ScriptureCredit } from "../reader/scripture-credit";
import { useKeyboardCover, useTabAgain } from "../tabs/bar-state";
import { TabPage } from "../tabs/tab-page";
import { useTabSpot } from "../tabs/use-tab-spot";
import { useCommands, useNewNote } from "./commands";
import { useDragDropsKeyboard, useShortHint } from "./phone-field";
import { usePlacedReader } from "./placed-reader";
import { FieldGlass, TipsList, useSearch } from "./use-search";

/**
 * Search as a phone's page (docs/phone-tabs-spec.md): the dialog's search
 * (use-search.tsx) under a title. The keyboard stays down until the field is
 * tapped; before that the places read lately and good places to start. Leaving
 * keeps the words and the place in the results; the tab pressed again goes to
 * the top, with the cursor in the field.
 */
export function SearchPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { back, save } = useTabSpot("search");
  const [query, setWords] = useState(back?.words ?? "");
  const [typing, setTyping] = useState(false);
  const [tipsOpen, setTipsOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const keyboard = useKeyboardCover();
  const { reader, toRead } = usePlacedReader();
  const newNote = useNewNote(reader, (id) => navigate(`/read/${reader.book}/${reader.chapter}?note=${id}`));
  const commands = useCommands(reader, newNote, () => {
    replayTours();
    void navigate("/notes"); // where it starts
  });

  /** Where the results were left, until they are long enough to stand there. */
  const wanted = useRef(back?.top ?? 0);
  const setQuery: typeof setWords = (next) => {
    wanted.current = 0;
    viewport.current?.scrollTo({ top: 0 });
    setWords(next);
  };
  useLayoutEffect(() => {
    const el = viewport.current;
    if (!el || !wanted.current) return;
    el.scrollTop = wanted.current;
    if (el.scrollTop >= wanted.current - 1) wanted.current = 0;
  });
  useEffect(() => {
    const el = viewport.current;
    if (!el) return;
    const keep = () => save({ words: query, top: wanted.current || el.scrollTop });
    const own = () => void (wanted.current = 0); // a finger on it: the place is theirs
    keep();
    el.addEventListener("scroll", keep, { passive: true });
    el.addEventListener("pointerdown", own, { passive: true });
    return () => {
      el.removeEventListener("scroll", keep);
      el.removeEventListener("pointerdown", own);
    };
  }, [query, save]);

  const toField = () => {
    wanted.current = 0;
    viewport.current?.scrollTo({ top: 0 });
    input.current?.focus();
  };
  useTabAgain("search", toField);
  // ⌘K / Ctrl+K or `/` opened the page, or was pressed on it
  const byKey = (useLocation().state as { typing?: true } | null)?.typing === true;
  useEffect(() => {
    if (byKey) input.current?.focus();
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (!opensPalette(e)) return;
      e.preventDefault();
      input.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [byKey]);

  useDragDropsKeyboard(typing, viewport, input);
  const shortHint = useShortHint(true, input);

  const { fieldProps, list, listId, count, empty, status, quotesShown, recent } = useSearch({
    on: true,
    place: "page",
    query,
    setQuery,
    inputRef: input,
    reader,
    commands,
    typing,
    ways: {
      // A place read lately opens where it was left; any other at its verse
      go: (href, item) => void navigate(href, item.group === "recent" ? { state: { tab: true } } : undefined),
      over: (run, inRead) => (inRead ? toRead(run) : run()),
      toText: () => toRead(),
      done: () => {},
    },
  });

  return (
    <TabPage title={t("tabs.search")} viewportRef={viewport}>
      {/* The field stands 16 under the title, not a section's 28 */}
      <div className="-mt-[12px]">
        <div className="flex items-center gap-[4px]">
          <div className="relative min-w-[60%] flex-1">
            <FieldGlass />
            <Input
              {...fieldProps}
              onFocus={(e) => {
                setTyping(true);
                fieldProps.onFocus(e);
              }}
              onBlur={() => setTyping(false)}
              onKeyDown={(e) => {
                if (e.key === "Escape" && query) setQuery("");
                else if (e.key === "Enter" && empty) e.currentTarget.blur();
                else fieldProps.onKeyDown(e);
              }}
              placeholder={shortHint ? t("palette.placeholderShort") : t("palette.placeholder")}
              className={cn("h-[max(48px,2.75rem)] pl-[calc(1.25rem+24px)] focus-visible:bg-raised", query ? "pr-[48px]" : "pr-[10px]")}
            />
            {query && (
              <button
                type="button"
                aria-label={t("palette.clearSearch")}
                // The keyboard stays as it is: up while typing, down after
                onPointerDown={(e) => e.preventDefault()}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setQuery("")}
                className={cn("absolute inset-y-0 right-0 flex w-[48px] items-center justify-center rounded-field text-muted-foreground answers active:text-foreground", focusRing)}
              >
                <X className="size-5" aria-hidden />
              </button>
            )}
          </div>
          {/* Very large text on a small screen: the words come first (× clears,
              a drag drops the keyboard) */}
          {typing && (
            <button
              type="button"
              // It goes when the field loses the focus: no step for the Tab key (Esc clears)
              tabIndex={-1}
              onPointerDown={(e) => e.preventDefault()}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setQuery("");
                input.current?.blur();
              }}
              className="row-answers -mr-[8px] hidden min-h-[48px] min-w-[48px] shrink-0 items-center justify-center rounded-control px-[8px] @min-[15rem]:flex text-[clamp(16px,1rem,24px)] leading-tight font-medium"
            >
              {t("palette.cancel")}
            </button>
          )}
        </div>
        <div role="status" className="sr-only">
          {status}
        </div>
        <div className="pt-[12px]">
          {recent.above && (
            <div className="flex items-center justify-between gap-[8px] pl-[20px]">
              <span id={recent.headingId} aria-hidden className="label">
                {t("searchPage.recent")}
              </span>
              <Button variant="ghost" size="touch" aria-label={t("searchPage.clearRecent")} onClick={recent.clear} className="px-[20px] text-control text-muted-foreground">
                {t("palette.clearRecent")}
              </Button>
            </div>
          )}
          {recent.cleared && (
            <div className="flex min-h-[48px] items-center px-[20px] text-control">
              <UndoInPlace label={t("searchPage.recentCleared")} ms={Infinity} onUndo={recent.restore} onGone={recent.forget} />
            </div>
          )}
          {list}
        </div>
        {/* Marked words quote Bible text: its copyright link (ToS §7.2) */}
        {quotesShown && <ScriptureCredit className="px-[20px] pt-[20px]" />}
        {(empty || count === 0) && (
          <div className="surface-card mt-[28px] p-[8px]">
            <button
              type="button"
              aria-expanded={tipsOpen}
              aria-controls={`${listId}-tips`}
              onClick={() => setTipsOpen((o) => !o)}
              className={cn("palette-row min-h-[56px] w-full text-left answers", focusRing)}
            >
              <span className="min-w-0 flex-1">{t("palette.tips")}</span>
              <ChevronDown aria-hidden className={cn("size-4 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none", tipsOpen && "rotate-180")} />
            </button>
            {tipsOpen && <TipsList id={`${listId}-tips`} className="gap-[12px] px-[12px]" />}
          </div>
        )}
        {/* What the keyboard covers can still be scrolled clear of it */}
        {!!keyboard && <div aria-hidden style={{ height: keyboard }} />}
      </div>
      {newNote.choice}
    </TabPage>
  );
}
