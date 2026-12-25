import type { Translation } from "@biblestdy/shared";
import { translationInfo } from "@biblestdy/shared";
import { BookCopy, Check, ChevronDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Hint } from "~/components/hint";
import { Button } from "~/components/ui/button";
import { Drawer, DrawerContent, DrawerTitle } from "~/components/lazy-drawer";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "~/components/ui/popover";
import { ScrollArea } from "~/components/ui/scroll-area";
import { useIsMobile } from "~/hooks/use-mobile";
import { ignoreShortcut } from "~/lib/shortcuts";
import { PanelHeader, panelTitleClass } from "./panel-header";
import { snapshotCompareTarget } from "./compare-target";
import { openCompare } from "./dialog-events";

/** Event name: anything (the command palette) can open the chooser. */
export const OPEN_TRANSLATIONS = "biblestdy:translations";

type Lang = "en" | "da";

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
  /** Compare translations (#167): selection → focused verse → first on page. */
  function compare() {
    setOpen(false);
    openCompare({ returnTo: triggerRef.current });
  }
  const list = (
    <>
      <TranslationList translations={translations} currentId={current.id} ui={ui} onPick={pick} />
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
      <span className="font-mono text-control font-medium tracking-[0.02em]">{current.abbreviation}</span>
      {/* The shed order's last step (#144): a very narrow row keeps the word */}
      <ChevronDown className="size-4 @max-[28rem]/nav:hidden" aria-hidden />
    </>
  );
  const triggerClass = "ml-1 gap-1 px-2 text-muted-foreground @max-[28rem]/nav:px-1.5";

  if (isMobile) {
    return (
      <>
        <Button ref={triggerRef} variant="ghost" size="sm" className={triggerClass} aria-label={label} aria-haspopup="dialog" onPointerDown={snapshotCompareTarget} onClick={() => setOpen(true)}>
          {trigger}
        </Button>
        <Drawer open={open} onOpenChange={setOpen} showSwipeHandle>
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
    <Popover open={open} onOpenChange={setOpen}>
      <Hint label={translationTitle(current)} shortcut="T">
        <PopoverTrigger render={<Button ref={triggerRef} variant="ghost" size="sm" className={triggerClass} aria-label={label} onPointerDown={snapshotCompareTarget} />}>{trigger}</PopoverTrigger>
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

function TranslationList({
  translations,
  currentId,
  ui,
  onPick,
}: {
  translations: Translation[];
  currentId: string;
  ui: Lang;
  onPick: (tr: Translation) => void;
}) {
  const { t, i18n } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);
  const languageName = (code: string) => {
    try {
      return new Intl.DisplayNames([i18n.language], { type: "language" }).of(code) ?? code;
    } catch {
      return code;
    }
  };

  // Focus starts on the current translation; ↑/↓ (and Home/End) move between rows
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const rows = () => [...el.querySelectorAll<HTMLButtonElement>("[data-translation-option]")];
    requestAnimationFrame(() => rows().find((r) => r.getAttribute("aria-current") === "true")?.focus());
    function onKey(e: KeyboardEvent) {
      const all = rows();
      const i = all.indexOf(document.activeElement as HTMLButtonElement);
      let to: number | undefined = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: all.length - 1 }[e.key];
      // Typeahead: a letter jumps to the next translation whose abbreviation starts with it
      if (to === undefined && /^\p{L}$/u.test(e.key) && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const key = e.key.toUpperCase();
        const order = [...all.slice(i + 1), ...all.slice(0, i + 1)];
        const hit = order.find((r) => r.dataset.abbr?.startsWith(key));
        if (hit) to = all.indexOf(hit);
      }
      if (to === undefined) return;
      e.preventDefault();
      all[Math.max(0, Math.min(all.length - 1, to))]?.focus();
    }
    el.addEventListener("keydown", onKey);
    return () => el.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div ref={ref} className="mb-[16px] flex flex-col gap-[24px]">
      {groupTranslations(translations, ui).map(([lang, items]) => (
        <section key={lang} aria-label={languageName(lang)}>
          <h3 className="label px-[12px] pb-[4px] first-letter:uppercase">{languageName(lang)}</h3>
          <ul className="flex flex-col gap-[2px]">
            {items.map((tr) => {
              const info = translationInfo(tr.abbreviation);
              const selected = tr.id === currentId;
              const meta = [tr.abbreviation, info?.description[ui]].filter(Boolean).join(" · ");
              return (
                <li key={tr.id}>
                  <button
                    type="button"
                    data-translation-option
                    data-abbr={tr.abbreviation.toUpperCase()}
                    aria-current={selected ? "true" : undefined}
                    onClick={() => onPick(tr)}
                    className="translation-row row-answers"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block font-serif text-phone font-medium">
                        {translationTitle(tr)}
                      </span>
                      <span data-detail="">{meta}</span>
                      {info && <span data-detail="" className="text-meta">{info.rights[ui]}</span>}
                    </span>
                    {selected && (
                      <>
                        <span className="sr-only">{t("translations.selected")}</span>
                        <Check className="size-5 shrink-0" aria-hidden />
                      </>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
