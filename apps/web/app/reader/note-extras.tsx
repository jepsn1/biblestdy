import type { Note } from "@biblestdy/shared";
import { Check } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "~/lib/utils";
import "../locales/note-editor";
import "../locales/notes-home";
import { overviewRows } from "../notes/note-list";
import { LoadError } from "./marks-load-error";
import { TagChips } from "./tag-chips";
import { useNoteTags } from "./use-tags";

/**
 * What stands around an open note's text besides the text: a chunk of its
 * own, fetched with the note, so it costs the reader's first paint nothing.
 */
export { AboutPicker, AboutRow } from "../notes/about-row";

/** In the note's header, after the first save of a visit; it stays (a failed
 * save says so in the note's notice line). `look`: a note just made from
 * paper asks to be read; `brief` keeps that to one word on screen. */
export function SavedMark({ look, brief }: { look: boolean; brief: boolean }) {
  const { t } = useTranslation();
  return (
    <span className="flex min-w-0 items-center gap-1 text-control text-muted-foreground">
      <Check aria-hidden className="size-4 shrink-0" />
      {look ? (
        <>
          <span className={cn("max-md:max-w-[8.5rem]", brief && "sr-only")}>{t("noteEditor.savedLook")}</span>
          {brief && <span aria-hidden>{t("noteEditor.saved")}</span>}
        </>
      ) : (
        t("noteEditor.saved")
      )}
    </span>
  );
}

/**
 * The end of an open note, in its own scroll: its verses, then its topics
 * (panel, December 2026). Nothing yet: two chips, side by side.
 */
export function NoteEnd({ note, body, peek, children }: { note: Pick<Note, "id" | "anchors">; body: string; peek: boolean; /** The verses (references-overview.tsx). */ children: ReactNode }) {
  const { t } = useTranslation();
  const { tags, failed, retry, add, remove } = useNoteTags(note.id);
  const bare = !tags.length && !failed && overviewRows(body, note.anchors).length === 0;
  return (
    // One shape whatever is there: the list and a topic being typed keep their state
    <div data-tour="note-refs" className={cn("note-edge flex flex-wrap items-start gap-x-2", bare ? "gap-y-2" : "gap-y-[32px]", peek && "gap-y-0 px-[calc(var(--note-edge)-12px)]")}>
      {children}
      <section aria-label={t("noteEditor.topics")} className={cn("min-w-0", !bare && "w-full", peek && "hidden")}>
        <h3 tabIndex={-1} data-note-end-heading="" className={cn("label font-sans outline-none", tags.length ? "pb-[10px]" : "sr-only")}>
          {t("noteEditor.topics")}
        </h3>
        <TagChips tags={tags} onAdd={(name) => void add(name)} onRemove={remove} />
        {/* A failed load isn't "no topics" */}
        <LoadError failed={failed} message={t("note.topicsLoadFailed")} onRetry={retry} className="mt-1" />
      </section>
    </div>
  );
}
