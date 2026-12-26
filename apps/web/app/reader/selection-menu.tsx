import type { AnnotationMark, HighlightColor } from "@biblestdy/shared";
import { HIGHLIGHT_COLORS } from "@biblestdy/shared";
import { Menu as MenuPrimitive } from "@base-ui/react/menu";
import { Check, X } from "lucide-react";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
} from "~/components/ui/dropdown-menu";
import { Button } from "~/components/ui/button";
import { Drawer, DrawerContent, DrawerTitle } from "~/components/lazy-drawer";
import { Popover, PopoverContent } from "~/components/ui/popover";
import { ScrollArea } from "~/components/ui/scroll-area";
import { useColorName } from "~/lib/highlight-labels";
import { useLiveShortcut } from "~/lib/shortcuts";
import { cn, focusRing } from "~/lib/utils";
import { HIGHLIGHT_SWATCH } from "./highlight-colors";
import { SELECTION_UI_ATTR } from "./selection-ui";

/**
 * Items never close the menu themselves: the shell does (Base UI on item
 * press, the drawer items explicitly) and reports it via onOpenChange — so
 * the caller learns whether a key closed it and can return focus.
 *
 * The reader's action menu (#63) — one component for every "do something
 * with these words" moment: a fresh selection, a tap on an existing
 * highlight, and (#65) keyboard selections. Same children, two shells:
 * - Desktop: a Base UI menu (role=menu, arrow keys, Esc, focus return)
 *   anchored to a virtual rect — the selected line.
 * - Phone: a non-modal bottom drawer with big targets; the text stays
 *   interactive so the selection handles keep working.
 *
 *   <ActionMenu open anchor mobile label onOpenChange>
 *     <ActionMenuColors … /> <ActionMenuSeparator />
 *     <ActionMenuItem onSelect={…}>Copy</ActionMenuItem>
 *   </ActionMenu>
 */

/** Anything with a live rect — re-read on every reposition. */
export type VirtualAnchor = { getBoundingClientRect: () => DOMRect };

type Ctx = { mobile: boolean; close: (keyboard?: boolean) => void };
export const MenuCtx = createContext<Ctx>({ mobile: false, close: () => {} });

/** Closed by keyboard (Esc, Enter on an item)? Then the caller moves focus
 * back to the text; pointer closes leave focus alone (no stray rings). */
function byKeyboard(event: Event | undefined) {
  // Base UI hands over React's synthetic event for item presses, the native
  // one for Esc — compare by type, not instanceof
  const e = (event as (Event & { nativeEvent?: Event }) | undefined)?.nativeEvent ?? event;
  if (!e) return false;
  return e.type.startsWith("key") || (e.type === "click" && (e as MouseEvent).detail === 0);
}

/** Outside presses that never close the menu: the phone's selection handles,
 * and the words themselves — the reader decides what a press on a word means
 * (a new selection replaces the menu, a plain click closes it). Without this
 * the tap that opens the drawer would also count as its outside press. */
function keepsOpen(details: { reason: string; event?: Event }) {
  if (details.reason !== "outside-press") return false;
  const target = details.event?.target as Element | null | undefined;
  return !!target?.closest?.(`[${SELECTION_UI_ATTR}], [data-word]`);
}

