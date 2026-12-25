import type { Translation } from "@biblestdy/shared";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { lazyModule, useLazyModule } from "~/lib/lazy-module";
import { opensPalette } from "~/lib/shortcuts";
import { useTabPhone } from "../tabs/bar-state";
import { ChapterMenu } from "./chapter-menu";
import { PhoneTop } from "./phone-top";
import { openPalette } from "../palette/open-palette";
import { schemeOf } from "./chapter-nav";
import { useNavHeld } from "./nav-hold";
import { PlaceChooser } from "./place-chooser";
import { TranslationChooser } from "./translation-chooser";

export type NavProps = {
  book: string;
  chapter: number;
  translations: Translation[];
  translationId: string;
  onSwitchTranslation: (id: string) => void;
  connectionsOpen: boolean;
  onToggleConnections: () => void;
  annotationBoxesOpen: boolean;
  onToggleAnnotationBoxes: () => void;
  /** The sheet's chapter strip shows (desktop, paged): the address opens on the books. */
  chapterInStrip?: boolean;
  /** The spread runs on to this chapter (#146). */
  chapterTo?: number | null;
  /** The text scrolls (phones, very large text): More offers margin notes. */
  scrollMode?: boolean;
};

/** The bar is its own chunk: a phone never fetches it. Wider screens wait for
 * it with the chapter (routes/read.tsx). */
const wideNav = lazyModule(() => import("./wide-nav"));
export function loadWideNav(): Promise<unknown> {
  return window.matchMedia("(width < 640px)").matches ? Promise.resolve() : wideNav.load();
}

/** The reader's controls over the text: a bar, or on a phone (below 640, where
 * the tabs hold the rest) a floating row. */
export function ReaderNav(props: NavProps) {
  const narrow = useTabPhone();
  const held = useNavHeld();
  const [phone, setPhone] = useState(narrow);
  if (phone !== narrow && !held) setPhone(narrow);
  const { value: wide } = useLazyModule(wideNav, !phone);
  if (phone) return <PhoneNav {...props} />;
  return wide ? <wide.WideNav {...props} /> : null;
}

/** Where you are, the translation, and "…" for this chapter. */
function PhoneNav({ book, chapter, translations, translationId, onSwitchTranslation, onToggleConnections, annotationBoxesOpen, onToggleAnnotationBoxes }: NavProps) {
  const { t } = useTranslation();
  const scheme = schemeOf(translations.find((tr) => tr.id === translationId)?.abbreviation);
  // A keyboard's search keys: they lead to the Search page (lazy-palette)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!opensPalette(e)) return;
      e.preventDefault();
      openPalette();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return (
    <PhoneTop label={t("nav.label")}>
      <PlaceChooser book={book} chapter={chapter} scheme={scheme} />
      {translations.length > 1 && <TranslationChooser translations={translations} translationId={translationId} onSwitch={onSwitchTranslation} />}
      <ChapterMenu
        book={book}
        chapter={chapter}
        scheme={scheme}
        canCompare={translations.length > 1}
        onOpenNotes={onToggleConnections}
        marginNotes={annotationBoxesOpen}
        onToggleMarginNotes={onToggleAnnotationBoxes}
      />
    </PhoneTop>
  );
}
