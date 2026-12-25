import type { Note, Tag } from "@biblestdy/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { bookLocale, useBookName } from "~/lib/book-name";
import { notifyError, notifyUndo } from "~/lib/notify";
import { api } from "~/lib/query";
import { cn, focusRing } from "~/lib/utils";
import "../locales/notes-home";
import { useNoteList } from "./list-context";
import { referenceLabel } from "./note-list";
import { GhostLine } from "./note-rows";
import { FlatNotes } from "./notes-home";

type Passage = { translationId: string; book: string; chapter: number };

/** The notes with a topic, newest first, under the chapters that carry it. */
export function TopicNotes({ topic, notes }: { topic: string; notes: readonly Note[] }) {
  const { t } = useTranslation();
  const { ghost } = useNoteList();
  const stray = ghost && !notes.some((n) => n.id === ghost.note.id);
  return (
    <>
      <TopicChapters name={topic} />
      {stray && <GhostLine ghost={ghost} />}
      {notes.length === 0 ? (
        <p className="font-serif text-reading text-muted-foreground">{t("notesHome.topicEmpty")}</p>
      ) : (
        <FlatNotes notes={notes} title={t("notesHome.listLabel")} />
      )}
    </>
  );
}

/** Older chapter topics (tagged on a chapter, not a note): still readable,
 * and only here removable; new topics go on notes. */
function TopicChapters({ name }: { name: string }) {
  const { t, i18n } = useTranslation();
  const nameOf = useBookName();
  const locale = bookLocale(i18n.language);
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ["topic", name],
    queryFn: () => api<{ tag: Tag; passages: Passage[] }>(`/api/tags/topic/${encodeURIComponent(name)}`).catch(() => null),
  });

  async function untag(p: Passage) {
    if (!data) return;
    const params = new URLSearchParams({ translation: p.translationId, book: p.book, chapter: String(p.chapter) });
    try {
      await api(`/api/tags/passage/${data.tag.id}?${params}`, { method: "DELETE" });
    } catch (e) {
      notifyError(e);
      return;
    }
    void qc.invalidateQueries({ queryKey: ["topic"] });
    void qc.invalidateQueries({ queryKey: ["connections"] });
    notifyUndo(t("notice.tagRemoved", { name }), async () => {
      await api("/api/tags/passage", { method: "POST", body: JSON.stringify({ ...p, name }) });
      void qc.invalidateQueries({ queryKey: ["topic"] });
    });
  }

  if (!data?.passages.length) return null;
  return (
    <div className="flex flex-col gap-2">
      <p id="topic-chapters" className="text-phone text-muted-foreground">
        {t("notes.topicChapters")}
      </p>
      <ul aria-labelledby="topic-chapters" className="flex flex-wrap gap-2">
        {data.passages.map((p) => {
          const label = referenceLabel({ book: p.book, chapter: p.chapter }, nameOf, locale);
          return (
            <li key={`${p.translationId}/${p.book}.${p.chapter}`} className="inline-flex max-w-full items-stretch rounded-full bg-wash-fill">
              <Link
                to={`/read/${p.book}/${p.chapter}`}
                className={cn("inline-flex min-h-12 min-w-0 items-center rounded-l-full pr-1 pl-4.5 text-phone font-medium break-words answers hover:bg-wash-fill active:bg-wash-press", focusRing)}
              >
                {label}
              </Link>
              <button
                type="button"
                onClick={() => void untag(p)}
                aria-label={t("notes.removeChapterTopic", { name, ref: label })}
                className={cn("inline-flex w-12 shrink-0 items-center justify-center rounded-r-full text-muted-foreground answers hover:bg-wash-fill hover:text-destructive active:bg-wash-press", focusRing)}
              >
                <X className="size-5" aria-hidden />
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