export function ActionMenu({
  open,
  onOpenChange,
  anchor,
  mobile,
  label,
  heading,
  children,
}: {
  open: boolean;
  /** `keyboard`: closed by a key — return focus to where the reader was. */
  onOpenChange: (open: boolean, keyboard: boolean) => void;
  anchor: VirtualAnchor | null;
  mobile: boolean;
  /** Accessible name of the menu ("Selection", "Highlight"). */
  label: string;
  /** Phone: the words' reference, on Close's line. */
  heading?: string;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const close = (keyboard = false) => onOpenChange(false, keyboard);
  if (mobile) {
    return (
      <MenuCtx.Provider value={{ mobile, close }}>
        <Drawer
          open={open}
          modal={false}
          showSwipeHandle
          onOpenChange={(next, details) => {
            if (!next && keepsOpen(details)) return;
            onOpenChange(next, byKeyboard(details.event));
          }}
        >
          <DrawerContent {...{ [SELECTION_UI_ATTR]: "" }} finalFocus={false}>
            <DrawerTitle className="sr-only">{label}</DrawerTitle>
            {/* Everything shows at normal text on a small phone; at large text
                it scrolls (no nested "more"), and a fade at the bottom says
                there's more. The selection stays in sight above */}
            {heading && (
              <div className="flex min-h-[44px] shrink-0 items-center justify-between gap-2 pr-[8px] pl-[24px]">
                <span aria-hidden className="min-w-0 truncate text-list font-medium text-muted-foreground">
                  {heading}
                </span>
                <Button variant="ghost" size="touch" className="shrink-0 gap-[6px] px-[12px] text-list" onClick={(e) => close(e.detail === 0)}>
                  <X aria-hidden />
                  {t("note.closeShort")}
                </Button>
              </div>
            )}
            <ScrollArea className={OVERFLOW_FADE} viewportClassName={MENU_DRAWER_MAX_H}>
              <div className={cn("flex flex-col px-3 pb-3", !heading && "pt-1")}>
                {children}
              </div>
            </ScrollArea>
          </DrawerContent>
        </Drawer>
      </MenuCtx.Provider>
    );
  }
  return (
    <MenuCtx.Provider value={{ mobile, close }}>
      <DropdownMenu
        open={open}
        modal={false}
        onOpenChange={(next, details) => {
          if (!next && keepsOpen(details)) return;
          onOpenChange(next, byKeyboard(details.event));
        }}
      >
        <DropdownMenuContent
          anchor={anchor}
          side="top"
          align="center"
          sideOffset={8}
          aria-label={label}
          finalFocus={false}
          {...{ [SELECTION_UI_ATTR]: "" }}
        >
          {children}
        </DropdownMenuContent>
      </DropdownMenu>
    </MenuCtx.Provider>
  );
}

/** The phone menu drawer's scroller, under the handle and Close: all of a
 * new selection's choices on 375×667, and a third of the screen for the words. */
const MENU_DRAWER_MAX_H = "max-h-[calc(66dvh-68px)]";

/** A bottom fade while a scroll area has more below (Base UI sets
 * data-overflow-y-end until it's scrolled to the end). */
const OVERFLOW_FADE =
  "after:pointer-events-none after:absolute after:inset-x-0 after:bottom-0 after:z-10 after:h-8 after:bg-linear-to-t after:from-float after:to-transparent after:opacity-0 after:transition-opacity data-overflow-y-end:after:opacity-100 motion-reduce:after:transition-none";

/** 44, not 48: the words stay in sight above the drawer. */
const mobileItem = "menu-row min-h-[44px] px-[12px] text-phone";

/** How long "Copied ✓" holds the menu open (panel C5). */
const CONFIRM_MS = 1500;

export function ActionMenuItem({
  onSelect,
  destructive = false,
  hint,
  icon,
  shortcut,
  confirm,
  children,
}: {
  /** With `confirm`: resolves true when it worked. */
  onSelect: () => void | Promise<boolean>;
  /** "Copied ✓" (#257 panel C5): shown in the item's place for a moment
   * once `onSelect` resolves true, then the menu closes. */
  confirm?: string;
  /** Its key on a focused verse or in this menu (#65), e.g. "n". Desktop only. */
  shortcut?: string;
  /** Destructive actions go last and read red (Remove). */
  destructive?: boolean;
  /** Tooltip with the longer explanation. */
  hint?: string;
  icon?: ReactNode;
  children: ReactNode;
}) {
  const { mobile, close } = useContext(MenuCtx);
  const key = useLiveShortcut()(shortcut);
  const [done, setDone] = useState(false);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  /** Runs it; with `confirm`, holds the menu open on "Copied ✓" first. */
  function run(keyboard: boolean) {
    const result = onSelect();
    if (!confirm || !(result instanceof Promise)) {
      if (mobile) close();
      return;
    }
    void result.then((ok) => {
      if (!ok) return close(keyboard);
      setDone(true);
      timer.current = window.setTimeout(() => close(keyboard), CONFIRM_MS);
    });
  }
  // Same width either way: the label swaps over a ghost of the longer one
  const label = confirm ? (
    <span className="inline-grid">
      <span className={cn("col-start-1 row-start-1", done && "invisible")}>{children}</span>
      <span aria-hidden className={cn("col-start-1 row-start-1", !done && "invisible")}>
        {confirm}
      </span>
    </span>
  ) : (
    children
  );
  if (mobile) {
    return (
      <button
        type="button"
        title={hint}
        onClick={(e) => run(e.detail === 0)}
        data-variant={destructive ? "destructive" : undefined}
        className={mobileItem}
      >
        {icon}
        {label}
      </button>
    );
  }
  return (
    <DropdownMenuItem
      variant={destructive ? "destructive" : "default"}
      title={hint}
      // Held open on "Copied ✓", then closed by the timer
      closeOnClick={!confirm}
      onClick={(e) => run(e.detail === 0)}
    >
      {icon}
      {label}
      {key && <DropdownMenuShortcut>{key}</DropdownMenuShortcut>}
    </DropdownMenuItem>
  );
}

/** Between groups: 8px of nothing; before a removal, and before what is used
 * less in a new selection's menu (`line`), a hairline. */
export function ActionMenuSeparator({ line = false }: { line?: boolean }) {
  return line ? <DropdownMenuSeparator /> : <div role="separator" className="h-[8px]" />;
}

/** Highlight colours as one row of swatches. `value` = the highlight's
 * current colour (checked); `preferred` = the account default (ringed). */
export function ActionMenuColors({
  value,
  preferred,
  onPick,
}: {
  value: HighlightColor | null;
  preferred: HighlightColor;
  onPick: (color: HighlightColor) => void;
}) {
  const { mobile, close } = useContext(MenuCtx);
  const { t } = useTranslation();
  const colorName = useColorName().name;
  const name = (c: HighlightColor) => t("menu.highlight", { color: colorName(c) });
  const swatch = (c: HighlightColor, big: boolean) => (
    <span
      aria-hidden
      className={cn(
        "flex items-center justify-center rounded-full",
        big ? "size-8" : "size-5",
        c === preferred ? "ring-2 ring-foreground/40" : "ring-1 ring-foreground/15",
      )}
      style={{ backgroundColor: HIGHLIGHT_SWATCH[c] }}
    >
      {c === value && <Check className={cn("text-black/70", big ? "size-4" : "size-3")} />}
    </span>
  );
  if (mobile) {
    return (
      <div role="group" aria-label={t("menu.colour")} className="flex justify-between gap-1 px-1 py-1">
        {HIGHLIGHT_COLORS.map((c) => (
          <button
            key={c}
            type="button"
            aria-label={name(c)}
            aria-pressed={c === value}
            onClick={() => {
              onPick(c);
              close();
            }}
            className={cn("flex size-11 items-center justify-center rounded-full", focusRing)}
          >
            {swatch(c, true)}
          </button>
        ))}
      </div>
    );
  }
  return (
    <MenuPrimitive.RadioGroup
      value={value}
      aria-label={t("menu.colour")}
      className="flex items-center justify-between px-[6px] py-0.5"
    >
      {HIGHLIGHT_COLORS.map((c) => (
        <MenuPrimitive.RadioItem
          key={c}
          value={c}
          label={name(c)}
          aria-label={name(c)}
          title={name(c)}
          closeOnClick
          onClick={() => onPick(c)}
          className="flex size-7 cursor-default items-center justify-center rounded-chip outline-none data-highlighted:bg-wash-press"
        >
          {swatch(c, false)}
        </MenuPrimitive.RadioItem>
      ))}
    </MenuPrimitive.RadioGroup>
  );
}

/** A small form tied to the same anchor (the annotation composer): a
 * popover on desktop, a drawer on the phone. Focus lands in `initialFocus`. */
export function AnchoredPanel({
  open,
  onOpenChange,
  anchor,
  mobile,
  label,
  initialFocus,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean, keyboard: boolean) => void;
  anchor: VirtualAnchor | null;
  mobile: boolean;
  label: string;
  initialFocus?: RefObject<HTMLElement | null>;
  children: ReactNode;
}) {
  if (mobile) {
    return (
      <Drawer
        open={open}
        modal={false}
        showSwipeHandle
        onOpenChange={(next, details) => {
          if (!next && keepsOpen(details)) return;
          onOpenChange(next, byKeyboard(details.event));
        }}
      >
        <DrawerContent {...{ [SELECTION_UI_ATTR]: "" }} initialFocus={initialFocus} finalFocus={false}>
          <DrawerTitle className="sr-only">{label}</DrawerTitle>
          <div className="flex min-h-0 flex-col gap-3 px-[20px] pt-2 pb-3">
            {children}
          </div>
        </DrawerContent>
      </Drawer>
    );
  }
  return (
    <Popover
      open={open}
      onOpenChange={(next, details) => onOpenChange(next, byKeyboard(details.event))}
    >
      <PopoverContent
        anchor={anchor}
        side="top"
        sideOffset={8}
        aria-label={label}
        initialFocus={initialFocus}
        finalFocus={false}
        {...{ [SELECTION_UI_ATTR]: "" }}
        className="w-80"
      >
        {children}
      </PopoverContent>
    </Popover>
  );
}

