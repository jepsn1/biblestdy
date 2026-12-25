import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ChevronRight, Ellipsis, Layers, MonitorDown, NotebookTabs, NotebookText, Settings, Share, SquarePlus } from "lucide-react";
import { Link } from "react-router";
import { Card } from "~/components/card";
import { modKey } from "~/components/hint";
import { Button } from "~/components/ui/button";
import { Drawer, DrawerContent, DrawerTitle } from "~/components/lazy-drawer";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "~/components/ui/popover";
import { ScrollArea } from "~/components/ui/scroll-area";
import { useIsMobile } from "~/hooks/use-mobile";
import { authClient } from "~/lib/auth-client";
import type { PwaInstall } from "~/hooks/use-pwa-install";
import { openSettings } from "./account-settings";
import { PanelHeader, panelTitleClass } from "./panel-header";
import { ShareRows } from "./share-menu";

/** The nav row's width (rem, so text size counts) below which Notes and
 * Settings move into More on wider screens too (#144). Keep in step with
 * the `@min-[36rem]/nav` classes here, in reader-nav and account-settings. */
export const MORE_BELOW_REM = 36;

/**
 * "More" (#62, #144): where the row has no room for every control, the
 * rarer ones move into one worded button — full words plus a line of
 * explanation, one extra tap — never icons alone (Freja, Birthe). Phones
 * always (a sheet); wider screens once the nav row is under 36rem (large
 * text, a narrow window: a small panel under the button), as the last step
 * of the row's shed order (reader-nav). It holds Notes on this book,
 * margin notes (scroll mode), All notes, install, Share with a friend (#182)
 * and Settings, under who is signed in (the account circle leaves the row
 * with Settings).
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
  /** The margin notes row: the text scrolls (phones, very large text). */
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
  const { data: session } = authClient.useSession();
  const email = session?.user.email;

  const rows = (
    <ScrollArea className="min-h-0 flex-1 rounded-[inherit]" viewportClassName="md:max-h-(--available-height)">
    <div className="flex flex-col sheet-end gap-[20px] px-[20px] pt-2 md:p-[12px]">
      {email && (
        <p className="-mb-[10px] px-[20px] text-control wrap-anywhere text-muted-foreground md:pt-2">
          {t("settings.signedInAs")} <span className="text-foreground">{email}</span>
        </p>
      )}
      <Card className="gap-0.5">
      <SheetRow
        icon={<NotebookText />}
        label={t("nav.connectionsToggle")}
        hint={t("nav.connectionsHint")}
        pressed={connectionsOpen}
        toggle
        shortcut={isMobile ? undefined : "mod+."}
        onClick={() => {
          setOpen(false);
          onToggleConnections();
        }}
      />
      {marginToggle && (
        <SheetRow
          icon={<Layers />}
          label={t("nav.annotationsToggle")}
          hint={t("nav.annotationsHint")}
          pressed={annotationBoxesOpen}
          toggle
          onClick={onToggleAnnotationBoxes}
        />
      )}
      <SheetRow
        icon={<NotebookTabs />}
        label={t("nav.allNotes")}
        hint={t("nav.allNotesHint")}
        to="/notes"
        onClick={() => setOpen(false)}
      />
      </Card>
      <Card className="gap-0.5">
      {isMobile && pwa.kind === "prompt" && (
        <SheetRow
          icon={<MonitorDown />}
          label={t("nav.install")}
          hint={t("nav.installIosWhy")}
          onClick={() => {
            setOpen(false);
            void pwa.install();
          }}
        />
      )}
      {isMobile && pwa.kind === "ios-instructions" && (
        <div className="flex flex-col gap-2 px-[12px] py-[12px]">
          <p className="flex items-center gap-[12px] text-phone">
            <MonitorDown className="size-5 shrink-0 text-muted-foreground" />
            {t("nav.installIosTitle")}
          </p>
          <ol className="flex flex-col gap-2 pl-[calc(1.25rem+12px)] text-control text-muted-foreground">
            <li className="flex items-center gap-2">
              <Share className="size-4 shrink-0" />
              {t("nav.installIosStep1")}
            </li>
            <li className="flex items-center gap-2">
              <SquarePlus className="size-4 shrink-0" />
              {t("nav.installIosStep2")}
            </li>
          </ol>
        </div>
      )}
      {/* A row the reader chooses: the share sheet, or the choices under it */}
      <ShareRows rowClassName="panel-row row-answers" onShared={() => setOpen(false)} />
      {/* The settings take over; closing them lands on More */}
      <SheetRow
        icon={<Settings />}
        label={t("settings.title")}
        hint={t("nav.settingsHint")}
        opensDialog
        onClick={() => {
          settingsNext.current = true;
          setOpen(false);
        }}
      />
      </Card>
    </div>
    </ScrollArea>
  );
  const afterClose = (isOpen: boolean) => {
    if (isOpen || !settingsNext.current) return;
    settingsNext.current = false;
    openSettings(triggerRef.current);
  };
  const triggerProps = {
    ref: triggerRef,
    variant: "ghost" as const,
    size: "compact" as const,
    // Phones always; wider screens while the row is narrow (container query)
    // Phones (#262 panel P3, 5–1): ⋯ alone, a 44px round chip like Search
    className: "sm:@min-[36rem]/nav:hidden nav-chip",
    "aria-haspopup": "dialog" as const,
  };
  const label = (
    <>
      <Ellipsis data-icon="inline-start" aria-hidden />
      <span>{t("nav.more")}</span>
    </>
  );

  if (!isMobile) {
    return (
      <Popover open={open} onOpenChange={setOpen} onOpenChangeComplete={afterClose}>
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
      <Drawer open={open} onOpenChange={setOpen} onOpenChangeComplete={afterClose} showSwipeHandle>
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

function SheetRow({
  icon,
  label,
  hint,
  pressed,
  toggle,
  shortcut,
  opensDialog,
  to,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  hint: string;
  pressed?: boolean;
  /** An on/off row (`pressed`, a toggle button): drawn as a switch. */
  toggle?: boolean;
  /** Its key, shown with the state ("mod+."; keyboards only). */
  shortcut?: string;
  /** The row opens another panel (aria-haspopup). */
  opensDialog?: boolean;
  /** A link row (a page). */
  to?: string;
  onClick: () => void;
}) {
  const className = "panel-row row-answers";
  const body = (
    <>
      {icon}
      <span className="flex min-w-0 flex-1 flex-col">
        <span>{label}</span>
        <span>{hint}</span>
      </span>
      {(toggle || shortcut) && (
        <span className="flex shrink-0 flex-col items-end gap-1 text-control text-muted-foreground">
          {/* On/off as a switch, like Single-key shortcuts in Settings (#262
              panel C6: a grey "Hidden" read as a warning, not a setting) */}
          {toggle && <span aria-hidden className="switch-look" data-checked={pressed ? "" : undefined} />}
          {shortcut && <Kbd keys={shortcut} />}
        </span>
      )}
      {(to || opensDialog) && <ChevronRight aria-hidden />}
    </>
  );
  if (to) {
    return (
      <Link to={to} onClick={onClick} className={className}>
        {body}
      </Link>
    );
  }
  return (
    <button type="button" aria-pressed={pressed} aria-haspopup={opensDialog ? "dialog" : undefined} onClick={onClick} className={className}>
      {body}
    </button>
  );
}

/** "Ctrl+." / "⌘." as the tooltips write it. */
function Kbd({ keys }: { keys: string }) {
  const [mod, setMod] = useState("Ctrl+");
  useEffect(() => setMod(modKey()), []);
  return <kbd className="font-sans pointer-coarse:hidden">{keys.replace("mod+", mod)}</kbd>;
}
