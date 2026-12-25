import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { UserRound } from "lucide-react";
import { useNavigate } from "react-router";
import { Hint } from "~/components/hint";
import { Drawer, DrawerContent, DrawerTitle } from "~/components/lazy-drawer";
import { Popover, PopoverClose, PopoverContent, PopoverTitle, PopoverTrigger } from "~/components/ui/popover";
import { ScrollArea } from "~/components/ui/scroll-area";
import { useIsMobile } from "~/hooks/use-mobile";
import { authClient } from "~/lib/auth-client";
import { lazyModule, useLazyModule, whenIdle } from "~/lib/lazy-module";
import { cn } from "~/lib/utils";
import { OPEN_SHORTCUTS, openColorNames } from "./dialog-events";
import { PanelHeader, panelTitleClass } from "./panel-header";
import { useTabPhone } from "../tabs/bar-state";

/** The rows + confirms (settings-panel.tsx): their own chunk, fetched once
 * the reader is idle, or when the chip is pointed at, focused or opened. */
const panel = lazyModule(() => import("./settings-panel"));

/** Event name: the More panel opens the settings where the row has no room
 * for the chip; `detail` = the element focus goes back to when they close.
 * Below 640 they are a page of their own (routes/settings.tsx). */
export const OPEN_SETTINGS = "biblestdy:settings";
export function openSettings(returnTo?: HTMLElement | null) {
  window.dispatchEvent(new CustomEvent(OPEN_SETTINGS, { detail: returnTo ?? null }));
}

const chipClass =
  "flex size-7 shrink-0 select-none items-center justify-center rounded-full bg-wash-press text-meta font-semibold";

const KEEP_PLACE = { side: "none", align: "none", fallbackAxisSide: "none" } as const;

/** Account chip at the end of the reader nav (issue #17): opens the settings
 * surface. Popover on desktop, content-sized bottom drawer from 640 to 768; both
 * share the PanelHeader (#62). Delete account is an AlertDialog owned here,
 * outside the popover/drawer, so closing those never unmounts it. */