/** A pen mark's shape in miniature: the style's icon in menus. */
export function MarkIcon({ mark, className }: { mark: AnnotationMark; className?: string }) {
  // Faint "text" lines, the mark itself at full stroke (lucide's 24 grid)
  const lines = (x: number) => <path d={`M${x} 9h${17 - x}M${x} 12h${17 - x}M${x} 15h${13 - x}`} strokeOpacity=".5" />;
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={cn("size-4 shrink-0", className)}
    >
      {mark === "contour" && (
        <>
          {lines(7)}
          <rect x="3" y="5" width="18" height="14" rx="3" />
        </>
      )}
      {mark === "underline" && (
        <>
          <path d="M4 8h16M4 12h16" strokeOpacity=".5" />
          <path d="M3 17.5q3-2.5 6 0t6 0t6 0" />
        </>
      )}
      {mark === "circle" && (
        <>
          {lines(7)}
          <ellipse cx="12" cy="12" rx="10" ry="7.5" />
        </>
      )}
      {mark === "bracket" && (
        <>
          <path d="M10 9h10M10 12h10M10 15h7" strokeOpacity=".5" />
          <path d="M7 4H4v16h3" />
        </>
      )}
    </svg>
  );
}

/** The pen styles offered. A box (contour) is no longer one: a saved one
 * stands as a choice until another is picked. */
