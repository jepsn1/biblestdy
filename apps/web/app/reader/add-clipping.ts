import type { Annotation, Translation } from "@biblestdy/shared";
import { bookLocale } from "~/lib/book-name";
import i18n from "~/lib/i18n";
import { marginDraft } from "~/lib/margin-drafts";
import { postNotice, undoMs } from "~/lib/notices";
import { api, ApiError, queryClient } from "~/lib/query";
import "../locales/add-verse";
import { noteTitle } from "../notes/note-title";
import { intoNote, newNoteWith, type Placed } from "./add-verse";
import { anchorReferenceLabel } from "./copy-attribution";
import { versification } from "./localizer";
import { noteEditor } from "./note-editor-loader";
import { liveNote, peekOpenNote } from "./open-note";
import { clippingChip } from "./verse-chip";

/**
 * An annotation into a note, as a strip torn out of the Bible page
 * (docs/open-note-spec.md): a copy, with its words and its mark as they are now.
 * The annotation itself is not touched. Undo takes the strip out again, if
 * nothing was written in the note since.
 */
export type AddAnnotation = {
  annotation: Annotation;
  /** What it says now, saved or not. */
  text: string;
  /** null: a new one, which is opened. */
  to: string | null;
  onOpen: (noteId: string) => void;
};

/** What it needs beside this, while there is a network. */
export function getReady() {
  noteEditor.preload();
  versification.preload();
}

/** Asked for twice (a double tap): once. */
const under = new Set<string>();

export async function addAnnotation(add: AddAnnotation): Promise<void> {
  const { id } = add.annotation;
  if (under.has(id)) return;
  under.add(id);
  try {
    await run(add);
  } catch (e) {
    console.error("[annotation]", e);
    if (!(e instanceof ApiError && e.status === 401)) postNotice("page", { kind: "error", message: i18n.t("addVerse.annotationFailed") }); // 401: off to sign-in
  } finally {
    under.delete(id);
  }
}

async function run({ annotation, text, to, onOpen }: AddAnnotation) {
  // As it was written: a page can show it on another translation's verses
  const lists = queryClient.getQueriesData<Annotation[]>({ queryKey: ["annotations"] });
  const row = marginDraft(annotation.id) ?? lists.flatMap(([, list]) => list ?? []).find((r) => r.id === annotation.id) ?? annotation;
  const all = await queryClient.fetchQuery({ queryKey: ["translations"], queryFn: () => api<Translation[]>("/api/translations"), staleTime: Infinity });
  const abbr = all.find((x) => x.id === row.translationId)?.abbreviation ?? "";
  const chip = await clippingChip({ ...row, text }, anchorReferenceLabel(row, bookLocale(i18n.language)), abbr);
  const put = to ? await intoNote(to, chip, row) : await newNoteWith(chip.markdown);
  if (!put) return void postNotice("page", { kind: "info", message: i18n.t("addVerse.gone"), ms: undoMs() });

  const note = "there" in put ? put.there : put.note;
  const title = to ? noteTitle(note, i18n.t("note.untitled")) : i18n.t("addVerse.newNote");
  if (!to) {
    onOpen(note.id);
    for (let i = 0; i < 30 && !liveNote(note.id); i++) await new Promise((r) => setTimeout(r, 50)); // its own line says it
  }
  if ("there" in put) say("annotationThere");
  else say(put.kept ? "annotationKept" : "annotationAdded", () => undo(put));

  function say(key: string, back?: () => unknown) {
    // The note you are working in answers itself (its bar, its own line)
    const live = !!liveNote(note.id);
    postNotice(live || peekOpenNote()?.id === note.id ? "note" : "page", {
      kind: back ? "undo" : "info",
      message: i18n.t(`addVerse.${key}`, { title }),
      ms: undoMs(),
      ...(!live && { lead: { label: i18n.t("addVerse.open"), run: () => onOpen(note.id) } }),
      ...(back && { action: { label: i18n.t("notice.undo"), run: back } }),
    });
  }
  async function undo(put: Placed): Promise<void> {
    try {
      if ((await put.back()) === "changed") say("changed");
    } catch (e) {
      console.error("[undo]", e);
      postNotice("page", { kind: "error", message: i18n.t("notice.undoFailed"), action: { label: i18n.t("notice.retry"), run: () => undo(put) } });
    }
  }
}
