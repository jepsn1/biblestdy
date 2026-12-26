import type { Annotation, Translation } from "@biblestdy/shared";
import { dropAnnotation, listsWith, putAnnotation } from "~/lib/annotation-lists";
import { bookLocale } from "~/lib/book-name";
import i18n from "~/lib/i18n";
import { dropMarginDraft, keepMarginDraft, marginDraft, sendMarginDraft } from "~/lib/margin-drafts";
import { postNotice, undoMs } from "~/lib/notices";
import { api, ApiError, queryClient } from "~/lib/query";
import "../locales/add-verse";
import { noteTitle } from "../notes/note-title";
import { intoNote, newNoteWith, type Placed, type TakenBack } from "./add-verse";
import { anchorReferenceLabel } from "./copy-attribution";
import { versification } from "./localizer";
import { noteEditor } from "./note-editor-loader";
import { liveNote, peekOpenNote } from "./open-note";
import { verseChip, withWords } from "./verse-chip";

/**
 * An annotation that has grown into a note (docs/open-note-spec.md): its verse
 * and its words go into the note, and then it goes from the text. In that order,
 * and the second only once the first is saved, or kept on this device: when
 * something fails there are two copies, never none.
 *
 * A pen mark somebody chose stays on the words, as when the text is emptied; a
 * mark that only came with the writing goes with it, to Recently deleted.
 */
export type Move = {
  id: string;
  /** What it says now. Typed and not saved: saved first, by its editor. */
  text: string;
  /** null: a new one, which is opened. */
  to: string | null;
  onOpen: (noteId: string) => void;
};

const rows = () => queryClient.getQueriesData<Annotation[]>({ queryKey: ["annotations"] }).flatMap(([, list]) => list ?? []);

/** Asked for twice (a double tap): once. */
const moving = new Set<string>();
/** In a note already, but not gone from the text: not put in again. */
const left = new Map<string, { to: string | null; text: string; put: Placed }>();

/** What a move needs beside this. */
export function getReady() {
  noteEditor.preload();
  versification.preload();
}

export async function moveAnnotation(move: Move): Promise<void> {
  if (moving.has(move.id)) return;
  moving.add(move.id);
  try {
    await run(move);
  } catch (e) {
    console.error("[annotation]", e);
    if (!(e instanceof ApiError && e.status === 401)) postNotice("page", { kind: "error", message: i18n.t("addVerse.moveFailed") }); // 401: off to sign-in
  } finally {
    moving.delete(move.id);
  }
}

async function run({ id, text, to, onOpen }: Move) {
  const unsaved = marginDraft(id);
  // As it was written: a page can show it on another translation's verses
  const found = unsaved ?? rows().find((r) => r.id === id);
  if (!found) return;
  const row: Annotation = { ...found, text };
  const before = left.get(id);
  const again = before && to === before.to && text === before.text && (await before.put.still());
  const put = again ? before.put : await place(row, to);
  if (!put) return void postNotice("page", { kind: "info", message: i18n.t("addVerse.gone"), ms: undoMs() });
  left.set(id, { to, text, put });

  const title = to ? noteTitle(put.note, i18n.t("note.untitled")) : i18n.t("addVerse.newNote");
  /** The note you are working in answers itself (its bar, its own line). */
  const where = () => (liveNote(put.id) || peekOpenNote()?.id === put.id ? "note" : "page");
  const open = { label: i18n.t("addVerse.open"), run: () => onOpen(put.id) };
  await finish();

  async function finish(): Promise<void> {
    let gone: Gone;
    try {
      gone = await takeAway(row, unsaved ? !!unsaved.known : true);
    } catch (e) {
      console.error("[annotation]", e);
      if (e instanceof ApiError && e.status === 401) return;
      postNotice(where(), { kind: "error", message: i18n.t("addVerse.stays", { title }), lead: open, action: { label: i18n.t("notice.retry"), run: finish } });
      return;
    }
    left.delete(id);
    if (!to) {
      onOpen(put!.id);
      for (let i = 0; i < 30 && !liveNote(put!.id); i++) await new Promise((r) => setTimeout(r, 50)); // its own line says it
    }
    say(put!.kept ? "movedKept" : "moved", () => undo(gone));
  }

  function say(key: string, back?: () => unknown) {
    postNotice(where(), {
      kind: back ? "undo" : "info",
      message: i18n.t(`addVerse.${key}`, { title }),
      ms: undoMs(),
      ...(!liveNote(put!.id) && { lead: open }),
      ...(back && { action: { label: i18n.t("notice.undo"), run: back } }),
    });
  }

  /** Back in the text first; then out of the note, if nothing was written there
   * since. */
  async function undo(gone: Gone): Promise<void> {
    let noted: TakenBack;
    try {
      await gone.back();
      noted = await put!.back();
    } catch (e) {
      console.error("[undo]", e);
      return void postNotice(where(), { kind: "error", message: i18n.t("notice.undoFailed"), action: { label: i18n.t("notice.retry"), run: () => undo(gone) } });
    }
    if (noted === "changed") say("changedBack");
  }
}

