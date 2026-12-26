import { formatScriptureHref, type Note, type NoteAbout, type NoteAnchor, type Tag } from "@biblestdy/shared";
import { useQuery } from "@tanstack/react-query";
import { useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useNavigationType, useSearchParams } from "react-router";
import { InlineNotice } from "~/components/inline-notice";
import { BackLink, PageTitle } from "~/components/page-header";
import { SearchField } from "~/components/search-field";
import { CardSkeleton, ListSkeleton } from "~/components/list-skeleton";
import { Button, buttonVariants } from "~/components/ui/button";
import { ScrollArea, ScrollContent } from "~/components/ui/scroll-area";
import { useIsMobile } from "~/hooks/use-mobile";
import { APP_NAME } from "~/lib/app-info";
import { bookLocale, useBookName } from "~/lib/book-name";
import i18next from "~/lib/i18n";
import { announce } from "~/lib/announce";
import { useKeyboardFit } from "~/lib/keyboard-fit";
import { useMarginDrafts } from "~/lib/margin-drafts";
import { postNotice, undoMs } from "~/lib/notices";
import { notifyError, notifyInfo } from "~/lib/notify";
import { api } from "~/lib/query";
import { loadReaderStyle } from "~/lib/reader-style";
import { chipLabel } from "~/lib/reference-label";
import { pathOf, requireAuth } from "~/lib/require-auth";
import { loadTextSize } from "~/lib/text-size";
import { trashCount, trashQuery } from "~/lib/trash";
import { cn, focusRing } from "~/lib/utils";
import { zoomLockHandle } from "~/lib/viewport";
import "../locales/notes-home";
import { BookCount, BookNotes } from "../notes/book-page";
import { NoteListProvider, type Ghost, type ListLayout, type NoteListValue } from "../notes/list-context";
import { ChoosePassage } from "../notes/choose-passage";
import { FoundRows } from "../notes/found-rows";
import { DoorBar, Doors, NewNoteButton } from "../notes/list-parts";
import { MarginNoteSheet } from "../notes/margin-note-sheet";
import { listQuery, notesHref, parseListView, passageView, type ListView } from "../notes/list-view";
import { noteTitle } from "../notes/note-title";
import { referenceLabel } from "../notes/note-list";
import { GhostLine } from "../notes/note-rows";
import { verseHref } from "../notes/note-verses";
import { BookIndex, EmptyWords, FEW_NOTES, FlatNotes, Topics } from "../notes/notes-home";
import { findPlaces, type Found } from "../notes/passage-list";
import { FROM_FIELD } from "../notes/passage-composer";
import { PassageNotes, passageRef } from "../notes/passage-page";
import { PendingReadings } from "../notes/pending-row";
import { PaperDrawing } from "../notes/paper-drawing";
import { TopicNotes } from "../notes/topic-page";
import { NotesTourHost } from "../notes/tour-host";
import { TrashView } from "../notes/trash-view";
import { SignedOutNotes } from "../notes/signed-out-notes";
import { SkipToNotes } from "../notes/skip-to-notes";
import { UnsavedRows } from "../notes/unsaved-rows";
import { useImageDrop } from "../notes/use-image-drop";
import { toTop, useListPlace } from "../notes/use-list-place";
import { preloadShelves, useShelves } from "../notes/use-shelves";
import { useStartPaper } from "../notes/use-start-paper";
import { readHref } from "../notes/read-href";
import { countWritten, keepOrder, marginPlace, searchWritten, written, writtenNote, type Written } from "../notes/written";
import { WrittenCount } from "../notes/written-count";
import { openPaper, usePaperOffered } from "../paper/open-paper";
import { readingHref, readingPlace } from "../reader/chapter-nav";
import { LoadError } from "../reader/marks-load-error";
import { noteEditor } from "../reader/note-editor-loader";
import { NotePanel, TOUR_KIT } from "../reader/note-panel";
import { marginSheet } from "../reader/margin-sheet-loader";
import { annotationWrites, marginRow, useAllAnnotationsQuery } from "../reader/use-annotations";
import { useAllHighlightsQuery } from "../reader/use-highlights";
import { useAllNotesQuery, useNoteActions } from "../reader/use-notes";
import { openTheNote, peekOpenNote } from "../reader/open-note";
import { isTabPhone, useTabAgain, useTabPhone } from "../tabs/bar-state";
import { goUp } from "../tabs/tab-history";
import { isOpenNote } from "../tabs/tabs";
import { memory, useTabSpot } from "../tabs/use-tab-spot";
import type { Route } from "./+types/notes";