const MARKS: AnnotationMark[] = ["underline", "circle", "bracket"];

/** Pen styles: a mark without text. On a phone equal cells, the shape over its
 * word; on desktop list items. `value` = an existing mark's style (chosen). */
export function ActionMenuMarks({
  value,
  onPick,
}: {
  value: AnnotationMark | null;
  onPick: (mark: AnnotationMark) => void;
}) {
  const { mobile, close } = useContext(MenuCtx);
  const { t } = useTranslation();
  const styles = value === "contour" ? [...MARKS, value] : MARKS;
  if (mobile) {
    return (
      <div role="group" aria-label={t("marks.style")} className="mark-cells">
        {styles.map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={value ? m === value : undefined}
            onClick={() => {
              onPick(m);
              close();
            }}
            className={cn("menu-row", focusRing)}
          >
            <MarkIcon mark={m} className="size-5" />
            {t(`marks.${m}`)}
          </button>
        ))}
      </div>
    );
  }
  if (!value) {
    return styles.map((m) => (
      <ActionMenuItem key={m} icon={<MarkIcon mark={m} />} onSelect={() => onPick(m)}>
        {t(`marks.${m}`)}
      </ActionMenuItem>
    ));
  }
  return (
    <DropdownMenuRadioGroup value={value} aria-label={t("marks.style")}>
      {styles.map((m) => (
        <DropdownMenuRadioItem key={m} value={m} closeOnClick onClick={() => onPick(m)}>
          <MarkIcon mark={m} />
          {t(`marks.${m}`)}
        </DropdownMenuRadioItem>
      ))}
    </DropdownMenuRadioGroup>
  );
}