async function place(row: Annotation, to: string | null): Promise<Placed | null> {
  const all = await queryClient.fetchQuery({ queryKey: ["translations"], queryFn: () => api<Translation[]>("/api/translations"), staleTime: Infinity });
  const abbr = all.find((t) => t.id === row.translationId)?.abbreviation ?? "";
  const label = anchorReferenceLabel(row, bookLocale(i18n.language));
  const chip = withWords(await verseChip(row, label, abbr), label, row.text ?? "", !to);
  return to ? intoNote(to, chip, row) : newNoteWith(chip.markdown);
}

type Gone = { back: () => Promise<unknown> };

/** The annotation from the text. `known`: the server has it. Rejects when it is
 * still there. */
async function takeAway(row: Annotation, known: boolean): Promise<Gone> {
  let ids = new Set(rows().map((r) => r.id));
  // Another translation's chapter shows it too: back there as well
  const lists = listsWith(row.id);
  // A save under way would bring it back
  await sendMarginDraft(row.id).catch(() => undefined);
  // …as a new one, where it had been deleted elsewhere
  const madeAnew = () => rows().find((r) => !ids.has(r.id) && r.id !== row.id && r.text === row.text && r.startVerse === row.startVerse);
  const id = madeAnew()?.id ?? row.id;
  if (id !== row.id) dropAnnotation(row.id);
  row = { ...row, id };
  const draft = marginDraft(id);
  known = draft ? !!draft.known : known || rows().some((r) => r.id === id);
  const keptMark = !!row.mark;
  const showAgain = (a: Annotation) => lists.forEach((key) => putAnnotation(a, key));
  const write = async (known: boolean, text = row.text) => {
    ids = new Set(rows().map((r) => r.id));
    keepMarginDraft({ ...row, text }, known);
    await sendMarginDraft(id).catch(() => undefined); // it is here, and is tried again
    const saved = rows().find((r) => r.id === id) ?? madeAnew();
    if (saved) showAgain(saved);
  };
  if (!known) {
    // Never sent. The try whose answer was lost may have made it
    if (keptMark) await write(false, null);
    else {
      dropMarginDraft(id);
      await api(`/api/annotations/${id}`, { method: "DELETE" }).catch(() => undefined);
    }
    return { back: () => write(false) };
  }
  try {
    if (keptMark) putAnnotation(await api<Annotation>(`/api/annotations/${id}`, { method: "PATCH", body: JSON.stringify({ text: null }) }));
    else await api(`/api/annotations/${id}`, { method: "DELETE" });
  } catch (e) {
    if (!(e instanceof ApiError && e.status === 404)) throw e; // 404: deleted elsewhere
    dropAnnotation(id);
  }
  if (!keptMark) dropAnnotation(id);
  dropMarginDraft(id);
  void queryClient.invalidateQueries({ queryKey: ["trash"] });
  return {
    async back() {
      if (keptMark) return write(true);
      try {
        const there = await api<Annotation>(`/api/annotations/${id}/restore`, { method: "POST" });
        putAnnotation(there);
        showAgain(there);
        if (there.text !== row.text) await write(true);
      } catch (e) {
        if (!(e instanceof ApiError && e.status === 404)) throw e;
        await write(true); // gone for good: written again
      }
      void queryClient.invalidateQueries({ queryKey: ["trash"] });
    },
  };
}
