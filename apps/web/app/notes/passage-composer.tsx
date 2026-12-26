import type { Reference } from "@biblestdy/shared";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigationType } from "react-router";
import { modKey } from "~/components/hint";
import { Button } from "~/components/ui/button";
import { bookLocale, useBookName } from "~/lib/book-name";
import { boxText, dropBox, keepBox, leaveBox } from "~/lib/box-drafts";
import { useLazyModule } from "~/lib/lazy-module";
import { referenceLabel } from "~/lib/reference-label";
import { cn } from "~/lib/utils";
import "../locales/notes-home";
import { chapterQuery, retryWhenLimited } from "../reader/chapter-cache";
import { useMarginText } from "../reader/margin-panel";
import { MARGIN_MAX, marginSheet } from "../reader/margin-sheet-loader";
import { useReadingTranslationId } from "./add-reference";
import { useNoteList } from "./list-context";
import { anchorForReference } from "./note-list";

/** Handed on by the search field: the keyboard is up already. */
export const FROM_FIELD = { fromField: true };

/**
 * The writing box on the passage page. On verses it saves a margin note on the
 * whole of them, in the reading translation; on a chapter a note that starts
 * with the chapter's reference. The button is always there. What is in the box
 * is on the device while it is written (lib/box-drafts), and saved when the
 * reader leaves for another page.
 */
export function PassageComposer({ page, place, fresh }: { /** Its address. */ page: string; place: Reference; /** Nothing is written here yet. */ fresh: boolean }) {
  const { t, i18n } = useTranslation();
  const nameOf = useBookName();
  const { margins } = useNoteList();
  const hint = useId();
  const verses = place.verse !== undefined;
  const label = referenceLabel(place, nameOf, bookLocale(i18n.language));
  const draft = useMarginText(boxText(page), verses ? MARGIN_MAX : Infinity);
  const words = draft.text.trim();
  const written = draft.text + draft.cut;
  useEffect(() => keepBox({ page, label, text: written, margin: verses }), [page, label, written, verses]);
  const [busy, setBusy] = useState(false);
  const sheet = useLazyModule(marginSheet, verses && !!words).value;

  const readingId = useReadingTranslationId();
  const at = { book: place.book, chapter: place.chapter ?? 1 };
  const { data: text, refetch } = useQuery({ ...chapterQuery(readingId ?? "", at), ...retryWhenLimited, enabled: verses && !!readingId });

  // Come from the search field with nothing here: go on writing. The focus goes
  // straight from field to field, or iOS takes the keyboard down
  const field = useRef<HTMLTextAreaElement>(null);
  const come = (useLocation().state as Partial<typeof FROM_FIELD> | null)?.fromField;
  const arrived = useNavigationType();
  const goOn = useRef(!!come && arrived === "PUSH" && fresh);
  useLayoutEffect(() => {
    if (goOn.current) field.current?.focus({ preventScroll: true });
    goOn.current = false;
  }, []);

  /** False: it couldn't. */
  async function store(words: string, left = false): Promise<boolean> {
    if (!verses) return margins.addNote(at, label, words, left);
    const chapter = text ?? (await refetch()).data;
    const anchor = chapter && anchorForReference(place, chapter);
    if (!anchor || typeof anchor === "string") return false;
    margins.add(anchor, words, chapter);
    return true;
  }
  async function save() {
    if (!words || busy) return;
    setBusy(true);
    const stored = await store(words);
    setBusy(false);
    if (stored) {
      // Also when the page was left meanwhile
      dropBox(page, written);
      draft.begin("");
    } else {
      margins.failed();
      field.current?.focus({ preventScroll: true });
    }
  }
  const storeLeft = async (words: string, written: string): Promise<void> => {
    if (!(await leaveBox(page, written, () => store(words, true)))) margins.failed(() => storeLeft(words, written));
  };

  const left = useRef<(() => void) | null>(null);
  useEffect(() => {
    left.current = words && !busy ? () => void storeLeft(words, written) : null;
  });
  useEffect(() => () => left.current?.(), []);

  // The keyboard comes up over it: the button stays in sight too
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    let frame = 0;
    const show = () => {
      cancelAnimationFrame(frame);
      // Once the page is fitted over the keyboard (lib/keyboard-fit)
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => {
          const list = box.current?.closest("[data-slot=scroll-area-viewport]");
          if (!list || !box.current?.contains(document.activeElement)) return;
          const mine = box.current.getBoundingClientRect();
          const seen = list.getBoundingClientRect();
          list.scrollTop += Math.max(0, Math.min(mine.bottom + 8 - seen.bottom, mine.top - seen.top));
        });
      });
    };
    vv.addEventListener("resize", show);
    return () => {
      cancelAnimationFrame(frame);
      vv.removeEventListener("resize", show);
    };
  }, []);

  if (verses && text && typeof anchorForReference(place, text) === "string") return null;
  return (
    <div
      ref={box}
      data-passage-box=""
      className="flex max-w-[40rem] flex-col gap-1 rounded-card bg-raised p-[8px] shadow-rest answers focus-within:ring-2 focus-within:ring-ring forced-colors:border"
    >
      <textarea
        ref={field}
        value={draft.text}
        onChange={(e) => draft.write(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void save();
        }}
        rows={2}
        placeholder={t(verses ? "notesHome.boxVerse" : "notesHome.boxChapter", { chapter: label })}
        aria-label={t(verses ? "notesHome.boxVerseLabel" : "notesHome.boxChapter", { ref: label, chapter: label })}
        aria-describedby={hint}
        className={cn(
          "field-sizing-content max-h-[min(12rem,30dvh)] min-h-[3.5em] w-full resize-none bg-transparent px-[12px] pt-[8px] font-serif text-reading outline-none placeholder:text-muted-foreground",
          verses && "italic text-(--note-ink-text) placeholder:not-italic",
        )}
      />
      {sheet && (
        <div className="px-[10px]">
          <sheet.MarginLimit
            text={draft.text}
            rest={draft.cut}
            onAsNote={(all) => {
              const anchor = text && anchorForReference(place, text);
              if (!anchor || typeof anchor === "string") return;
              void margins.asNote(anchor, all).then((to) => {
                if (!to) return;
                left.current = null;
                dropBox(page);
                draft.begin("");
                margins.go(to);
              });
            }}
          />
        </div>
      )}
      <div className="flex items-center justify-end gap-3">
        <span id={hint} className={cn("text-meta text-muted-foreground pointer-coarse:hidden", !words && "sr-only")}>
          {t("menu.saveHint", { mod: modKey() })}
        </span>
        <Button variant={words ? "paper" : "soft"} size="touch" disabled={!words || busy} onClick={() => void save()}>
          {t(verses ? "notesHome.saveMargin" : "notesHome.saveNote")}
        </Button>
      </div>
    </div>
  );
}
