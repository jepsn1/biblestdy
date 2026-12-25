import { BOOKS, type NoteAbout } from "@biblestdy/shared";
import { numberingOf, schemeChapterCount } from "@biblestdy/shared/versification";
import { ChevronRight, Search } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "~/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "~/components/ui/dialog";
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from "~/components/ui/drawer";
import { Input } from "~/components/ui/input";
import { ScrollArea } from "~/components/ui/scroll-area";
import { bookLocale, useBookName } from "~/lib/book-name";
import { cn, focusRing } from "~/lib/utils";
import { useTranslations } from "../reader/localizer";
import { canonGroups, filterPlaces } from "../reader/place-filter";
import "../locales/note-editor";
import "../locales/notes-home";
import { chosenIn } from "./about-chosen";
import { chapterHeading } from "./about-label";
import { useReadingTranslationId } from "./add-reference";

export type AboutPickerProps = {
  open: boolean;
  mobile: boolean;
  about: NoteAbout | null;
  /** The chapter open beside the note, offered first. */
  place: { book: string; chapter: number } | null;
  /** The first book the note links: where the picker starts without a better
   * place. */
  linked: string | null;
  /** The choice (null = no particular book), or undefined when closed
   * without one. */
  onClose: (about?: NoteAbout | null) => void;
};

/**
 * Chooses what a note is about: a whole book, one of its chapters, or
 * nothing. Starts at the book that is most likely meant, with every other one
 * a tap away. Chapters are the reading translation's own (Danish Malachi has
 * three).
 */
export function AboutPicker({ open, mobile, onClose, ...rest }: AboutPickerProps) {
  const { t } = useTranslation();
  const popup = useRef<HTMLDivElement>(null);
  const body = <Choices {...rest} mobile={mobile} onPick={onClose} />;
  const title = t("noteEditor.aboutTitle");
  const help = t("noteEditor.aboutHelp");
  return mobile ? (
    <Drawer open={open} onOpenChange={(o) => !o && onClose()} showSwipeHandle>
      <DrawerContent ref={popup} initialFocus={popup} className="[--drawer-content-max-height:min(92dvh,calc(100dvh-var(--safe-top)-1rem))]">
        <DrawerHeader className="pt-[12px] pb-4">
          <DrawerTitle>{title}</DrawerTitle>
          <DrawerDescription>{help}</DrawerDescription>
        </DrawerHeader>
        {body}
      </DrawerContent>
    </Drawer>
  ) : (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent variant="frame" className="max-h-[min(44rem,calc(100dvh-32px))] gap-4 pt-[24px] **:data-[slot=dialog-title]:pr-[40px] sm:max-w-xl">
        <DialogHeader className="shrink-0 px-[24px]">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{help}</DialogDescription>
        </DialogHeader>
        {body}
      </DialogContent>
    </Dialog>
  );
}

const CHOSEN = "border-ring bg-accent font-semibold text-accent-foreground";

function Choices({
  about,
  place,
  linked,
  mobile,
  onPick,
}: Pick<AboutPickerProps, "about" | "place" | "linked" | "mobile"> & { onPick: (about: NoteAbout | null) => void }) {
  const { t } = useTranslation();
  const nameOf = useBookName();
  const [book, setBook] = useState(() => about?.book ?? place?.book ?? linked);
  const top = useRef<HTMLDivElement>(null);
  // A new step starts at its top, and focus with it
  const [moved, setMoved] = useState(0);
  const go = (to: string | null) => {
    setBook(to);
    setMoved((n) => n + 1);
  };
  useEffect(() => {
    // Phones: on the list, not in the filter (it would raise the keyboard)
    if (moved) top.current?.querySelector<HTMLElement>(mobile ? "button" : "input, button")?.focus();
  }, [moved, mobile]);

  return (
    <>
      <ScrollArea key={book ?? ""} className="min-h-0 flex-1" viewportClassName="max-h-[min(30rem,55dvh)]">
        <div ref={top} className="px-[20px] pb-5 md:px-[24px]">
          {book ? <OneBook book={book} about={about} place={place} onPick={onPick} /> : <Books onBook={go} />}
        </div>
      </ScrollArea>
      <div className="flex shrink-0 flex-wrap gap-2 px-[20px] pt-2 pb-[20px] md:px-[24px]">
        {book && (
          <Button variant="soft" size="touch" onClick={() => go(null)}>
            {t("notesHome.anotherBook")}
          </Button>
        )}
        <Button variant="ghost" size="touch" aria-pressed={about === null} onClick={() => onPick(null)}>
          {t("notesHome.noParticularBook")}
        </Button>
        <span className="sr-only" role="status">
          {moved && book ? nameOf(book) : ""}
        </span>
      </div>
    </>
  );
}