export function AccountChip() {
  const { t } = useTranslation();
  const isMobile = useIsMobile();
  const phone = useTabPhone();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [signOutOpen, setSignOutOpen] = useState(false);
  const chipRef = useRef<HTMLButtonElement>(null);
  // Where focus lands when the settings (or a dialog they open) close: the
  // chip, or the More trigger when opened from the More sheet
  const returnTo = useRef<HTMLElement | null>(null);
  // (More is only CSS-hidden from sm: after a rotate/resize across it, the
  // chip is the visible way back)
  const backTo = () => {
    const el = returnTo.current;
    return el?.isConnected && el.checkVisibility?.() !== false ? el : chipRef.current;
  };
  /** Where the desktop panel hangs from: the reader header's lower edge, 16
   * in from the right (and clear of a notch). */
  const underHeader = () => {
    const nav = chipRef.current?.closest("nav");
    if (!nav) return chipRef.current;
    return {
      contextElement: nav,
      getBoundingClientRect: () => {
        const { right, bottom } = nav.getBoundingClientRect();
        // Some width: beside a mere point Base UI makes room for an arrow
        return new DOMRect(right - 116 - parseFloat(getComputedStyle(nav).paddingRight), bottom, 100, 0);
      },
    };
  };
  const { data: session } = authClient.useSession();
  const email = session?.user.email ?? "";
  const initial = email ? email[0].toUpperCase() : <UserRound className="size-4" />;

  // One Esc closes the settings (popover or drawer), even on the ×: that
  // button's focus tooltip would otherwise take (and stop) the first press.
  // Window capture runs before any popup's own Esc handling. A popup open in
  // the settings (Share with a friend) closes first, on its own
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !(e.target instanceof Element && e.target.closest("[data-share-choices]"))) setOpen(false);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open]);

  useEffect(() => {
    function show(e: Event) {
      if (phone) return void navigate("/settings");
      returnTo.current = (e as CustomEvent<HTMLElement | null>).detail;
      setOpen(true);
    }
    window.addEventListener(OPEN_SETTINGS, show);
    return () => window.removeEventListener(OPEN_SETTINGS, show);
  }, [phone, navigate]);

  /** Opened from the chip itself: focus comes back to it. */
  function openFromChip(next: boolean) {
    if (next) returnTo.current = null;
    setOpen(next);
  }

  /** A dialog a row asks for opens once the settings have closed and given the
   * focus back: at once, they took it again from the open dialog. */
  const next = useRef<(() => void) | null>(null);
  const closeThen = (then: () => void) => () => {
    next.current = then;
    setOpen(false);
  };
  const afterClose = (isOpen: boolean) => {
    const go = next.current;
    next.current = null;
    if (!isOpen) go?.();
  };

  // Idle, or the chip reached for: the panel arrives before it opens
  const [wanted, setWanted] = useState(false);
  useEffect(() => whenIdle(() => setWanted(true)), []);
  const { value: ui, error, retry } = useLazyModule(panel, wanted || open);
  const want = () => setWanted(true);

  const content = ui ? (
    <ui.SettingsContent
      email={email}
      // Confirmed first: to sign in again takes a new e-mail code
      onSignOut={closeThen(() => setSignOutOpen(true))}
      onDelete={closeThen(() => setDeleteOpen(true))}
      onColorNames={closeThen(() => openColorNames(backTo()))}
      onShortcuts={isMobile ? undefined : closeThen(() => window.dispatchEvent(new Event(OPEN_SHORTCUTS)))}
      onReplayTour={() => setOpen(false)}
    />
  ) : (
    // Not here yet (a cold open): a quiet line, or a way to try again
    <p role="status" className="py-6 text-phone text-muted-foreground">
      {error ? (
        <button type="button" className="underline underline-offset-2" onClick={retry}>
          {t("common.loadFailed")} {t("notice.retry")}
        </button>
      ) : (
        t("settings.loading")
      )}
    </p>
  );

  return (
    <>
      {isMobile ? (
        <>
          {/* Below sm (or a row under 36rem) the chip leaves the nav; More's
              Settings row opens this same drawer. Worded here too (#144:
              no lone initial between sm and md) */}
          <button
            ref={chipRef}
            type="button"
            aria-label={t("settings.open")}
            className="hidden shrink-0 items-center gap-2 rounded-full pr-2.5 font-medium answers hover:bg-wash active:bg-wash-press aria-expanded:bg-wash-current sm:@min-[36rem]/nav:flex"
            onPointerEnter={want}
            onFocus={want}
            onClick={() => openFromChip(true)}
          >
            <span className={chipClass}>{initial}</span>
            <span className="text-control">{t("settings.short")}</span>
          </button>
          <Drawer open={open} onOpenChange={setOpen} onOpenChangeComplete={afterClose} showSwipeHandle>
            {/* Content-sized (#62): grows with the rows, capped at 92dvh */}
            <DrawerContent className="bg-page [--drawer-content-max-height:92dvh]" finalFocus={backTo}>
              <PanelHeader className="pl-[20px]" onClose={() => setOpen(false)} closeLabel={t("settings.close")}>
                <DrawerTitle className={panelTitleClass}>{t("settings.title")}</DrawerTitle>
              </PanelHeader>
              <ScrollArea className="min-h-0 flex-1">
                <div className="sheet-end px-[20px] pt-2">{content}</div>
              </ScrollArea>
            </DrawerContent>
          </Drawer>
        </>
      ) : (
        // A settings surface, not a menu: Tab stays inside until it closes
        // (Esc, the close button, or a press outside) — then focus is back
        // on the chip
        <Popover open={open} onOpenChange={openFromChip} onOpenChangeComplete={afterClose} modal="trap-focus">
          <Hint label={t("settings.open")}>
            <PopoverTrigger
              render={
                <button
                  ref={chipRef}
                  type="button"
                  aria-label={t("settings.open")}
                  onPointerEnter={want}
                  onFocus={want}
                  className={cn(
                    // hidden below sm here too: the first render (isMobile
                    // not known yet) mustn't show, or measure, the chip
                    // …and under a 36rem row, where More holds Settings (#144)
                    "hidden shrink-0 items-center gap-2 rounded-full pr-2.5 font-medium answers hover:bg-wash active:bg-wash-press aria-expanded:bg-wash-current sm:@min-[36rem]/nav:flex",
                  )}
                />
              }
            >
              <span className={chipClass}>{initial}</span>
              {/* The word next to the chip, at every size (Birthe, persona
                  panel 2026-11-15: no lone icons) */}
              <span className="text-control">
                {t("settings.short")}
              </span>
            </PopoverTrigger>
          </Hint>
          <PopoverContent
            align="end"
            // A small page of its own: always under the header, 16 from the
            // screen's right edge, never flipped over the header or beside
            // the chip
            anchor={underHeader}
            sideOffset={8}
            collisionAvoidance={KEEP_PLACE}
            finalFocus={backTo}
            // A short screen (a phone on its side) scrolls the rows, clear
            // of the home indicator (#251: collision padding)
            className="max-h-[calc(var(--available-height)-11px)] w-[26rem] max-w-[calc(100vw-32px)] gap-0 bg-page p-0"
          >
            {/* The × is the popover's Close part: Base UI traps focus only with one */}
            <PanelHeader
              className="pt-[18px] pr-[12px] pl-[20px]"
              onClose={() => setOpen(false)}
              closeLabel={t("settings.close")}
              closeAs={(button) => <PopoverClose render={button} />}
            >
              <PopoverTitle className={panelTitleClass}>{t("settings.title")}</PopoverTitle>
            </PanelHeader>
            <ScrollArea className="flex min-h-0 flex-1 flex-col" viewportClassName="max-h-[calc(var(--available-height)-41px-2rem)]">
              <div className="px-[20px] pt-2 pb-[20px]">{content}</div>
            </ScrollArea>
          </PopoverContent>
        </Popover>
      )}
      {/* Opened from the panel's rows: loaded by then */}
      {ui && (
        <>
          <ui.DeleteAccountDialog open={deleteOpen} onOpenChange={setDeleteOpen} returnFocus={backTo} />
          <ui.SignOutDialog open={signOutOpen} onOpenChange={setSignOutOpen} returnFocus={backTo} />
        </>
      )}
    </>
  );
}