// App route: zoom locked (#61) — the in-app Text size setting enlarges text
export const handle = zoomLockHandle;

export function meta({ params }: Route.MetaArgs) {
  return [{ title: `${i18next.t(params.id === TRASH_ID ? "notes.trashTitle" : "notes.title")} — ${APP_NAME}` }];
}

/** /notes/deleted: Recently deleted (#261), not a note. */
const TRASH_ID = "deleted";

export async function clientLoader({ request }: Route.ClientLoaderArgs) {
  // The Notes page is for editing: fetch the editor chunk (M8) alongside
  noteEditor.preload();
  preloadShelves();
  const next = pathOf(request.url);
  let session: Awaited<ReturnType<typeof requireAuth>>;
  try {
    session = await requireAuth({ cached: true, next });
  } catch (e) {
    // Signed out, a phone's Notes tab stays a page with the tabs on it; a link
    // to one note, and wide screens, go to sign-in as ever
    if (e instanceof Response && !isOpenNote(new URL(request.url).pathname) && window.matchMedia("(width < 640px)").matches) return { signedOut: next };
    throw e;
  }
  await Promise.all([loadReaderStyle(session.user.id), loadTextSize(session.user.id)]);
  // The list's order was a setting once
  localStorage.removeItem("notesSort");
  return null;
}

/**
 * The Notes page: every note and margin note, under the book of the Bible it
 * stands under, what is written on a chapter or a verse, and the way in for
 * notes on paper. What the list shows is in the URL
 * (notes/list-view); `/notes/:id` opens a note over it on a phone, beside it
 * on a desktop. The same editor sits beside the text in the reader; here it
 * stands alone, and each reference reads in context.
 */
export default function NotesRoute(props: Route.ComponentProps) {
  if (props.loaderData?.signedOut) return <SignedOutNotes next={props.loaderData.signedOut} />;
  return props.params.id === TRASH_ID ? <TrashView /> : <NotesPage {...props} />;
}

