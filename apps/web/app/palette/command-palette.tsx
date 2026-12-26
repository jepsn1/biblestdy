import { ChevronRight, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { UndoInPlace } from "~/components/undo-in-place";
import { Button } from "~/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "~/components/ui/dialog";
import { Input } from "~/components/ui/input";
import { ScrollArea } from "~/components/ui/scroll-area";
import { useIsMobile } from "~/hooks/use-mobile";
import { useBookName } from "~/lib/book-name";
import { keyboardUp } from "~/lib/safe-area";
import { cn, focusRing } from "~/lib/utils";
import { ScriptureCredit } from "../reader/scripture-credit";
import { useCommands, useNewNote, type ReaderActions } from "./commands";
import { paletteOpener } from "./open-palette";
import { useDragDropsKeyboard, useShortHint } from "./phone-field";
import { FieldGlass, TipsList, useSearch } from "./use-search";

/**
 * Command palette + omni search (⌘K / Ctrl+K anywhere, `/` when not typing):
 * empty, a few commands and recently read; typed, one search over passages,
 * books, your highlight colours, notes, margin notes and highlights (by
 * passage or words, marks also by their marked words), topics and commands,
 * the typed words in bold. Keyboard-first (↑/↓, Enter, ⌘/Ctrl+Enter = new
 * tab, Tab completes a book, Esc closes); every row is clickable. How to
 * search sits folded under the list ("Search tips"), not in a footer. Full
 * screen from 640 to 767 with a worded way back; below that the phone's Search
 * page has the same search (search-page.tsx). Never fetches scripture.
 */
export function CommandPalette({
  open,
  onOpenChange,
  reader,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  reader: ReaderActions;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const nameOf = useBookName();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  /** After closing: back where focus was (Esc), the text (navigated), or
   * nothing (another dialog took over). */
  const nextFocus = useRef<"return" | "text" | "none">("return");
  const afterClose = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (open) nextFocus.current = "return";
  }, [open]);

  // Phone (#243, spec 6): the screen is opaque over the whole layout
  // viewport — whatever iOS shows behind its keyboard, or after a pan, is
  // the screen's own colour — and its column follows the visible area. One
  // rAF per change, a transform (no re-layout per frame), only when moved.
  const [column, setColumn] = useState<HTMLDivElement | null>(null);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!open || !isMobile || !vv || !column) return;
    let frame = 0;
    let top = NaN;
    let height = NaN;
    const write = () => {
      frame = 0;
      if (vv.offsetTop !== top) column.style.setProperty("--vv-top", `${(top = vv.offsetTop)}px`);
      if (vv.height !== height) {
        column.style.setProperty("--vv-h", `${(height = vv.height)}px`);
        // Keyboard up (#251): it covers the home indicator, so the list's
        // end needs no inset of its own — never both
        if (keyboardUp(vv.height, document.documentElement.clientHeight)) column.style.setProperty("--vv-safe-bottom", "0px");
        else column.style.removeProperty("--vv-safe-bottom");
      }
    };
    const update = () => {
      if (!frame) frame = requestAnimationFrame(write);
    };
    write();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => {
      cancelAnimationFrame(frame);
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
    };
  }, [open, isMobile, column]);

  // Phone (spec 8): the open screen is a history entry, so Android's back
  // and the iOS edge swipe close it (popstate) and nothing else. Every way
  // out unwinds it (closeVia); a jump replaces it. Idempotent per open
  // (StrictMode runs effects twice).
  const entry = useRef<number | null>(null);
  const entryOnTop = () => entry.current !== null && window.history.state?.palette === entry.current;
  const closeNow = useRef(() => onOpenChange(false));
  closeNow.current = () => onOpenChange(false);
  useEffect(() => {
    if (!open || !isMobile) return;
    if (!entryOnTop()) {
      entry.current = Date.now();
      window.history.pushState({ ...window.history.state, palette: entry.current }, "");
    }
    const onPop = () => {
      if (entryOnTop()) return;
      entry.current = null;
      closeNow.current();
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [open, isMobile]);
  useEffect(() => {
    if (open) return;
    if (entryOnTop()) window.history.back(); // closed some other way: unwind it
    entry.current = null;
  }, [open]);
  /** Every close that isn't a jump: our entry on top → back (popstate
   * closes); missing (deep link, entry lost) → close at once, so Cancel
   * never leaves the site. */
  function closeVia() {
    if (entryOnTop()) window.history.back();
    else onOpenChange(false);
  }
  /** A jump: closes, and the new page takes our entry's place. */
  function leave(href: string) {
    const replace = entryOnTop();
    entry.current = null;
    onOpenChange(false);
    navigate(href, replace ? { replace } : undefined);
  }

  const viewportRef = useRef<HTMLDivElement>(null);
  useDragDropsKeyboard(open && isMobile, viewportRef, inputRef);
  const shortHint = useShortHint(open && isMobile, inputRef, column);
  const newNote = useNewNote(reader);
  const commands = useCommands(reader, newNote);
  const [tipsOpen, setTipsOpen] = useState(false);
  useEffect(() => {
    if (open) return;
    setQuery("");
    setTipsOpen(false);
  }, [open]);

  const { fieldProps, list, listId, count, empty, status, quotesShown, recent } = useSearch({
    on: open,
    place: isMobile ? "screen" : "dialog",
    query,
    setQuery,
    inputRef,
    reader,
    commands,
    ways: {
      go(href) {
        nextFocus.current = "text";
        leave(href);
      },
      over(run) {
        nextFocus.current = "none";
        afterClose.current = run;
        closeVia();
      },
      toText() {
        nextFocus.current = "text";
        closeVia();
      },
      done: closeVia,
    },
  });
  const here = `${nameOf(reader.book)} ${reader.chapter}`;

  const input = (
    <Input
      {...fieldProps}
      placeholder={isMobile && shortHint ? t("palette.placeholderShort") : t("palette.placeholder")}
      // A floor in px on phones: large text keeps the list's room
      className={cn("pl-[calc(1.25rem+24px)]", isMobile && "h-auto min-h-[48px] py-1", isMobile && query ? "pr-[48px]" : "pr-[10px]")}
    />
  );

  // How to search: the last thing in the scroller, folded, and only before typing or when nothing's found
  // (outside the listbox: a listbox holds only options)
  const showTips = empty || count === 0;
  const tips = showTips && (
    <div className={isMobile ? "px-[20px] pt-[24px] pb-[20px]" : "px-[20px] pb-[8px]"}>
      <Button
        variant="ghost"
        size="compact"
        aria-expanded={tipsOpen}
        aria-controls={`${listId}-tips`}
        // A click keeps typing in the field (↑/↓ still work); Tab reaches it too
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => setTipsOpen((o) => !o)}
        className="-ml-[10px] text-muted-foreground aria-expanded:bg-transparent"
      >
        <ChevronRight className={cn("transition-transform motion-reduce:transition-none", tipsOpen && "rotate-90")} aria-hidden />
        {t("palette.tips")}
      </Button>
      {tipsOpen && <TipsList id={`${listId}-tips`} />}
    </div>
  );

  return (
    <>
      <Dialog
        open={open}
        backCloses={false}
        onOpenChange={(next, details) => {
          // Esc with text typed clears it first; a second Esc closes
          if (!next && details?.reason === "escape-key" && query) {
            details.cancel();
            setQuery("");
            return;
          }
          // Phone: every close unwinds our history entry first (spec 8)
          if (!next && isMobile) {
            details?.cancel();
            closeVia();
            return;
          }
          onOpenChange(next);
        }}
        onOpenChangeComplete={(isOpen) => {
          if (isOpen) return;
          const fn = afterClose.current;
          afterClose.current = null;
          fn?.();
        }}
      >
        <DialogContent
          showCloseButton={false}
          variant={isMobile ? "screen" : "frame"}
          initialFocus={inputRef}
          finalFocus={() => {
            if (nextFocus.current === "none") return false;
            if (nextFocus.current === "text") return document.getElementById("chapter-text") ?? true;
            const opener = paletteOpener();
            if (opener?.isConnected) return opener;
            // Phone: the Søg that opened it, else the text (spec 8)
            return (isMobile && document.getElementById("chapter-text")) || true;
          }}
          className={
            isMobile ? "bg-page" : "top-[12dvh] max-h-[76dvh] translate-y-0 sm:max-w-xl"
          }
        >
          <DialogTitle className="sr-only">{t("palette.title")}</DialogTitle>
          {isMobile ? (
            // The column follows the visible area (keyboard up, iOS pan)
            <div
              ref={setColumn}
              // Sides: clear of a landscape notch (#251)
              className="flex flex-col overflow-hidden pr-(--safe-right) pl-(--safe-left)"
              style={{ height: "var(--vv-h, 100%)", transform: "translate3d(0, var(--vv-top, 0px), 0)" }}
            >
              <div
                className="flex shrink-0 items-center gap-[4px] border-b border-transparent pt-[calc(var(--safe-top)+4px)] pr-[8px] pb-[4px] pl-[20px] has-[~[data-overflow-y-start]]:border-hair"
              >
                {/* The field comes first: at least 60% of the bar at any text size */}
                <div className="relative min-w-[60%] flex-1">
                  <FieldGlass />
                  {input}
                  {query && (
                    <button
                      type="button"
                      aria-label={t("palette.clearSearch")}
                      // The keyboard stays up: focus never leaves the field
                      onPointerDown={(e) => e.preventDefault()}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        setQuery("");
                        inputRef.current?.focus();
                      }}
                      className={cn("absolute inset-y-0 right-0 flex w-[48px] items-center justify-center rounded-field text-muted-foreground answers active:text-foreground", focusRing)}
                    >
                      <X className="size-5" aria-hidden />
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  aria-label={t("palette.cancelTo", { ref: here })}
                  onClick={closeVia}
                  // Grows with large text to 24px (#262 D4: at 200% it was the
                  // smallest word on the screen); the field gives way
                  className="row-answers flex min-h-[48px] min-w-[48px] shrink-0 items-center justify-center rounded-control px-[12px] text-[clamp(16px,1rem,24px)] leading-tight font-medium"
                >
                  {t("palette.cancel")}
                </button>
              </div>
              <div role="status" className="sr-only">
                {status}
              </div>
              <ScrollArea
                className="min-h-0 flex-1"
                viewportRef={viewportRef}
                // The list ends above the home indicator, or the keyboard (#251)
                viewportClassName="overscroll-contain pb-[var(--vv-safe-bottom,var(--corner-bottom))]"
              >
                {recent.above && (
                  <div className="flex items-center justify-between gap-[8px] pt-[8px] pr-[20px] pl-[40px]">
                    <span id={recent.headingId} aria-hidden className="label">
                      {t("palette.groupRecent")}
                    </span>
                    <Button
                      variant="ghost"
                      size="touch"
                      aria-label={t("palette.clearRecentName")}
                      onPointerDown={(e) => e.preventDefault()}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        recent.clear();
                        inputRef.current?.focus();
                      }}
                      className="px-[20px] text-control text-muted-foreground"
                    >
                      {t("palette.clearRecent")}
                    </Button>
                  </div>
                )}
                {recent.cleared && (
                  <div className="flex min-h-[48px] items-center px-[40px] pt-[8px] text-control">
                    <UndoInPlace
                      label={t("palette.recentCleared")}
                      ms={Infinity}
                      onUndo={() => {
                        recent.restore();
                        inputRef.current?.focus();
                      }}
                      onGone={recent.forget}
                    />
                  </div>
                )}
                {list}
                {/* Marked words quote Bible text: its copyright link (ToS §7.2) */}
                {quotesShown && (
                  <ScriptureCredit
                    className="px-[20px] pt-[20px]"
                    replace={entryOnTop()}
                    onFollow={() => {
                      entry.current = null;
                      onOpenChange(false);
                    }}
                  />
                )}
                {tips}
              </ScrollArea>
            </div>
          ) : (
            <>
              <div className="flex shrink-0 items-center gap-[8px] border-b border-transparent p-[12px] has-[~[data-overflow-y-start]]:border-hair">
                <div className="relative min-w-0 flex-1">
                  <FieldGlass />
                  {input}
                </div>
                {/* A worded way out on every screen (an iPad without keyboard too) */}
                <Button variant="ghost" size="touch" className="shrink-0" onClick={() => onOpenChange(false)}>
                  <span className="pointer-coarse:hidden">{t("palette.close")}</span>
                  <span className="hidden pointer-coarse:inline">{t("palette.backTo", { ref: here })}</span>
                </Button>
              </div>
              <div role="status" className="sr-only">
                {status}
              </div>
              <ScrollArea className="min-h-0 flex-1" viewportClassName="max-h-[min(60dvh,32rem)]">
                {list}
                {tips}
              </ScrollArea>
              {/* Marked words quote Bible text: its copyright link (ToS §7.2) */}
              {quotesShown && (
                <ScriptureCredit className="shrink-0 border-t border-transparent px-[20px] py-[8px] [[data-overflow-y-end]~&]:border-hair" onFollow={() => onOpenChange(false)} />
              )}
            </>
          )}
        </DialogContent>
      </Dialog>
      {newNote.choice}
    </>
  );
}