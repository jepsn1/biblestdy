import type { Note } from "@biblestdy/shared";
import { Check } from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { lazyModule, preloadWhenIdle, useLazyModule } from "~/lib/lazy-module";
import { cn } from "~/lib/utils";
import "../locales/note-editor";
import "../locales/notes-home";
import type { BookPickerProps } from "../notes/book-picker";
import { LoadError } from "./marks-load-error";
import { TagChips } from "./tag-chips";
import { useNoteTags } from "./use-tags";

/**
 * What stands around an open note's text besides the text: a chunk of its
 * own, fetched with the note, so it costs the reader's first paint nothing.
 */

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

/** Its chunk: Dialog, Drawer, the books. */
const picker = lazyModule(() => import("../notes/book-picker"));
export function BookPicker(props: BookPickerProps) {
  useEffect(() => preloadWhenIdle(picker), []);
  const { value } = useLazyModule(picker, props.open);
  return value ? <value.BookPicker {...props} /> : null;
}

/**
 * The end of an open note, in its own scroll: the line its verses are behind,
 * then its topics, when it has any or one is being added.
 */
export function NoteEnd({
  note,
  addingTopic,
  onAddingTopic,
  children,
}: {
  note: Pick<Note, "id">;
  /** Asked for in the note's menu. */
  addingTopic: boolean;
  onAddingTopic: (on: boolean) => void;
  /** The verses (references-overview.tsx). */
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const { tags, failed, retry, add, remove } = useNoteTags(note.id);
  return (
    <div data-tour="note-refs" className="note-edge flex flex-col gap-3">
      {children}
      <TagChips tags={tags} label={t("noteEditor.topics")} adding={addingTopic} onAdding={onAddingTopic} onAdd={(name) => void add(name)} onRemove={remove} />
      {/* A failed load isn't "no topics" */}
      <LoadError failed={failed} message={t("noteEditor.topicsLoadFailed")} onRetry={retry} />
    </div>
  );
}
