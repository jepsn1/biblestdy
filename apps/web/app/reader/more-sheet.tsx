import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Ellipsis } from "lucide-react";
import { Button } from "~/components/ui/button";
import { Drawer, DrawerContent, DrawerTitle } from "~/components/lazy-drawer";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "~/components/ui/popover";
import { useIsMobile } from "~/hooks/use-mobile";
import { lazyModule, preloadWhenIdle, useLazyModule } from "~/lib/lazy-module";
import type { PwaInstall } from "~/hooks/use-pwa-install";
import { openSettings } from "./account-settings";
import { useHoldNav } from "./nav-hold";
import { PanelHeader, panelTitleClass } from "./panel-header";

/** What it holds: its own chunk, out of the reader's first paint. */
const rowsModule = lazyModule(() => import("./more-rows"));

/** The nav row's width (rem, so text size counts) below which Notes and
 * Settings move into More on wider screens too (#144). Keep in step with
 * the `@min-[36rem]/nav` classes here, in wide-nav and account-settings. */
export const MORE_BELOW_REM = 36;

/**
 * "More" (#62, #144): where the row has no room for every control, the
 * rarer ones move into one worded button — full words plus a line of
 * explanation, one extra tap — never icons alone (Freja, Birthe): once the nav
 * row is under 36rem (large text, a narrow window), as the last step of the
 * row's shed order (wide-nav). A sheet below 768, else a small panel under
 * the button; below 640 the tabs and This chapter stand in for it.
 * It holds Notes on this book, margin notes (scroll mode), All notes, install,
 * Share with a friend (#182) and Settings, under who is signed in (the account
 * circle leaves the row with Settings).
 */
export function MoreSheet({
  connectionsOpen,
  onToggleConnections,
  annotationBoxesOpen,
  onToggleAnnotationBoxes,
  marginToggle,
  pwa,
}: {
  connectionsOpen: boolean;
  onToggleConnections: () => void;
  annotationBoxesOpen: boolean;
  onToggleAnnotationBoxes: () => void;
  /** The margin notes row: the text scrolls (very large text). */
  marginToggle: boolean;
  pwa: PwaInstall;
}) {
  const { t } = useTranslation();
  const isMobile = useIsMobile();
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  // Settings row: open the settings only once this sheet has fully closed
  // (its focus return to More done), so the two surfaces never race for focus
  const settingsNext = useRef(false);
  const [leaving, setLeaving] = useState(false);
  useHoldNav(open || leaving);
  useEffect(() => preloadWhenIdle(rowsModule), []);
  const { value: ui } = useLazyModule(rowsModule, open);
  const rows = ui && (
    <ui.MoreRows
      connectionsOpen={connectionsOpen}
      annotationBoxesOpen={annotationBoxesOpen}
      onToggleAnnotationBoxes={onToggleAnnotationBoxes}
      marginToggle={marginToggle}
      pwa={pwa}
      onClose={() => setOpen(false)}
      onToggleConnections={onToggleConnections}
      onSettings={() => {
        settingsNext.current = true;
        setLeaving(true);
        setOpen(false);
      }}
    />
  );
  const afterClose = (isOpen: boolean) => {
    if (isOpen || !settingsNext.current) return;
    settingsNext.current = false;
    setLeaving(false);
    openSettings(triggerRef.current);
  };
  const triggerProps = {
    ref: triggerRef,
    variant: "ghost" as const,
    size: "compact" as const,
    // While the row is narrow (container query). Below 768 (#262 panel P3,
    // 5–1): ⋯ alone, a 44px round chip like Search
    className: "@min-[36rem]/nav:hidden nav-chip",
    "aria-haspopup": "dialog" as const,
    onPointerDown: rowsModule.preload,
  };
  const label = (
    <>
      <Ellipsis data-icon="inline-start" aria-hidden />
      <span>{t("nav.more")}</span>
    </>
  );

  if (!isMobile) {
    return (
      <Popover open={open && !!ui} onOpenChange={setOpen} onOpenChangeComplete={afterClose}>
        <PopoverTrigger render={<Button {...triggerProps} />}>{label}</PopoverTrigger>
        <PopoverContent align="end" collisionAvoidance={UNDER} className="w-[22rem] max-w-[calc(100vw-32px)] gap-0 bg-page p-0">
          <PopoverTitle className="sr-only">{t("nav.moreTitle")}</PopoverTitle>
          {rows}
        </PopoverContent>
      </Popover>
    );
  }
  return (
    <>
      <Button {...triggerProps} onClick={() => setOpen(true)}>
        {label}
      </Button>
      <Drawer open={open && !!ui} onOpenChange={setOpen} onOpenChangeComplete={afterClose} showSwipeHandle>
        <DrawerContent className="bg-page [--drawer-content-max-height:92dvh]">
          <PanelHeader className="pl-[20px]" onClose={() => setOpen(false)} closeLabel={t("nav.moreClose")}>
            <DrawerTitle className={panelTitleClass}>{t("nav.moreTitle")}</DrawerTitle>
          </PanelHeader>
          {rows}
        </DrawerContent>
      </Drawer>
    </>
  );
}

/** Under its button, however tall it grows: it scrolls instead. */
const UNDER = { side: "none" } as const;
