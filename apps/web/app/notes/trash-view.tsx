import { useTranslation } from "react-i18next";
import { daysLeft, type Annotation, type Deleted, type Highlight, type Note } from "@biblestdy/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { Link } from "react-router";
import { Card } from "~/components/card";
import { InlineNotice } from "~/components/inline-notice";
import { CardSkeleton } from "~/components/list-skeleton";
import { BackLink, PageTitle } from "~/components/page-header";
import { Button } from "~/components/ui/button";
import { ScrollArea, ScrollContent } from "~/components/ui/scroll-area";
import { announce } from "~/lib/announce";
import { bookLocale, useBookName } from "~/lib/book-name";
import { notifyError } from "~/lib/notify";
import { api } from "~/lib/query";
import { trashQuery } from "~/lib/trash";
import { cn, focusRing } from "~/lib/utils";
import { noteRefLabels, noteTitle } from "./note-list";
import { useImageDrop } from "./use-image-drop";
import { useKeptPlace } from "./use-list-place";
import { useShelves } from "./use-shelves";
import { anchorReferenceLabel } from "../reader/copy-attribution";

type Kind = "notes" | "highlights" | "annotations";
type Item = { kind: "notes"; item: Deleted<Note> } | { kind: "highlights"; item: Deleted<Highlight> } | { kind: "annotations"; item: Deleted<Annotation> };

const isToday = (iso: string) => new Date(iso).toDateString() === new Date().toDateString();