function NotesPage({ params }: Route.ComponentProps) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const nameOf = useBookName();
  const locale = bookLocale(i18n.language);
  const mobile = useIsMobile();
  const [searchParams] = useSearchParams();
  const view = parseListView(searchParams);
  const viewKey = listQuery(view);
  const phone = useTabPhone();
  const tabSpot = useTabSpot("notes");
  // Opened on a note (a reload, Back from the Bible): the list behind it was
  // left somewhere too
  const [behind] = useState(() => (params.id && isTabPhone() ? { viewKey, spot: memory.recall("notes", notesHref(view)) } : null));
  const spot = { ...tabSpot, back: tabSpot.back ?? (behind?.viewKey === viewKey ? behind.spot : null) };
  const [typed, setTyped] = useState(spot.back?.words ?? "");
  // By a link, not Back, from a place looked up: the field starts afresh
  const arrived = useNavigationType();
  const [lastView, setLastView] = useState(view);
  if (listQuery(lastView) !== viewKey) {
    setLastView(view);
    if (typed && view.kind === "home" && arrived !== "POP" && (lastView.kind === "passage" || lastView.kind === "book")) setTyped("");
  }
  const searchable = view.kind === "home" || view.kind === "all";
  // The field first, then the list: a letter never waits for the search
  const deferred = useDeferredValue(typed.trim());
  const query = searchable ? deferred : "";

  const { notes, loaded: notesLoaded, fetching, failed: notesFailed, retry: retryNotes } = useAllNotesQuery(true);
  const { annotations, loaded: marginsLoaded, failed: marginsFailed, retry: retryMargins } = useAllAnnotationsQuery(true);
  /** The margin note in the sheet (phones). */
  const [marginId, setMarginId] = useState<string | null>(null);
  const marked = useAllHighlightsQuery(view.kind === "passage");
  const loaded = notesLoaded && marginsLoaded;
  const { shelves, failed: shelvesFailed, retry: retryShelves } = useShelves();
  const actions = useNoteActions();
  const { data: tags = [] } = useQuery({ queryKey: ["tags"], queryFn: () => api<Tag[]>("/api/tags") });
  // "Recently deleted (n)" at the list's end (#261); refreshed on each visit
  const { data: trash } = useQuery({ ...trashQuery, staleTime: 0 });
  const deletedCount = trashCount(trash);
  const failed = notesFailed || shelvesFailed;
  const tourRoot = useCallback(() => document.querySelector<HTMLElement>("main"), []);

  const layout: ListLayout = mobile ? "phone" : params.id ? "pane" : "wide";
  const noteHref = (id: string) => notesHref(view, id);
  // Beside an open note the list turns its pages, the note stays
  const viewHref = (next: ListView) => notesHref(next, layout === "pane" ? params.id : undefined);

  // The order stands still: a save makes a note or margin note the last edited,
  // but its row must not jump. Another note or page re-sorts.
  const recent = useMemo(() => written(notes, annotations), [notes, annotations]);
  const orderKey = `${params.id ?? ""}|${viewKey}|${loaded}`;
  const [frozen, setFrozen] = useState(() => ({ key: orderKey, ids: recent.map((n) => n.id) }));
  if (frozen.key !== orderKey) setFrozen({ key: orderKey, ids: recent.map((n) => n.id) });
  const ordered = frozen.key === orderKey ? keepOrder(recent, frozen.ids) : recent;

  /** The open note, once it was in the list. */
  const [seenId, setSeenId] = useState<string | null>(null);
  /** A deleted note, in its row's place: "Note “…” deleted · Undo" (#257
   * panel D4) until its time is up. */
  const [removed, setRemoved] = useState<{ note: Note; at: number; undo: () => Promise<unknown>; focus: boolean; until: number } | null>(null);
  const showsRemoved = removed && !notes.some((n) => n.id === removed.note.id) ? removed : null;
  const withRemoved = showsRemoved
    ? [...ordered.slice(0, showsRemoved.at), writtenNote(showsRemoved.note), ...ordered.slice(showsRemoved.at)]
    : ordered;
  const ghost: Ghost | null = showsRemoved && {
    note: showsRemoved.note,
    focus: showsRemoved.focus,
    undo: () => {
      setRemoved(null);
      void showsRemoved.undo().then(() => {
        // Not "deleted while open" any more: wait for the list to have it back
        setSeenId(null);
        navigate(noteHref(showsRemoved.note.id));
      });
    },
    gone: (hadFocus) => {
      setRemoved(null);
      if (hadFocus) requestAnimationFrame(() => document.querySelector<HTMLElement>("[data-notes-list] a, [data-shelf]")?.focus({ preventScroll: true }));
    },
  };
  function removeNote(id: string) {
    const at = ordered.findIndex((n) => n.id === id);
    const note = notes.find((n) => n.id === id);
    if (!note) return;
    // Deleted from the open note: focus was there — it goes to the Undo
    const focus = !!document.activeElement?.closest("[data-notes-editor]");
    void actions.remove(id, (undo) => setRemoved({ note, at, undo, focus, until: Date.now() + undoMs() }));
  }
  // Another tab while its Undo stands here: it goes along, on the message line
  const waiting = useRef(removed);
  useEffect(() => {
    waiting.current = removed;
  });
  useLayoutEffect(
    () => () => {
      const left = waiting.current;
      // Focus holds the line past its time: then a moment more
      const held = document.querySelector("[data-undo-in-place]") ? 5000 : 0;
      const ms = left ? Math.max(left.until - Date.now(), held) : 0;
      if (!left || ms <= 0 || !isTabPhone()) return;
      const message = i18next.t("notes.deleted", { title: noteTitle(left.note, i18next.t("note.untitled")) });
      postNotice("page", { kind: "undo", message, action: { label: i18next.t("notice.undo"), run: left.undo }, ms });
    },
    [],
  );

  const open = params.id ? notes.find((n) => n.id === params.id) : undefined;
  /** A phone writing here: the page fits the part above the keyboard, as
   * the reader's note sheet does (#261, #273) — the bar on it, Close in sight. */
  const [mainEl, setMainEl] = useState<HTMLElement | null>(null);
  useKeyboardFit(mainEl, mobile);

  const place: NoteAbout | undefined = view.kind === "book" || view.kind === "passage" ? { book: view.book } : undefined;
  async function write() {
    const created = await actions.create(place ? { about: place } : {});
    if (created) navigate(noteHref(created.id));
  }

  // A photo dropped or pasted anywhere here: into the open note, else a new one
  const offered = usePaperOffered() === true;
  const startPaper = useStartPaper();
  const over = useImageDrop(
    offered
      ? {
          images: (files) => (open ? openPaper({ target: "insert", noteId: open.id, files }) : startPaper(place, files)),
          other: () => void postNotice("page", { kind: "error", message: t("notesHome.notPhoto") }),
        }
      : null,
  );

  /** A reference reads in context: the reader opens there with the note
   * beside the text and the span selected. */
  const readAnchor = (note: Note, anchor: NoteAnchor) => navigate(verseHref(note.id, { anchor }, null));

  // The note open here was deleted (its Undo is in its row): back to the list.
  // One that was never here (an old link, another account) says so instead.
  if (open && seenId !== open.id) setSeenId(open.id);
  const gone = Boolean(params.id && notesLoaded && !notesFailed && !open);
  useEffect(() => {
    if (gone && seenId === params.id) navigate(notesHref(view), { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gone, seenId, params.id]);
  // …but only once a fresh list has landed: a note made a moment ago
  // (reader → "Open in Notes") isn't in the cached one yet. An id not in the
  // list gets one refetch of its own before it's called missing.
  const [checkedId, setCheckedId] = useState<string | null>(null);
  useEffect(() => {
    const id = params.id;
    if (!id || !gone || seenId === id || checkedId === id) return;
    void retryNotes().then(() => setCheckedId(id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gone, seenId, checkedId, params.id]);
  const missing = gone && !fetching && checkedId === params.id && seenId !== params.id;

  const viewport = useRef<HTMLDivElement>(null);
  useListPlace(viewport, { layout, viewKey, noteOpen: !!params.id, words: typed, spot });
  useTabAgain("notes", () => toTop(viewport.current));
  const doors = useRef<HTMLDivElement>(null);
  const doorsAway = useOutOfView(doors, viewport, layout === "phone" && !params.id, `${viewKey}|${query}|${loaded}`);

  const writes = annotationWrites(annotations);
  const list: NoteListValue | null = shelves && {
    layout,
    shelves,
    currentId: params.id,
    noteHref,
    viewHref,
    onVerse: (note, verse) => navigate(verseHref(note.id, verse, shelves.localizer)),
    ghost,
    margins: {
      open: setMarginId,
      finish: (margin, words) => {
        const text = words.trim() || null;
        if (text !== (margin.text?.trim() || null)) void writes.edit(margin.id, text);
      },
      mark: (id, mark) => void writes.place(id, { mark }),
      remove: (id) => void writes.remove(id),
      add: (anchor, words, chapter) => void writes.save(marginRow(anchor, words, chapter)),
      addNote: async (place, label, words, left) => {
        const body = await marginSheet
          .load()
          .then((m) => m.noteBodyAt(place, label, shelves.localizer.abbr, words))
          .catch(() => null);
        const before = peekOpenNote()?.id;
        const created = body && (await actions.create({ body }));
        if (!created) return false;
        // Unless another was opened since
        if (peekOpenNote()?.id === before && !(left && before)) openTheNote({ id: created.id, title: noteTitle(created, "") });
        if (isTabPhone()) notifyInfo(t("margin.saved"));
        else announce(t("margin.saved"));
        return true;
      },
      failed: (retry) => void notifyError(new Error("not saved"), { retry }),
      asNote: async (margin, text) => {
        const abbr = shelves.abbrOf(margin.translationId);
        const body = await marginSheet
          .load()
          .then((m) => m.marginNoteBody(margin, referenceLabel(marginPlace(margin, null), nameOf, locale), abbr, text))
          .catch((e: unknown) => void notifyError(e));
        const created = body && (await actions.create({ body }));
        return created ? noteHref(created.id) : null;
      },
      go: (to) => void navigate(to),
    },
    partial: marginsFailed,
  };

  const home = view.kind === "home";
  const empty = home && loaded && !failed && !marginsFailed && recent.length === 0 && !ghost;
  const found = useMemo(() => (query ? findPlaces(query, locale) : []), [query, locale]);
  const hits = shelves && query ? searchWritten(withRemoved, query, { bookName: nameOf, locale, localizer: shelves.localizer }) : null;
  const inTopic = view.kind === "topic" ? withRemoved.filter((w) => w.kind === "note" && w.note.tags?.some((tag) => tag.name === view.topic)) : [];
  const noBook = shelves && view.kind === "none" ? withRemoved.filter((n) => shelves.place.shelvesOf(n).length === 0) : [];
  const real = (items: readonly Written[]) => items.filter((n) => n.id !== ghost?.note.id);
  const count = (items: readonly Written[]) => <WrittenCount {...countWritten(real(items))} />;

  const heading: { title: string; count?: ReactNode } =
    view.kind === "home"
      ? { title: t("notes.title") }
      : view.kind === "all"
        ? { title: t("notesHome.all"), count: loaded && count(ordered) }
        : view.kind === "none"
          ? { title: t("notesHome.noBook"), count: shelves && loaded && count(noBook) }
          : view.kind === "topic"
            ? { title: view.topic, count: loaded && `${t("notesHome.topic")} · ${t("notesHome.count", { count: real(inTopic).length })}` }
            : view.kind === "passage"
              ? { title: referenceLabel(passageRef(view, shelves), nameOf, locale) }
              : { title: nameOf(view.book), count: shelves && loaded && <BookCount shelves={shelves} book={view.book} items={ordered} /> };

  // On the home page what isn't saved stands on top already
  const unsaved = useMarginDrafts();
  const flat = home ? withRemoved.filter((n) => !unsaved.some((d) => d.failed && d.id === n.id)) : withRemoved;

  let body: ReactNode;
  if (failed)
    body = (
      <div role="alert" className="flex flex-col items-start gap-3">
        <p className="font-serif text-reading text-muted-foreground">{t("notes.loadError")}</p>
        <Button
          variant="raised"
          size="touch"
          onClick={() => {
            retryShelves();
            if (notesFailed) void retryNotes();
          }}
        >
          {t("note.retry")}
        </Button>
      </div>
    );
  else if (!loaded || !list) body = <CardSkeleton of={home ? "names" : "notes"} flat={layout === "pane"} />;
  else if (hits)
    body = (
      <>
        {found.length > 0 && <FoundRows found={found} items={ordered} />}
        {hits.length > 0 ? (
          <FlatNotes items={hits} title={t("notesHome.listLabel")} />
        ) : (
          !found.length && !marginsFailed && <p className="font-serif text-reading break-words text-muted-foreground">{t("notesHome.noMatches", { query })}</p>
        )}
      </>
    );
  else if (view.kind === "book") body = <BookNotes book={view.book} items={withRemoved} />;
  else if (view.kind === "passage")
    body = (
      <PassageNotes view={view} items={withRemoved} annotations={annotations} highlights={marked.highlights} highlightsFailed={marked.failed} onRetryHighlights={marked.retry} />
    );
  else if (view.kind === "topic") body = <TopicNotes topic={view.topic} items={inTopic} />;
  else if (view.kind === "none")
    body = (
      <>
        {ghost && !noBook.some((n) => n.id === ghost.note.id) && <GhostLine ghost={ghost} />}
        {noBook.length ? (
          <FlatNotes items={noBook} title={t("notesHome.listLabel")} />
        ) : (
          <p className="font-serif text-reading text-muted-foreground">{t("notesHome.noneEmpty")}</p>
        )}
      </>
    );
  else if (view.kind === "all" || withRemoved.length < FEW_NOTES)
    body = (
      <>
        {flat.length > 0 && <FlatNotes items={flat} title={t("notesHome.listLabel")} />}
        {home && <Topics tags={tags} />}
      </>
    );
  else
    body = (
      <>
        <BookIndex items={ordered} />
        <Topics tags={tags} />
      </>
    );

  /** The first place the words name; one only guessed at gives way to what the
   * words themselves found. */
  function openFound(): boolean {
    const [first]: Found[] = findPlaces(typed.trim(), locale);
    if (!first || (!first.sure && hits?.length)) return false;
    navigate(viewHref(first.kind === "book" ? { kind: "book", book: first.book } : passageView(first.ref)), { state: FROM_FIELD });
    return true;
  }
  const search = searchable && (
    <SearchField
      data-tour="notes-search"
      value={typed}
      onChange={setTyped}
      label={t("notesHome.search")}
      clearLabel={t("notesHome.clearSearch")}
      onEnter={openFound}
      className={layout === "wide" ? "w-[22rem] max-w-full" : undefined}
    />
  );
  const wide = layout === "wide";
  const choose = home && !query && shelves && (
    <ChoosePassage scheme={shelves.scheme} hrefOf={(ref) => viewHref(passageView(ref))} className={wide ? undefined : "-ml-[12px] self-start px-[12px]"} />
  );
  /** Beside the title on a book's page, where there is room. */
  const doorsUp = wide && !home;
  // While searching the results get the room
  const ways = !query && view.kind !== "topic" && view.kind !== "passage" && (
    <Doors ref={doors} page={home ? "home" : "book"} layout={layout} place={place} over={over} empty={empty} onWrite={() => void write()} />
  );
  const listPane = (
    <section
      aria-label={t("notesHome.listLabel")}
      className={cn(
        "relative flex min-h-0 min-w-0 flex-col",
        layout === "pane" ? "w-[24rem] shrink-0 border-r border-hair bg-pane" : "flex-1 bg-page",
        params.id && "max-md:hidden",
      )}
    >
      <ScrollArea viewportRef={viewport} className="status-fade min-h-0 flex-1">
        <ScrollContent
          className={cn(
            "@container mx-auto flex w-full max-w-[72rem] flex-col gap-7 px-[min(1.25rem,24px)] pt-2",
            wide && "px-[40px] pt-4 pb-16",
            layout === "pane" && "pb-8",
            // Room for the bar that comes when the doors have scrolled away; on a
            // phone for the tabs, and "New note" over them
            layout === "phone" && "pb-[calc(56px+1.5rem+var(--corner-bottom))] max-sm:pb-[calc(24px+60px+var(--bar-bottom))]",
            layout === "phone" && (view.kind === "topic" || view.kind === "passage") && "max-sm:pb-[calc(24px+var(--bar-bottom))]",
          )}
        >
          <div className="flex flex-col gap-1">
            {home ? (
              !phone && <BackToBible />
            ) : view.kind === "passage" ? (
              <BackLink to={viewHref({ kind: "book", book: view.book })}>{nameOf(view.book)}</BackLink>
            ) : (
              <BackLink to={viewHref({ kind: "home" })}>{t("notes.title")}</BackLink>
            )}
            <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
              <PageTitle grand={home && layout === "wide"} count={heading.count}>
                {heading.title}
              </PageTitle>
              {wide && home ? (
                <div className="flex flex-wrap items-center gap-2">
                  {choose}
                  {search}
                </div>
              ) : (
                doorsUp && ways
              )}
            </div>
          </div>
          {home && !query && shelves && (
            <UnsavedRows
              onGo={(page) => void navigate(page)}
              localizer={shelves.localizer}
              onOpen={(d) => (layout === "phone" && d.text ? setMarginId(d.id) : navigate(viewHref(passageView(marginPlace(d, shelves.localizer)))))}
            />
          )}
          {home && !wide && (
            <div className="flex flex-col gap-1">
              {search}
              {choose}
            </div>
          )}
          {empty && !query && <EmptyWords grand={layout === "wide"} />}
          {!doorsUp && ways}
          {home && !query && <PendingReadings notes={notes} currentId={params.id} noteHref={noteHref} onRestore={actions.restore} />}
          {/* The search stands close over what it searches */}
          <div className="flex flex-col gap-3 empty:hidden">
            {!home && search}
            <div>
              <LoadError failed={!failed && marginsFailed} message={t("notesHome.marginsFailed")} onRetry={retryMargins} className="pb-3" />
              {(!empty || query) && <div className="flex flex-col gap-8">{list ? <NoteListProvider value={list}>{body}</NoteListProvider> : body}</div>}
            </div>
          </div>
          {/* Where deleted things wait 30 days (#261): one quiet line, always
              there — an empty list is when someone comes looking */}
          {home && !query && loaded && !failed && (
            <Link
              to={`/notes/${TRASH_ID}`}
              data-trash-link=""
              className={cn(
                "inline-flex min-h-12 items-center self-start rounded-sm text-phone text-muted-foreground underline underline-offset-4 answers hover:text-foreground",
                focusRing,
              )}
            >
              {deletedCount ? t("notes.trashLinkCount", { count: deletedCount }) : t("notes.trashLink")}
            </Link>
          )}
        </ScrollContent>
      </ScrollArea>
      {layout === "phone" &&
        view.kind !== "topic" &&
        view.kind !== "passage" &&
        (phone ? (
          <NewNoteButton shown={doorsAway && !query} place={place} onWrite={() => void write()} />
        ) : (
          <DoorBar shown={doorsAway && !query} place={place} onWrite={() => void write()} />
        ))}
      <p className="sr-only" aria-live="polite">
        {hits ? count(hits) : ""}
      </p>
    </section>
  );

  const editorPane = params.id && (
    <section
      aria-label={open ? noteTitle(open, t("note.untitled")) : t("notes.editorLabel")}
      data-notes-editor=""
      data-swipe-to={notesHref(view)}
      className="relative flex min-h-0 min-w-0 flex-1 flex-col"
    >
      {open ? (
        // The sheet is as wide as the screen leaves it; its text keeps a
        // readable measure and runs on under the tabs (app.css, "The open note")
        <div className="flex min-h-0 w-full flex-1 flex-col">
          <NotePanel
            key={open.id}
            note={open}
            page
            mobile={mobile}
            onEdit={actions.edit}
            onRemove={removeNote}
            onDetach={actions.detach}
            onAttach={actions.attach}
            onShowAnchor={(a) => readAnchor(open, a)}
            onReadRef={(r, at, translationId) => {
              if (translationId) localStorage.setItem("translationId", translationId);
              // The reader's spotlight, as from the note beside the text (#210)
              navigate(readHref(at, open.id, formatScriptureHref(r) ?? undefined));
            }}
            spot={null}
            // A phone goes back up to the list, not on to another copy of it
            onClose={() => (phone ? goUp(notesHref(view), navigate) : navigate(notesHref(view)))}
          />
        </div>
      ) : missing ? (
        <MissingNote backHref={notesHref(view)} mobile={mobile} />
      ) : (
        <div className="flex flex-col gap-4 px-5 pt-2">
          {mobile && (
            <div className="note-caps note-caps-in flex">
              <BackLink to={notesHref(view)}>{t("notes.title")}</BackLink>
            </div>
          )}
          {failed ? body : <ListSkeleton sections={[1]} />}
        </div>
      )}
      {over && open && (
        <div
          aria-hidden
          data-paper-over=""
          className="pointer-events-none absolute inset-[16px] z-30 flex items-end justify-center overflow-hidden rounded-card bg-over px-8 pb-[16.25rem] text-center shadow-lift ring-2 ring-paper-accent forced-colors:border"
        >
          <PaperDrawing className="absolute bottom-[calc(var(--w)*-0.5)] left-[calc(50%-var(--w)/2)] [--w:15rem]" />
          <p className="font-serif text-title font-medium text-balance">{t("notesHome.dropIntoNote")}</p>
        </div>
      )}
    </section>
  );

  return (
    // Safe areas (#251): the list and the note clear the status bar and a
    // landscape notch; both end above the home indicator
    <main ref={setMainEl} className={cn("flex h-dvh flex-col overflow-hidden pt-(--safe-top) pr-(--safe-right) pl-(--safe-left)", params.id ? "bg-background" : "bg-page")}>
      {phone && !params.id && <SkipToNotes />}
      {/* The list with its heading is hidden behind a phone's open note */}
      {params.id && mobile && <h1 className="sr-only">{t("notes.title")}</h1>}
      {/* Errors and Undo for this page (#257): one line at its top */}
      <InlineNotice place="page" className="px-[min(1.25rem,24px)]" lineClassName="note-strip mt-2 justify-start text-left" />
      <div className="flex min-h-0 flex-1">
        {listPane}
        {editorPane}
      </div>
      {list && layout === "phone" && (
        <NoteListProvider value={list}>
          <MarginNoteSheet margin={annotations.find((a) => a.id === marginId && a.text)} items={recent} onClose={() => setMarginId(null)} />
        </NoteListProvider>
      )}
      {/* First visit (#162), while no note is open */}
      <NotesTourHost root={tourRoot} enabled={loaded && !!shelves && !params.id} kit={TOUR_KIT} />
    </main>
  );
}

/** "‹ 3 Mos 14": the page last read (#148; kept across reloads), "‹ Bible"
 * before any. */
function BackToBible() {
  const { t, i18n } = useTranslation();
  const place = readingPlace();
  return (
    <BackLink to={readingHref()} before={t("notesHome.back")}>
      {place ? chipLabel({ book: place.book, chapter: place.chapter }, bookLocale(i18n.language)) : t("notesHome.bible")}
    </BackLink>
  );
}

/** Whether `target` has scrolled out of `root`; watched again when `what` it
 * shows changes. */
function useOutOfView(target: RefObject<HTMLElement | null>, root: RefObject<HTMLElement | null>, enabled: boolean, what: string): boolean {
  const [away, setAway] = useState(false);
  useEffect(() => {
    setAway(false);
    const el = target.current;
    if (!enabled || !el) return;
    const io = new IntersectionObserver(([e]) => setAway(!e.isIntersecting), { root: root.current });
    io.observe(el);
    return () => io.disconnect();
  }, [target, root, enabled, what]);
  return away;
}

/** `/notes/<id>` for a note that isn't (or is no longer) there. Its heading
 * takes focus: arriving from a link, that's the news. */
function MissingNote({ backHref, mobile }: { backHref: string; mobile: boolean }) {
  const { t } = useTranslation();
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => headingRef.current?.focus({ preventScroll: true }), []);
  return (
    // On a phone a short page, as when any page isn't there
    <div className="mx-auto flex w-full max-w-[calc(42rem+48px)] flex-1 flex-col gap-1 px-[min(1.25rem,24px)] pt-2 md:items-start md:px-[24px] md:pt-[8dvh]">
      {mobile && (
        <div className="note-caps note-caps-in flex">
          <BackLink to={backHref}>{t("notes.title")}</BackLink>
        </div>
      )}
      <h2 ref={headingRef} tabIndex={-1} className="font-serif text-display font-medium text-balance focus:outline-none">
        {t("notes.missingTitle")}
      </h2>
      <p className="max-w-[36rem] font-serif text-reading text-pretty text-muted-foreground">{t("notes.missingBody")}</p>
      <Link to={backHref} className={cn(buttonVariants({ variant: mobile ? "paper" : "raised", size: "xl" }), "mt-7 md:mt-6")}>
        {t("notes.backToList")}
      </Link>
    </div>
  );
}
