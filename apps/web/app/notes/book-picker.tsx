import { BOOKS } from "@biblestdy/shared";
import { Check } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { SearchField } from "~/components/search-field";
import { Button } from "~/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "~/components/ui/dialog";
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from "~/components/ui/drawer";
import { ScrollArea } from "~/components/ui/scroll-area";
import { bookLocale, useBookName } from "~/lib/book-name";
import { canonGroups, filterPlaces } from "../reader/place-filter";
import "../locales/note-editor";
import "../locales/notes-home";

export type BookPickerProps = {
  open: boolean;
  mobile: boolean;
  /** Large text in a low window: only the title stands still. */
  tight: boolean;
  /** The book the note was put under; null = none. */
  book: string | null;
  /** The choice (null = "No book"), or undefined when closed without one. */
  onClose: (book?: string | null) => void;
};

/** Puts a note under a book, besides those it cites. Books only: a chapter is
 * never asked for. */
export function BookPicker({ open, mobile, tight, book, onClose }: BookPickerProps) {
  const { t } = useTranslation();
  const popup = useRef<HTMLDivElement>(null);
  const title = t("noteEditor.putUnderTitle");
  const help = t("noteEditor.putUnderHelp");
  const none = (
    <Button variant="soft" size="touch" aria-pressed={book === null} className="aria-pressed:bg-wash-current" onClick={() => onClose(null)}>
      {t("notesHome.noBook")}
      {book === null && <Check aria-hidden />}
    </Button>
  );
  const Help = mobile ? DrawerDescription : DialogDescription;
  const body = (
    <>
      <ScrollArea className="min-h-0 flex-1" viewportClassName={tight ? undefined : "max-h-[min(30rem,55dvh)]"}>
        <div className="flex flex-col gap-4 px-[20px] pt-1 pb-5 md:px-[24px]">
          {tight && <Help>{help}</Help>}
          {tight && <div className="flex">{none}</div>}
          <Books current={book} onBook={onClose} />
        </div>
      </ScrollArea>
      {!tight && <div className="edge-below flex shrink-0 px-[20px] pt-[12px] pb-[20px] md:px-[24px] md:pb-[24px]">{none}</div>}
    </>
  );
  return mobile ? (
    <Drawer open={open} onOpenChange={(o) => !o && onClose()} showSwipeHandle>
      <DrawerContent showCloseButton ref={popup} initialFocus={popup} className="[--drawer-content-max-height:min(92dvh,calc(100dvh-var(--safe-top)-1rem))]">
        <DrawerHeader className="edge-above pt-[12px] pb-3">
          <DrawerTitle className="pr-[40px]">{title}</DrawerTitle>
          {!tight && <Help>{help}</Help>}
        </DrawerHeader>
        {body}
      </DrawerContent>
    </Drawer>
  ) : (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        ref={popup}
        variant="frame"
        // On the book it stands under, else the search field
        initialFocus={() => popup.current?.querySelector<HTMLElement>("li [aria-pressed=true]") ?? true}
        className="max-h-[min(44rem,calc(100dvh-32px))] gap-0 pt-[24px] **:data-[slot=dialog-title]:pr-[40px] sm:max-w-xl"
      >
        <DialogHeader className="shrink-0 edge-above px-[24px] pb-3">
          <DialogTitle>{title}</DialogTitle>
          {!tight && <Help>{help}</Help>}
        </DialogHeader>
        {body}
      </DialogContent>
    </Dialog>
  );
}

function Books({ current, onBook }: { current: string | null; onBook: (id: string) => void }) {
  const { t, i18n } = useTranslation();
  const locale = bookLocale(i18n.language);
  const nameOf = useBookName();
  const ids = useId();
  const [query, setQuery] = useState("");
  const found = useMemo(() => filterPlaces(query, locale), [query, locale]);
  const groups = canonGroups(query.trim() ? found.books : BOOKS.map((b) => b.id));
  // The one it stands under now is in sight
  const chosen = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    // Braces: newer browsers return a promise here, not a cleanup
    chosen.current?.scrollIntoView({ block: "center" });
  }, []);
  return (
    <div className="flex flex-col gap-6">
      {/* Enter takes the best match */}
      <SearchField
        value={query}
        onChange={setQuery}
        onKeyDown={(e) => {
          if (e.key !== "Enter" || !(e.target instanceof HTMLInputElement) || e.nativeEvent.isComposing || !found.best) return;
          e.preventDefault();
          onBook(found.best);
        }}
        label={t("noteEditor.filter")}
        clearLabel={t("notesHome.clearSearch")}
        className="**:[input]:focus-visible:bg-transparent"
      />
      {groups.length === 0 && (
        <p role="status" className="font-serif text-reading text-muted-foreground">
          {t("noteEditor.noBooks", { q: query.trim() })}
        </p>
      )}
      {groups.map((testament) => (
        <section key={testament.testament} aria-labelledby={`${ids}-${testament.testament}`}>
          <h3 id={`${ids}-${testament.testament}`} className="label pb-1.5">
            {t(testament.testament === "old" ? "notesHome.oldTestament" : "notesHome.newTestament")}
          </h3>
          <ul className="-mx-[12px] grid gap-y-0.5 sm:grid-cols-2">
            {testament.groups.flatMap((g) => g.ids).map((id) => (
              <li key={id}>
                <button
                  type="button"
                  ref={id === current ? chosen : undefined}
                  aria-pressed={id === current}
                  onClick={() => onBook(id)}
                  className="pick-answers flex min-h-[48px] w-full items-center justify-between gap-2 px-[12px] text-left font-serif text-reading font-medium"
                >
                  <span className="min-w-0 hyphens-auto">{nameOf(id)}</span>
                  {id === current && <Check aria-hidden className="size-5 shrink-0" />}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