function OneBook({
  book,
  about,
  place,
  onPick,
}: Pick<AboutPickerProps, "about" | "place"> & { book: string; onPick: (about: NoteAbout) => void }) {
  const { t } = useTranslation();
  const nameOf = useBookName();
  const headId = useId();
  const readingId = useReadingTranslationId();
  const { data: translations } = useTranslations();
  const abbr = translations?.find((tr) => tr.id === readingId)?.abbreviation ?? "";
  const { scheme } = numberingOf(abbr);
  const chosen = chosenIn(about, book, abbr);
  const count = schemeChapterCount(book, scheme);
  const here = place?.book === book && count > 1 ? place.chapter : null;
  const choice = (to: NoteAbout, label: string) => {
    const on = chosen === (to.chapter ?? "whole");
    return (
      <Button variant="outline" size="xl" aria-pressed={on} onClick={() => onPick(to)} className={cn("justify-start text-left", on && CHOSEN)}>
        {label}
      </Button>
    );
  };
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col items-stretch gap-2">
        {here && choice({ book, chapter: here, scheme }, `${nameOf(book)}, ${chapterHeading(t, book, here).toLocaleLowerCase()}`)}
        {choice({ book }, t("notesHome.wholeOf", { book: nameOf(book) }))}
      </div>
      {count > 1 && (
        <section aria-labelledby={headId}>
          <h3 id={headId} className="pb-2 text-control text-muted-foreground">
            {t(book === "PSA" ? "noteEditor.psalms" : "noteEditor.chapters")}
          </h3>
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(max(48px,3rem),1fr))] gap-1.5">
            {Array.from({ length: count }, (_, i) => {
              const to: NoteAbout = { book, chapter: i + 1, scheme };
              const on = chosen === i + 1;
              return (
                <li key={i}>
                  <button
                    type="button"
                    aria-label={chapterHeading(t, book, i + 1)}
                    aria-pressed={on}
                    onClick={() => onPick(to)}
                    className={cn(
                      "flex min-h-[48px] w-full items-center justify-center rounded-md border border-border text-phone tabular-nums hover:bg-accent",
                      on && CHOSEN,
                      focusRing,
                    )}
                  >
                    {i + 1}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}

function Books({ onBook }: { onBook: (id: string) => void }) {
  const { t, i18n } = useTranslation();
  const locale = bookLocale(i18n.language);
  const nameOf = useBookName();
  const ids = useId();
  const [query, setQuery] = useState("");
  const found = useMemo(() => filterPlaces(query, locale), [query, locale]);
  const groups = canonGroups(query.trim() ? found.books : BOOKS.map((b) => b.id));
  return (
    <div className="flex flex-col gap-4">
      <div className="relative">
        <Search aria-hidden className="pointer-events-none absolute top-1/2 left-[14px] size-5 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter" || e.nativeEvent.isComposing || !found.best) return;
            e.preventDefault();
            onBook(found.best);
          }}
          aria-label={t("noteEditor.filter")}
          placeholder={t("noteEditor.filter")}
          autoComplete="off"
          className="pl-[calc(1.25rem+24px)]"
        />
      </div>
      {groups.length === 0 && (
        <p role="status" className="text-phone text-muted-foreground">
          {t("noteEditor.noBooks", { q: query.trim() })}
        </p>
      )}
      {groups.map((testament) => (
        <section key={testament.testament} aria-labelledby={`${ids}-${testament.testament}`}>
          <h3 id={`${ids}-${testament.testament}`} className="pb-1 text-control text-muted-foreground">
            {t(testament.testament === "old" ? "notesHome.oldTestament" : "notesHome.newTestament")}
          </h3>
          <ul className="grid sm:grid-cols-2 sm:gap-x-4">
            {testament.groups.flatMap((g) => g.ids).map((id) => (
              <li key={id}>
                <button
                  type="button"
                  onClick={() => onBook(id)}
                  className={cn("flex min-h-[48px] w-full items-center justify-between gap-2 rounded-md px-2 text-left font-serif text-reading hover:bg-accent", focusRing)}
                >
                  <span className="min-w-0 hyphens-auto">{nameOf(id)}</span>
                  <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
