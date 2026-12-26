import type { Annotation, Highlight, Translation } from "@biblestdy/shared";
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
 * An annotation, a highlight, or both on the same words, into a note as a strip
 * torn out of the Bible page (docs/open-note-spec.md): a copy, with the words,
 * the mark and the colour as they are now. Nothing in the Bible is touched. Undo takes the strip out again, if
 * nothing was written in the note since.
 */
export type AddClipping = {
  annotation?: Annotation | null;
  /** What the annotation says now, saved or not. */
  text?: string;
  highlight?: Highlight | null;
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

export async function addClipping(add: AddClipping): Promise<void> {
  const id = (add.annotation ?? add.highlight)?.id;
  if (!id || under.has(id)) return;
  under.add(id);
  try {
    await run(add);
  } catch (e) {
    console.error("[clipping]", e);
    if (!(e instanceof ApiError && e.status === 401)) postNotice("page", { kind: "error", message: i18n.t(`addVerse.${wordFor(add)}Failed`) }); // 401: off to sign-in
  } finally {
    under.delete(id);
  }
}

/** What the messages call it: with words of one's own an annotation. */
const wordFor = ({ annotation, highlight, text = annotation?.text ?? "" }: AddClipping) => (highlight && !text ? "highlight" : "annotation");

async function run(add: AddClipping) {
  const { annotation, highlight, text = annotation?.text, to, onOpen } = add;
  // As it was written: a page can show it on another translation's verses
  const lists = queryClient.getQueriesData<Annotation[]>({ queryKey: ["annotations"] });
  const pen = annotation && (marginDraft(annotation.id) ?? lists.flatMap(([, list]) => list ?? []).find((r) => r.id === annotation.id) ?? annotation);
  const row = pen ?? highlight!;
  // An annotation from another translation counts its words there
  const lit = pen && highlight && highlight.translationId === pen.translationId && highlight.book === pen.book && highlight.chapter === pen.chapter ? highlight : null;
  const all = await queryClient.fetchQuery({ queryKey: ["translations"], queryFn: () => api<Translation[]>("/api/translations"), staleTime: Infinity });
  const abbr = all.find((x) => x.id === row.translationId)?.abbreviation ?? "";
  const chip = await clippingChip(pen ? { ...pen, text: text ?? null } : highlight!, anchorReferenceLabel(row, bookLocale(i18n.language)), abbr, lit);
  const put = to ? await intoNote(to, chip, row) : await newNoteWith(chip.markdown);
  if (!put) return void postNotice("page", { kind: "info", message: i18n.t("addVerse.gone"), ms: undoMs() });

  const note = "there" in put ? put.there : put.note;
  const title = to ? noteTitle(note, i18n.t("note.untitled")) : i18n.t("addVerse.newNote");
  if (!to) {
    onOpen(note.id);
    for (let i = 0; i < 30 && !liveNote(note.id); i++) await new Promise((r) => setTimeout(r, 50)); // its own line says it
  }
  if ("there" in put) say("There");
  else say(put.kept ? "Kept" : "Added", () => undo(put));

  function say(key: string, back?: () => unknown) {
    postIt(`addVerse.${wordFor(add)}${key}`, back);
  }
  function postIt(key: string, back?: () => unknown) {
    // The note you are working in answers itself (its bar, its own line)
    const live = !!liveNote(note.id);
    postNotice(live || peekOpenNote()?.id === note.id ? "note" : "page", {
      kind: back ? "undo" : "info",
      message: i18n.t(key, { title }),
      ms: undoMs(),
      ...(!live && { lead: { label: i18n.t("addVerse.open"), run: () => onOpen(note.id) } }),
      ...(back && { action: { label: i18n.t("notice.undo"), run: back } }),
    });
  }
  async function undo(put: Placed): Promise<void> {
    try {
      if ((await put.back()) === "changed") postIt("addVerse.changed");
    } catch (e) {
      console.error("[undo]", e);
      postNotice("page", { kind: "error", message: i18n.t("notice.undoFailed"), action: { label: i18n.t("notice.retry"), run: () => undo(put) } });
    }
  }
}
