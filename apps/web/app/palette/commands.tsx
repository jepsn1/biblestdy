import type { Translation } from "@biblestdy/shared";
import { TEXT_SIZES, translationInfo } from "@biblestdy/shared";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router";
import { modKey } from "~/components/hint";
import { useIsMobile } from "~/hooks/use-mobile";
import { announce } from "~/lib/announce";
import { useBookName } from "~/lib/book-name";
import i18n, { setUiLanguage } from "~/lib/i18n";
import { saveReaderStyle, useReaderStyle } from "~/lib/reader-style";
import { referenceLabel } from "~/lib/reference-label";
import { saveTextSize, useTextSize } from "~/lib/text-size";
import { setThemePref, THEME_PREFS, useThemePref } from "~/lib/theme";
// Its Compare rows' words (shared with the Compare chunk, #167)
import "../locales/compare";
// "New note", "From paper" (shared with the Notes page and the notes panel)
import "../locales/notes-home";
import { NewNoteChoice } from "../notes/new-note-choice";
import { showToursAgain } from "../notes/tour-replay";
import { useStartPaper } from "../notes/use-start-paper";
import { usePaperOffered } from "../paper/open-paper";
import { INSERT_VERSE, openCompare, OPEN_SHORTCUTS, useNoteEditorOpen, type CompareAnchor } from "../reader/dialog-events";
import { aboutChapter } from "../reader/note-marks";
import { openPlace } from "../reader/place-chooser";
import { OPEN_TRANSLATIONS, translationTitle } from "../reader/translation-chooser";
import { useNoteActions } from "../reader/use-notes";
import { paletteOpener } from "./open-palette";
import type { PaletteAction } from "./palette-results";

/**
 * The commands of the search (the dialog's and the Search page's): what each is
 * called, what finds it, what it does.
 */

/** What the reader lets the search do (state lives in the read route). On the
 * Search page each of these opens Read first (placed-reader.ts). */
export type ReaderActions = {
  book: string;
  chapter: number;
  translations: Translation[];
  translationId: string;
  switchTranslation: (id: string) => void;
  toggleConnections: () => void;
  connectionsOpen: boolean;
  toggleMarginNotes: () => void;
  marginNotesOpen: boolean;
  prevHref: string | null;
  nextHref: string | null;
  /** Compare translations acts on this (selection → focused verse → first
   * on the page, #167); null = not offered. */
  compareAt: CompareAnchor | null;
};

/** Both UI languages' wording of a key: Danish words find English labels too. */
export const both = (key: string, opts?: Record<string, unknown>) => [
  i18n.t(key, { ...opts, lng: "en" }),
  i18n.t(key, { ...opts, lng: "da" }),
];

/** "New note" and "From paper", about the chapter being read. `show`: opens the
 * new note (default: beside the text of the page it is on). */
export function useNewNote(r: ReaderActions, show?: (id: string) => void) {
  const navigate = useNavigate();
  const { state } = useLocation();
  const { create } = useNoteActions();
  const startPaper = useStartPaper();
  const offered = usePaperOffered() === true;
  const [choosing, setChoosing] = useState(false);
  const creating = useRef(false);
  const about = aboutChapter(r.book, r.chapter, r.translations.find((tr) => tr.id === r.translationId)?.abbreviation);

  /** A blank note, opened beside the text (`?note`), the page kept. */
  async function write() {
    setChoosing(false);
    if (creating.current) return;
    creating.current = true;
    const created = await create({ about });
    creating.current = false;
    if (!created) return;
    if (show) return show(created.id);
    const params = new URLSearchParams(window.location.search);
    params.set("note", created.id);
    navigate({ search: `?${params}` }, { replace: true, state });
  }
  return {
    offered,
    start: () => (offered ? setChoosing(true) : void write()),
    paper: () => startPaper(about),
    choice: <NewNoteChoice open={choosing} onOpenChange={setChoosing} about={about} onWrite={() => void write()} />,
  };
}

export type Command = PaletteAction & {
  run: () => void;
  keepOpen?: boolean;
  opensDialog?: boolean;
  /** What it opens stands over the text: Read must be on screen. */
  inRead?: true;
};

