import type { Translation } from "@biblestdy/shared";
import { translationInfo } from "@biblestdy/shared";
import { BookCopy, ChevronDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Hint } from "~/components/hint";
import { Button } from "~/components/ui/button";
import { Drawer, DrawerContent, DrawerTitle } from "~/components/lazy-drawer";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "~/components/ui/popover";
import { ScrollArea } from "~/components/ui/scroll-area";
import { useIsMobile } from "~/hooks/use-mobile";
import { lazyModule, preloadWhenIdle, useLazyModule } from "~/lib/lazy-module";
import { ignoreShortcut } from "~/lib/shortcuts";
import { useHoldNav } from "./nav-hold";
import { PanelHeader, panelTitleClass } from "./panel-header";
import { snapshotCompareTarget } from "./compare-target";
import { openCompare } from "./dialog-events";

/** Event name: anything (the command palette) can open the chooser. */
export const OPEN_TRANSLATIONS = "biblestdy:translations";

export type Lang = "en" | "da";

/** Its rows: their own chunk, out of the reader's first paint. */
const listModule = lazyModule(() => import("./translation-list"));

/** Title in the text's own language (no English gloss inside it). */
export function translationTitle(tr: Translation): string {
  return translationInfo(tr.abbreviation)?.name ?? tr.name;
}

/** Translations grouped by language, the UI's language first. */
export function groupTranslations(translations: Translation[], ui: Lang) {
  const groups = new Map<string, Translation[]>();
  for (const tr of translations) {
    const lang = tr.language.split("-")[0];
    groups.set(lang, [...(groups.get(lang) ?? []), tr]);
  }
  // Within a group: catalog rank (most-read first), unknown ones last
  const rank = (tr: Translation) => translationInfo(tr.abbreviation)?.rank ?? 99;
  for (const items of groups.values()) items.sort((a, b) => rank(a) - rank(b));
  return [...groups.entries()].sort(([a], [b]) => Number(b === ui) - Number(a === ui));
}

/**
 * Translation chooser (replaces the Select): a labelled panel, one row per
 * translation grouped by language, full names that wrap (never cut off), a
 * plain-language line + rights line from the static catalog. Popover on
 * desktop, bottom sheet on phones. `t` opens it; ↑/↓ move, Enter picks.
 * Switching lands on the same text in the new version (mapped across verse
 * numberings, #174); where it landed is read out (no toast, #257).
 */
export function TranslationChooser({
  translations,
  translationId,
  onSwitch,
}: {
  translations: Translation[];
  translationId: string;
  onSwitch: (id: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const ui: Lang = i18n.language.startsWith("da") ? "da" : "en";
  const isMobile = useIsMobile();
  const [open, setOpen] = useState(false);
  useHoldNav(open);
  const current = translations.find((x) => x.id === translationId) ?? translations[0];

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "t" && !e.shiftKey && !ignoreShortcut(e)) {
        e.preventDefault();
        snapshotCompareTarget(); // before focus leaves the text (#167)
        setOpen(true);
      }
    }
    const show = () => setOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener(OPEN_TRANSLATIONS, show);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(OPEN_TRANSLATIONS, show);
    };
  }, []);

  function pick(tr: Translation) {
    setOpen(false);
    if (tr.id === current.id) return;
    onSwitch(tr.id);
  }

  const label = `${t("nav.translation")}: ${current.abbreviation}, ${translationTitle(current)}`;
  const triggerRef = useRef<HTMLButtonElement>(null);
  const press = () => {
    listModule.preload();
    snapshotCompareTarget();
  };
  /** Compare translations (#167): selection → focused verse → first on page. */
  function compare() {
    setOpen(false);
    openCompare({ returnTo: triggerRef.current });
  }
  const { value: rows } = useLazyModule(listModule, open);
  useEffect(() => preloadWhenIdle(listModule), []);
  const shown = open && !!rows;
  const list = rows && (
    <>
      <rows.TranslationList groups={groupTranslations(translations, ui)} currentId={current.id} ui={ui} onPick={pick} />
      {translations.length > 1 && (
        <button
          type="button"
          data-translation-option
          onClick={compare}
          className="translation-row row-answers"
        >
          <BookCopy className="size-5 shrink-0 text-muted-foreground" aria-hidden />
          {t("translations.compare")}
        </button>
      )}
    </>
  );
  // The edition, quieter than the address it follows (persona panel
  // 2026-11-15): the abbreviation, borderless and muted; the full name is
  // its accessible name, its tooltip and its menu. A clear gap before it.
  const trigger = (
    <>
      <span>{current.abbreviation}</span>
      {/* The shed order's last step (#144): a very narrow row keeps the word */}
      <ChevronDown className="size-4 @max-[28rem]/nav:hidden" aria-hidden />
    </>
  );
  const triggerClass = "ml-1 gap-1 px-2 text-muted-foreground @max-[28rem]/nav:px-1.5";

  if (isMobile) {
    return (
      <>
        <Button ref={triggerRef} variant="ghost" size="compact" data-nav-translation="" className={triggerClass} aria-label={label} aria-haspopup="dialog" onPointerDown={press} onClick={() => setOpen(true)}>
          {trigger}
        </Button>
        <Drawer open={shown} onOpenChange={setOpen} showSwipeHandle>
          <DrawerContent className="[--drawer-content-max-height:92dvh]">
            <PanelHeader className="pl-[20px]" onClose={() => setOpen(false)} closeLabel={t("translations.close")}>
              <DrawerTitle className={panelTitleClass}>{t("translations.title")}</DrawerTitle>
            </PanelHeader>
            <ScrollArea className="min-h-0 flex-1">
              <div className="px-[8px] pb-[20px]">{list}</div>
            </ScrollArea>
          </DrawerContent>
        </Drawer>
      </>
    );
  }

  return (
    <Popover open={shown} onOpenChange={setOpen}>
      <Hint label={translationTitle(current)} shortcut="T">
        <PopoverTrigger render={<Button ref={triggerRef} variant="ghost" size="compact" className={triggerClass} aria-label={label} onPointerDown={press} />}>{trigger}</PopoverTrigger>
      </Hint>
      <PopoverContent align="start" className="w-[26rem] max-w-[calc(100vw-2rem)] gap-0 p-0">
        <PanelHeader className="pl-[20px]" onClose={() => setOpen(false)} closeLabel={t("translations.close")}>
          <PopoverTitle className={panelTitleClass}>{t("translations.title")}</PopoverTitle>
        </PanelHeader>
        <ScrollArea viewportClassName="max-h-[70dvh]">
          <div className="p-[8px] pt-0">{list}</div>
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );
}