/** "10:34" (today) / "12 Nov, 10:34" — when it was deleted. */
function deletedWhen(iso: string, language: string): string {
  const d = new Date(iso);
  const today = isToday(iso);
  return new Intl.DateTimeFormat(language, today ? { timeStyle: "short" } : { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(d);
}

/**
 * Recently deleted (#261): what the reader deleted in the last 30 days —
 * notes, highlights, margin notes and pen marks — each with what it was,
 * when it went, the days left and a Restore button. A restored row says so
 * in its place, with the way to it (no toast). Reached from the end of the
 * Notes list ("Recently deleted (n)") and named in the delete confirm. It
 * is the Notes route at /notes/deleted (routes/notes.tsx): no route chunk
 * of its own — one would re-split modules the reader shares (bundle budget).
 */
export function TrashView() {
  const { t, i18n } = useTranslation();
  const nameOf = useBookName();
  const locale = bookLocale(i18n.language);
  const qc = useQueryClient();
  const { data, isPending, isError, refetch } = useQuery({ ...trashQuery, staleTime: 0 });
  const { shelves } = useShelves(); // verse numbers of the reading translation
  useImageDrop(null);
  const viewport = useRef<HTMLDivElement>(null);
  useKeptPlace(viewport);
  /** Restored rows, in their places: "Restored · Open". */
  const [restored, setRestored] = useState<Record<string, true>>({});
  const [busy, setBusy] = useState<string | null>(null);

  async function restore({ kind, item }: Item, what: string) {
    setBusy(item.id);
    try {
      await api(`/api/${kind}/${item.id}/restore`, { method: "POST" });
    } catch (e) {
      notifyError(e, { message: t("notes.restoreFailed") });
      setBusy(null);
      return;
    }
    setBusy(null);
    setRestored((r) => ({ ...r, [item.id]: true }));
    announce(`${t("notes.restored")}: ${what}`);
    // Every view of it catches up (the list here keeps the row, restored)
    void qc.invalidateQueries({ queryKey: [kind] });
    if (kind !== "notes") void qc.invalidateQueries({ queryKey: ["notes"] });
    void qc.invalidateQueries({ queryKey: ["connections"] });
  }

  const sections: { kind: Kind; title: string; items: Item[] }[] = data
    ? [
        { kind: "notes" as const, title: t("notes.trashNotes"), items: data.notes.map((item) => ({ kind: "notes" as const, item })) },
        { kind: "highlights" as const, title: t("notes.trashHighlights"), items: data.highlights.map((item) => ({ kind: "highlights" as const, item })) },
        { kind: "annotations" as const, title: t("notes.trashAnnotations"), items: data.annotations.map((item) => ({ kind: "annotations" as const, item })) },
      ].filter((s) => s.items.length > 0)
    : [];

  function row(entry: Item) {
    const { kind, item } = entry;
    let name: string;
    let detail: string;
    let href: string;
    if (kind === "notes") {
      name = noteTitle(item, t("note.untitled"));
      detail = noteRefLabels(item, nameOf, locale, shelves?.localizer).join("\u00a0· "); // a line never starts with the dot
      href = `/notes/${item.id}`;
    } else {
      const ref = anchorReferenceLabel(item, locale);
      const words = item.quote ? t("notes.quoted", { text: item.quote }) : "";
      name = kind === "annotations" ? item.text || (words ? `${t("notes.trashPenMark")}: ${words}` : t("notes.trashPenMark")) : words || ref;
      detail = ref;
      href = `/read/${item.book}/${item.chapter}?v=${item.startVerse}`;
    }
    const left = daysLeft(item.deletedAt);
    const done = restored[item.id];
    const words = kind !== "notes" && !!item.quote && name.includes(item.quote);
    return (
      <li key={item.id} className="row-hairline flex min-h-[76px] flex-wrap items-center gap-x-[12px] gap-y-2 p-[12px]">
        <div className="flex min-w-0 flex-1 basis-40 flex-col gap-1">
          {/* The Bible's words are read, not a name: plain weight, and
              maybe in another language than the page (no hyphens) */}
          <p className={cn("line-clamp-2 max-w-[40rem] font-serif text-reading break-words @max-[30rem]:line-clamp-3", words ? "font-normal" : "font-semibold")}>{name}</p>
          <div className="text-control text-muted-foreground tabular-nums">
            {detail && detail !== name && <p className="line-clamp-2">{detail}</p>}
            {/* Two lines where they don't fit on one, without the dot */}
            <p className="flex flex-wrap gap-x-1 @max-[30rem]:flex-col">
              <span className="whitespace-nowrap">
                {t(isToday(item.deletedAt) ? "notes.trashDeletedToday" : "notes.trashDeletedOn", { when: deletedWhen(item.deletedAt, i18n.language) })}
              </span>
              <span className="@max-[30rem]:hidden">·</span>
              <span className="whitespace-nowrap">{t("notes.trashDaysLeft", { count: left })}</span>
            </p>
          </div>
        </div>
        {done ? (
          // On a phone in the button's column, so the row keeps its
          // lines; under the words where the button would be too (large text)
          <p className="flex min-h-[48px] items-center gap-2 text-phone text-muted-foreground @max-[30rem]:flex-col @max-[30rem]:items-end @max-[30rem]:gap-0 @max-[18rem]:items-start">
            {t("notes.restored")}
            <span aria-hidden className="@max-[30rem]:hidden">
              ·
            </span>
            <Link to={href} className={cn("inline-flex min-h-[48px] items-center rounded-sm font-medium text-foreground underline underline-offset-4", focusRing)}>
              {kind === "notes" ? t("notes.openRestored") : t("notes.showRestored")}
            </Link>
          </p>
        ) : (
          <Button
            variant="soft"
            size="touch"
            disabled={busy === item.id}
            aria-label={t("notes.restoreNamed", { what: name })}
            onClick={() => void restore(entry, name)}
          >
            {t("notes.restore")}
          </Button>
        )}
      </li>
    );
  }

  return (
    // Safe areas (#251), as the Notes page; its column and header too, so the
    // title stands where a book's does
    <main className="flex h-dvh flex-col overflow-hidden bg-page pt-(--safe-top) pr-(--safe-right) pl-(--safe-left)">
      <ScrollArea viewportRef={viewport} className="status-fade min-h-0 flex-1">
        <ScrollContent className="@container mx-auto flex w-full max-w-[72rem] flex-col gap-7 px-[min(1.25rem,24px)] pt-2 pb-[calc(1.5rem+var(--corner-bottom))] max-sm:pb-[calc(24px+var(--bar-bottom))] md:px-[40px] md:pt-4 md:pb-16">
          <div className="flex flex-col gap-1">
            <BackLink to="/notes">{t("notes.backToNotes")}</BackLink>
            <PageTitle count={<span className="block max-w-[36rem] text-pretty">{t("notes.trashIntro")}</span>}>{t("notes.trashTitle")}</PageTitle>
          </div>
          {/* Errors (a failed restore) — one line (#257) between the header,
              which stands still, and the cards; in sight further down too.
              Without one it takes no room, nor its gap */}
          <InlineNotice
            place="page"
            className="sticky top-2 z-10 -mb-7 has-data-notice-kind:mb-0"
            lineClassName="min-h-[48px] flex-nowrap justify-between surface-card rounded-field py-1 pr-[15px] pl-[20px] text-left text-wrap pointer-coarse:pr-[5px]"
          />
          {isPending ? (
            <CardSkeleton of="notes" />
          ) : isError ? (
            <div role="alert" className="flex flex-col items-start gap-3">
              <p className="font-serif text-reading text-muted-foreground">{t("notes.trashLoadError")}</p>
              <Button variant="raised" size="touch" onClick={() => void refetch()}>
                {t("note.retry")}
              </Button>
            </div>
          ) : sections.length === 0 ? (
            <p className="font-serif text-reading text-muted-foreground">{t("notes.trashEmpty")}</p>
          ) : (
            <div className="flex flex-col gap-8">
              {sections.map((s) => (
                <section key={s.kind} aria-labelledby={`trash-${s.kind}`}>
                  <h2 id={`trash-${s.kind}`} className="label px-[20px] pb-2.5">
                    {s.title} · {s.items.length}
                  </h2>
                  <Card as="ul">{s.items.map(row)}</Card>
                </section>
              ))}
            </div>
          )}
        </ScrollContent>
      </ScrollArea>
    </main>
  );
}