/** `replayTour`: the Search page's own, which goes to where the tour starts. */
export function useCommands(r: ReaderActions, newNote: Pick<ReturnType<typeof useNewNote>, "offered" | "start" | "paper">, replayTour?: () => void) {
  const { t } = useTranslation();
  const theme = useThemePref();
  const style = useReaderStyle();
  const size = useTextSize();
  const navigate = useNavigate();
  const lang = i18n.language.startsWith("da") ? "da" : "en";
  const sizeIdx = TEXT_SIZES.indexOf(size);

  const isMobile = useIsMobile();
  const noteOpen = useNoteEditorOpen();
  const nameOf = useBookName();
  const at = r.compareAt;
  const actions: Command[] = [
    {
      id: "translations",
      label: t("palette.chooseTranslation"),
      keywords: [...both("palette.chooseTranslation"), ...both("nav.translation")],
      shortcut: "T",
      common: true,
      opensDialog: true,
      inRead: true,
      run: () => window.dispatchEvent(new Event(OPEN_TRANSLATIONS)),
    },
    ...(at
      ? [
          {
            id: "compare",
            label: t("palette.compareAction", {
              ref: referenceLabel(
                { book: at.book, chapter: at.chapter, verse: at.startVerse, ...(at.endVerse > at.startVerse ? { endVerse: at.endVerse } : {}) },
                nameOf,
                lang,
              ),
            }),
            keywords: [...both("menu.compare"), ...both("menu.compareHint"), ...both("nav.translation")],
            opensDialog: true,
            inRead: true as const,
            run: () => openCompare({ anchor: at, returnTo: paletteOpener() }),
          },
        ]
      : []),
    ...r.translations.map((tr) => ({
      id: `read-${tr.abbreviation}`,
      label: t("palette.readIn", { abbr: tr.abbreviation, name: translationTitle(tr) }),
      keywords: [tr.abbreviation, translationTitle(tr), translationInfo(tr.abbreviation)?.shortName ?? "", ...both("nav.translation")],
      checked: tr.id === r.translationId,
      run: () => r.switchTranslation(tr.id),
    })),
    {
      id: "connections",
      label: t(r.connectionsOpen ? "palette.closeConnections" : "palette.openConnections"),
      keywords: [...both("nav.connectionsToggle"), ...both("palette.notesWord")],
      shortcut: `${modKey()}.`,
      common: true,
      run: r.toggleConnections,
    },
    {
      id: "all-notes",
      label: t("palette.allNotes"),
      keywords: [...both("palette.allNotes"), ...both("palette.notesWord")],
      common: true,
      opensDialog: true, // leaves the reader: focus goes with the page
      run: () => navigate("/notes"),
    },
    {
      id: "new-note",
      label: t("notesHome.newNote"),
      keywords: [...both("notesHome.newNote"), ...both("palette.notesWord"), "write skriv"],
      opensDialog: true,
      run: newNote.start,
    },
    ...(newNote.offered
      ? [
          {
            id: "paper",
            label: t("notesHome.fromPaper"),
            keywords: [...both("notesHome.fromPaper"), ...both("notesHome.newNote"), "photo camera foto billede kamera scan"],
            common: true,
            opensDialog: true,
            run: newNote.paper,
          },
        ]
      : []),
    {
      id: "place",
      label: t("place.choose"),
      keywords: [...both("place.choose"), ...both("place.books")],
      shortcut: `${modKey()}B`,
      opensDialog: true,
      inRead: true,
      run: () => openPlace(),
    },
    {
      id: "margin",
      label: t(r.marginNotesOpen ? "palette.hideMargin" : "palette.showMargin"),
      keywords: [...both("palette.showMargin"), ...both("palette.hideMargin")],
      run: r.toggleMarginNotes,
    },
    ...(r.prevHref ? [{ id: "prev", label: t("reader.prevChapter"), keywords: both("reader.prevChapter"), shortcut: "[", run: () => {} }] : []),
    ...(r.nextHref ? [{ id: "next", label: t("reader.nextChapter"), keywords: both("reader.nextChapter"), shortcut: "]", run: () => {} }] : []),
    ...THEME_PREFS.map((p) => ({
      id: `theme-${p}`,
      label: theme === p ? t("palette.theme", { value: t(`theme.${p}`) }) : t("palette.switchTheme", { value: t(`theme.${p}`).toLowerCase() }),
      keywords: [...both("settings.theme"), ...both(`theme.${p}`)],
      checked: theme === p,
      common: p !== theme && p !== "system",
      // The page changing is the feedback (no toast, #257); read out too
      run: () => {
        setThemePref(p);
        announce(t("palette.themeChanged", { value: t(`theme.${p}`) }));
      },
    })),
    ...(["paper", "clean"] as const).map((s) => ({
      id: `style-${s}`,
      label: t("palette.style", { value: t(`readerStyle.${s}`) }),
      keywords: [...both("settings.style"), ...both(`readerStyle.${s}`)],
      checked: style === s,
      run: () => {
        void saveReaderStyle(s);
        announce(t("palette.styleChanged", { value: t(`readerStyle.${s}`) }));
      },
    })),
    {
      id: "size-up",
      label: t("palette.larger", { size: `${size}%` }),
      keywords: [...both("settings.textSize"), ...both("palette.larger", { size: "" })],
      keepOpen: true,
      run: () => sizeIdx < TEXT_SIZES.length - 1 && void saveTextSize(TEXT_SIZES[sizeIdx + 1]),
    },
    {
      id: "size-down",
      label: t("palette.smaller", { size: `${size}%` }),
      keywords: [...both("settings.textSize"), ...both("palette.smaller", { size: "" })],
      keepOpen: true,
      run: () => sizeIdx > 0 && void saveTextSize(TEXT_SIZES[sizeIdx - 1]),
    },
    ...(["en", "da"] as const).map((l) => ({
      id: `lang-${l}`,
      label: l === "en" ? "Language: English" : "Sprog: Dansk",
      keywords: [...both("settings.language"), l === "en" ? "English engelsk" : "Dansk Danish"],
      checked: lang === l,
      run: () => setUiLanguage(l),
    })),
    ...(isMobile ? [] : [{
      id: "shortcuts",
      label: t("nav.shortcuts"),
      keywords: [...both("nav.shortcuts"), "keyboard tastatur"],
      shortcut: "?",
      common: true,
      opensDialog: true,
      run: () => window.dispatchEvent(new Event(OPEN_SHORTCUTS)),
    }]),
    // While a note is open (#160): its "+ Verse" picker, the caret kept
    ...(noteOpen ? [{
      id: "insert-verse",
      label: t("palette.insertVerse"),
      keywords: [...both("palette.insertVerse"), ...both("note.verseButton"), "skriftsted reference passage"],
      shortcut: `${modKey()}Shift+E`,
      common: true,
      opensDialog: true,
      run: () => window.dispatchEvent(new Event(INSERT_VERSE)),
    }] : []),
    // The notes tours again (#162) — in an open note it starts at once
    {
      id: "replay-tour",
      label: t("tour.replay"),
      keywords: [...both("tour.replay"), ...both("tour.replayKeywords")],
      opensDialog: !!replayTour,
      run: replayTour ?? showToursAgain,
    },
  ];
  return actions;
}
