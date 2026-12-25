import { chapterCount, type Scheme } from "@biblestdy/shared";
import { ChevronLeft, CornerDownLeft, Search } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router";
import { Chip } from "~/components/chip";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { ScrollArea } from "~/components/ui/scroll-area";
import { bookLocale, useBookName } from "~/lib/book-name";
import { placesToOffer, readRecent, START_PLACES } from "~/lib/recent-passages";
import { referenceLabel } from "~/lib/reference-label";
import { cn } from "~/lib/utils";
import { chapterHref } from "./chapter-nav";
import { canonGroups, filterPlaces, placeLabel } from "./place-filter";

/**
 * The address chooser's panel (place-chooser.tsx): the filter, the books and
 * a book's chapters. Its own chunk (#277: bundle budget) — only an open
 * chooser renders it, and the chooser fetches it when the page is idle.
 */

export type Step = "books" | "chapters";

/** Filter + books, then a book's chapters — one panel, two steps. */
export function PlacePanel({
  book,
  chapter,
  scheme,
  offerOnChapters,
  startStep,
  focusFilter,
  onDone,
}: {
  book: string;
  chapter: number;
  scheme: Scheme;
  /** Phones open on the chapters: Recent sits above them too (#142). */
  offerOnChapters: boolean;
  startStep: Step;
  focusFilter: boolean;
  onDone: () => void;
}) {
  const { t, i18n } = useTranslation();
  const locale = bookLocale(i18n.language);
  const nameOf = useBookName();
  const navigate = useNavigate();
  const ids = useId();
  const [query, setQuery] = useState("");
  const [step, setStep] = useState<Step>(startStep);
  const [stepBook, setStepBook] = useState(book || "GEN");
  const filter = useMemo(() => filterPlaces(query, locale), [query, locale]);
  // The option Enter picks (combobox active descendant)
  const [active, setActive] = useState<string | null>(null);
  const activeId = active && filter.books.includes(active) ? active : (filter.best ?? (query ? null : book || null));
  const inputRef = useRef<HTMLInputElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const grid = useRef<HTMLUListElement>(null);

  // First focus: the filter (desktop, Ctrl+B) or this chapter (phones)
  useEffect(() => {
    requestAnimationFrame(() => {
      if (focusFilter) inputRef.current?.focus();
      else if (startStep === "chapters") focusChapter();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on open
  }, []);

  // The active book stays in view (manual: scrollIntoView could move the locked body)
  useEffect(() => {
    if (step !== "books" || !activeId) return;
    const vp = viewport.current?.querySelector<HTMLElement>("[data-slot=scroll-area-viewport]");
    const el = vp?.querySelector<HTMLElement>(`[data-book="${activeId}"]`);
    if (!vp || !el) return;
    const top = el.getBoundingClientRect().top - vp.getBoundingClientRect().top;
    if (top < 0 || top + el.offsetHeight > vp.clientHeight) vp.scrollTop += top - vp.clientHeight / 3;
  }, [activeId, step]);

  function focusChapter() {
    requestAnimationFrame(() => {
      const links = grid.current?.querySelectorAll<HTMLElement>("a");
      const here = grid.current?.querySelector<HTMLElement>("[aria-current=page]");
      (here ?? links?.[0])?.focus();
    });
  }

  function pickBook(id: string) {
    if (chapterCount(id, scheme) <= 1) {
      onDone();
      void navigate(`/read/${id}/1`);
      return;
    }
    setStepBook(id);
    setActive(id);
    setStep("chapters");
    focusChapter();
  }

  function backToBooks() {
    setStep("books");
    setActive(stepBook);
    // Desktop: back in the filter. Phones: on the list (the filter would
    // raise the keyboard over it)
    setTimeout(() =>
      (focusFilter ? inputRef.current : viewport.current?.querySelector<HTMLElement>("[role=listbox]"))?.focus(),
    );
  }

  // Esc on the chapters goes back to the books first; a second Esc closes
  function onPanelKey(e: React.KeyboardEvent) {
    if (e.key !== "Escape" || step !== "chapters") return;
    e.preventDefault();
    e.stopPropagation();
    backToBooks();
  }

  function onInputKey(e: React.KeyboardEvent<HTMLInputElement>) {
    const list = filter.books;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (step !== "books" || list.length === 0) return;
      e.preventDefault();
      const at = activeId ? list.indexOf(activeId) : -1;
      const to = e.key === "ArrowDown" ? Math.min(list.length - 1, at + 1) : Math.max(0, at - 1);
      setActive(list[to]);
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (filter.passage && (!active || active === filter.passage.book)) {
        onDone();
        void navigate(filter.passage.href);
      } else if (activeId) pickBook(activeId);
    }
  }

  // Arrow keys move through the chapter grid by its visual rows (one tab stop)
  function onGridKey(e: React.KeyboardEvent) {
    const links = [...(grid.current?.querySelectorAll<HTMLElement>("a") ?? [])];
    const at = links.indexOf(document.activeElement as HTMLElement);
    if (at < 0) return;
    const cols = Math.max(1, links.filter((l) => l.offsetTop === links[0].offsetTop).length);
    const to = { ArrowLeft: at - 1, ArrowRight: at + 1, ArrowUp: at - cols, ArrowDown: at + cols, Home: 0, End: links.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    links[Math.max(0, Math.min(links.length - 1, to))]?.focus();
  }

  /** One book: a combobox option (the filter keeps focus, aria-activedescendant
   * points here): keys live on the input, so no tab stop or key handler. */
  const option = (id: string) => {
    const current = id === book;
    return (
      // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/interactive-supports-focus
      <div
        key={id}
        id={`${ids}-${id}`}
        role="option"
        data-book={id}
        aria-selected={id === activeId}
        onClick={() => pickBook(id)}
        onPointerMove={() => id !== activeId && setActive(id)}
        // Typing, the tint is what Enter opens; else it is where you are, and
        // a fainter one what the arrows or the pointer are on
        className={cn(
          "place-row cursor-pointer rounded-chip font-serif text-phone break-words answers active:bg-wash-press",
          (query ? id === activeId : current) ? "bg-wash-current" : id === active && "bg-wash",
          current && "font-medium",
        )}
      >
        {nameOf(id)}
        {current && <span className="sr-only"> ({t("place.current")})</span>}
      </div>
    );
  };

  const hint = filter.passage
    ? placeLabel(filter.passage, locale)
    : step === "books" && activeId && query
      ? nameOf(activeId)
      : null;
  const count = chapterCount(stepBook, scheme) || 1;

  return (
    <div role="presentation" data-place-step={step} onKeyDown={onPanelKey} className="flex min-h-0 flex-1 flex-col">
      {/* The filter; a hairline once the list has gone under it */}
      <div className="shrink-0 border-b border-transparent px-[12px] pt-[12px] pb-[12px] has-[+div>[data-overflow-y-start]]:border-hair max-md:px-[20px] max-md:pt-[4px]">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-[14px] size-5 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            ref={inputRef}
            data-place-filter=""
            type="text"
            role="combobox"
            aria-label={t("place.filter")}
            aria-expanded={step === "books"}
            aria-controls={`${ids}-books`}
            aria-autocomplete="list"
            aria-activedescendant={step === "books" && activeId ? `${ids}-${activeId}` : undefined}
            aria-describedby={hint ? `${ids}-hint` : undefined}
            placeholder={t("place.placeholder")}
            autoComplete="off"
            spellCheck={false}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(null);
              if (step !== "books") setStep("books");
            }}
            onKeyDown={onInputKey}
            className="pr-[10px] pl-[calc(1.25rem+24px)]"
          />
        </div>
        {hint && (
          <p id={`${ids}-hint`} className="flex items-center gap-[8px] pt-[8px] pl-[14px] text-control text-muted-foreground">
            <CornerDownLeft className="mx-0.5 size-4 shrink-0" aria-hidden />
            {t("place.enterOpens", { place: hint })}
          </p>
        )}
      </div>

      <div ref={viewport} className="flex min-h-0 flex-1 flex-col">
        <ScrollArea className="min-h-0 flex-1" viewportClassName="max-h-[min(80dvh,52rem)] max-sm:max-h-[60dvh]">
          {step === "books" ? (
            <>
            {!query && <PlacesOffer book={book} chapter={chapter} onDone={onDone} />}
            <div id={`${ids}-books`} role="listbox" tabIndex={-1} aria-label={t("place.books")} className="flex flex-col gap-[24px] px-[8px] pt-[4px] pb-[20px] outline-none">
              {filter.books.length === 0 && (
                <p role="presentation" className="px-[12px] font-serif text-reading text-muted-foreground">
                  {t("place.noMatch", { q: query.trim() })}
                </p>
              )}
              {canonGroups(filter.books).map(({ testament, groups }) => {
                const tid = `${ids}-${testament}`;
                return (
                  <div key={testament} role="presentation">
                    <div id={tid} className="px-[12px] font-serif text-reading font-medium text-muted-foreground">
                      {t(testament === "old" ? "place.oldTestament" : "place.newTestament")}
                    </div>
                    {/* Columns read downwards like a contents page, and ↑/↓
                        follow them. The canon's groups (#143) flow in them,
                        each under its label. Labels and books are one height,
                        so the lines stand level across the columns; a one-book
                        group (Acts, Revelation) is its own label: just the
                        gap */}
                    <div className={cn("place-columns", query && "columns-1")}>
                      {groups.map(({ key, ids: books }) => {
                        const gid = `${ids}-g-${key}`;
                        return (
                          <div key={key} role="group" aria-labelledby={`${tid} ${gid}`} data-single={books.length === 1 || undefined}>
                            <div id={gid} className={books.length === 1 ? "sr-only" : "place-row label"}>
                              {t(`place.groups.${key}`)}
                            </div>
                            {books.map(option)}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
            </>
          ) : (
            <>
            {offerOnChapters && <PlacesOffer book={book} chapter={chapter} onDone={onDone} />}
            <nav aria-label={t("reader.stripLabel", { book: nameOf(stepBook) })} className="px-[12px] pb-[20px] max-md:px-[20px]">
              {/* The grid's arrow keys (the links stay plain links in a list) */}
              <div role="presentation" onKeyDown={onGridKey}>
              <div className="mb-[4px] flex flex-wrap items-center gap-x-[8px]">
                <Button variant="ghost" size="touch" className="-ml-[8px] gap-1 pr-[12px] pl-0 text-muted-foreground" onClick={backToBooks}>
                  <ChevronLeft aria-hidden />
                  {t("place.allBooks")}
                </Button>
                <h2 className="min-w-0 font-serif text-lead font-medium break-words">{nameOf(stepBook)}</h2>
              </div>
              <ul
                ref={grid}
                className="place-chapters"
              >
                {Array.from({ length: count }, (_, i) => i + 1).map((n) => {
                  const current = stepBook === book && n === chapter;
                  // One tab stop: this chapter (or the first); arrows reach the rest
                  const stop = current || (n === 1 && !(stepBook === book && chapter <= count));
                  return (
                    <li key={n}>
                      <Link
                        to={`/read/${stepBook}/${n}`}
                        onClick={onDone}
                        tabIndex={stop ? 0 : -1}
                        aria-current={current ? "page" : undefined}
                        aria-label={t("reader.stripChapter", { n })}
                        className="row-answers aria-[current]:bg-wash-current aria-[current]:font-medium"
                      >
                        {n}
                      </Link>
                    </li>
                  );
                })}
              </ul>
              </div>
            </nav>
            </>
          )}
        </ScrollArea>
      </div>
    </div>
  );
}

/**
 * Where you were and where to start (#142), on top of the chooser while the
 * filter is empty: "Continue: John 3, page 2" (the newest place that isn't
 * this one) and up to four more read lately, as one line of worded links;
 * for a newcomer (under 3 chapters read), four good places to start, each
 * with a plain line that quotes the text or names the kind of book. This
 * device only (its label says so). Links, in Tab order after the filter.
 */
function PlacesOffer({ book, chapter, onDone }: { book: string; chapter: number; onDone: () => void }) {
  const { t, i18n } = useTranslation();
  const locale = bookLocale(i18n.language);
  const nameOf = useBookName();
  const id = useId();
  // Read once when the chooser opens (client only: it opens on a click)
  const [offer] = useState(() => placesToOffer(readRecent(), book ? { book, chapter } : null));
  const label = (r: { book: string; chapter: number }) => referenceLabel(r, nameOf, locale);
  const recent = offer.continueAt ? [offer.continueAt, ...offer.recent] : [];
  const starts = offer.start ? START_PLACES.filter((s) => s.book !== book || s.chapter !== chapter) : [];
  if (recent.length === 0 && starts.length === 0) return null;
  return (
    <div className="flex flex-col gap-[20px] px-[20px] pt-[4px] pb-[24px]">
      {recent.length > 0 && (
        <section aria-labelledby={`${id}-recent`}>
          <h2 id={`${id}-recent`} className="label pb-[8px]">
            {t("place.recent")}
          </h2>
          <ul className="flex flex-wrap gap-x-[8px] gap-y-[8px] pointer-coarse:gap-y-[16px]">
            {recent.map((r, i) => (
              <li key={`${r.book}/${r.chapter}`}>
                <Chip kind="verse" to={chapterHref(r, r.page ?? 0)} onClick={onDone}>
                  {i === 0
                    ? r.page
                      ? t("place.continueAtPage", { place: label(r), page: r.page + 1 })
                      : t("place.continueAt", { place: label(r) })
                    : label(r)}
                </Chip>
              </li>
            ))}
          </ul>
        </section>
      )}
      {starts.length > 0 && (
        <section aria-labelledby={`${id}-start`} >
          <h2 id={`${id}-start`} className="label pb-[8px]">
            {t("place.start")}
          </h2>
          <ul className="-mx-[12px] grid grid-cols-[repeat(auto-fit,minmax(min(100%,9rem),1fr))] gap-[2px]">
            {starts.map((s) => (
              <li key={`${s.book}/${s.chapter}`}>
                <Link to={chapterHref(s)} onClick={onDone} className="row-answers flex min-h-[56px] flex-col justify-center rounded-control px-[12px] py-[6px] font-serif text-phone font-medium">
                  {label(s)}
                  <span className="font-sans text-control font-normal text-muted-foreground">{t(`place.lines.${s.line}`)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
