import type { ChapterConnections, Note, Tag } from "@biblestdy/shared";
import { useQuery } from "@tanstack/react-query";
import { api } from "~/lib/query";

/** One chapter's graph (issue #9): the notes panel takes its topics from it.
 * Note mutations invalidate ["connections"] (see use-notes). */
export function useConnections(
  translationId: string,
  book: string,
  chapter: number,
  enabled: boolean,
): ChapterConnections | null {
  const params = new URLSearchParams({
    translation: translationId,
    book,
    chapter: String(chapter),
  });
  const { data } = useQuery({
    queryKey: ["connections", translationId, book, chapter],
    queryFn: () => api<ChapterConnections>(`/api/connections?${params}`),
    enabled,
  });
  return data ?? null;
}

/** The topics beside a chapter, by name, each once: those of the notes listed
 * under it (a note only *about* the chapter is not in the graph's), and the
 * chapter's own older ones. */
export function chapterTopics(notes: readonly Pick<Note, "tags">[], connections: ChapterConnections | null): Tag[] {
  const own = connections?.topics.filter((tp) => tp.onPassage) ?? [];
  const byId = new Map([...notes.flatMap((n) => n.tags ?? []), ...own].map(({ id, name }) => [id, { id, name }]));
  return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name));
}
