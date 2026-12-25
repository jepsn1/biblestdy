import type { Translation } from "@biblestdy/shared";
import { translationInfo } from "@biblestdy/shared";
import { Check } from "lucide-react";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { translationTitle, type Lang } from "./translation-chooser";

/** The chooser's rows, grouped by language (translation-chooser.tsx). */
export function TranslationList({
  groups,
  currentId,
  ui,
  onPick,
}: {
  groups: [string, Translation[]][];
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
      {groups.map(([lang, items]) => (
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
