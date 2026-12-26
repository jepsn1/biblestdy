import { formatScriptureHref, parseScriptureHref, scriptureLinks, type Anchor, type Note } from "@biblestdy/shared";
import i18n from "~/lib/i18n";
import "../locales/add-verse";
import { clearDraft, draftDecision, readDraft, writeDraft, type NoteDraft } from "~/lib/note-drafts";
import { postNotice, undoMs, type Place } from "~/lib/notices";
import { api, ApiError, queryClient } from "~/lib/query";
import { noteEditor } from "./note-editor-loader";
import { keepPlace, readPlace, type NotePlace } from "./note-place";
import { NoteChanged, type NoteText } from "./note-sync";
import { closeTheNote, liveNote } from "./open-note";
import { verseChip, type Chip } from "./verse-chip";
import { ALL_NOTES, freshNotes, heardNote, putNote, sendEdit } from "./use-notes";

/**
 * A verse marked in the text into a note (docs/open-note-spec.md 3–4). The note
 * on screen takes it in its own editor. Any other is written here, by the same
 * editor without a screen, where its writer stopped.
 *
 * No words can be lost: it starts from what is unsaved on this device, the new
 * text is kept here (note-drafts) before it is sent, and it is sent on top of the
 * version it was written on. If the note was changed elsewhere meanwhile the
 * verse goes into that text instead; and where there were unsaved words too, into
 * both, for the note to ask about when it is opened, as always.
 */
const find = (id: string) => queryClient.getQueryData<Note[]>(ALL_NOTES)?.find((n) => n.id === id);
async function noteOf(id: string): Promise<Note | null> {
  return find(id) ?? (await queryClient.fetchQuery({ queryKey: ALL_NOTES, queryFn: () => api<Note[]>("/api/notes") })).find((n) => n.id === id) ?? null;
}

/** What a note says here: with the words not saved yet. `offered`: such words
 * for a version that isn't the note's any more. */
function textOf(note: Note): { text: NoteText; offered: NoteDraft | null } {
  const draft = readDraft(note.id);
  const decision = draftDecision(note, draft);
  if (decision === "restore" && draft) return { text: { title: draft.title, body: draft.body }, offered: null };
  return { text: { title: note.title, body: note.body }, offered: decision === "offer" ? draft : null };
}

const same = (a: NoteText, b: NoteText) => a.title === b.title && a.body === b.body;

export type Written = { before: string; after: string; kept: boolean };

/** Changes a note's text that isn't on screen. `change` gives the new body, null
 * for none. `local`: it is safe here, and on its way. */
export async function writeInto(
  note: Note,
  change: (body: string) => Promise<string | null>,
  { send, local }: { send: (id: string, text: NoteText & { baseUpdatedAt: string }) => Promise<Note>; local?: (w: Written) => void },
): Promise<Written | null> {
  const { id } = note;
  let told = false;
  let drafted = false;
  for (let tries = 1; ; tries++) {
    const { text, offered } = textOf(note);
    const body = await change(text.body);
    if (body === null) return null;
    const written = { before: text.body, after: body, kept: false };
    const keep = () => writeDraft(id, { title: text.title, body, base: note.updatedAt });
    if (!offered) keep();
    else if (!drafted) {
      const own = await change(offered.body);
      if (own !== null) writeDraft(id, { title: offered.title, body: own, base: offered.base });
    }
    if (!told) local?.(written);
    told = true;
    try {
      await send(id, { title: text.title, body, baseUpdatedAt: note.updatedAt });
      if (!offered && readDraft(id)?.body === body) clearDraft(id);
      return written;
    } catch (e) {
      if (e instanceof NoteChanged && tries < 5) {
        // Only the verse was new here, or a save of these very words came first
        if (same(e.note, text) || same(note, text)) clearDraft(id);
        else drafted = true;
        note = e.note;
        continue;
      }
      if (e instanceof ApiError && e.status >= 400 && e.status < 500) {
        // Refused as it is (too long): without the verse, as it was. Signed out
        // or deleted: kept, for when it can be sent
        if (e.status === 400 && !offered) {
          if (same(note, text)) clearDraft(id);
          else writeDraft(id, { ...text, base: note.updatedAt });
        }
        throw e;
      }
      if (!offered) keep(); // a save that landed meanwhile may have cleared it
      return { ...written, kept: true };
    }
  }
}

const send = (id: string, text: NoteText & { baseUpdatedAt: string }) => sendEdit(id, text, undefined, (n) => heardNote(queryClient, n));

/** Its icon stands in the text at once: the note with the verse among its
 * references, until the server's own list is here. */
function showIcon(note: Note, chip: Chip, { translationId, book, chapter }: Anchor) {
  const ref = parseScriptureHref(chip.href);
  if (!ref || note.refs?.some((r) => formatScriptureHref(r) === chip.href)) return;
  const shown: Note = { ...note, refs: [...(note.refs ?? []), { ...ref, id: `new:${chip.href}`, origin: "inline", position: note.refs?.length ?? 0 }] };
  for (const key of [ALL_NOTES, ["notes", translationId, book, chapter]])
    if (queryClient.getQueryState(key)?.status === "success") queryClient.setQueryData<Note[]>(key, (list = []) => putNote(list, shown, "last"));
}
/** Taken back: as the server has it. */
const relist = () => void queryClient.invalidateQueries({ queryKey: ["notes"] });

/** One at a time per note, in the order asked. */
const turns = new Map<string, Promise<unknown>>();
function inTurn<T>(id: string, job: () => Promise<T>): Promise<T> {
  const next = (turns.get(id) ?? Promise.resolve()).then(job, job);
  turns.set(id, next.catch(() => undefined));
  return next;
}

/** What was kept here is sent: the connection is back, or the app was opened. */
export function sendKept(id: string): Promise<unknown> {
  return inTurn(id, async () => {
    const note = !liveNote(id) && readDraft(id) ? await noteOf(id) : null;
    if (!note || draftDecision(note, readDraft(id)) !== "restore") return;
    const written = await writeInto(note, async (body) => body, { send });
    if (written?.kept) whenBack(id);
  }).catch((e: unknown) => console.error("[note]", e));
}
const whenBack = (id: string) => window.addEventListener("online", () => void sendKept(id), { once: true });

const canonical = (href: string) => {
  const ref = parseScriptureHref(href);
  return (ref && formatScriptureHref(ref)) ?? href;
};

export type AddVerse = {
  noteId: string;
  anchor: Anchor;
  /** "John 3:16", as the reader reads it. */
  label: string;
  /** The reading translation's abbreviation (its verse numbers). */
  translation: string;
  /** Picked from the list: the answer names the note and leads to it. */
  title?: string;
  onOpen: (id: string) => void;
};

export function addVerse({ noteId, anchor, label: ref, translation, title, onOpen }: AddVerse): Promise<void> {
  const picked = title !== undefined;
  const place: Place = picked ? "page" : "note";
  const open = { label: i18n.t("addVerse.open"), run: () => onOpen(noteId) };
  const say = (key: string, kind: "undo" | "info" | "error" = "info", undo?: () => unknown) =>
    postNotice(place, {
      kind,
      message: i18n.t(`addVerse.${key}`, { ref, title }),
      ...(kind !== "error" && { ms: undoMs() }),
      ...(undo && { action: { label: i18n.t("notice.undo"), run: undo } }),
      ...(picked && kind !== "error" && { lead: open }),
    });
  const changed = () => void postNotice(place, { kind: "info", message: i18n.t("addVerse.changed"), ms: undoMs(), action: open });

  return inTurn(noteId, async () => {
    const chip = await verseChip(anchor, ref, translation);
    if (!chip) return void say("failed", "error");
    const cites = (body: string) => scriptureLinks(body).some((l) => canonical(l.href) === chip.href);
    const live = liveNote(noteId);
    if (live) {
      if (picked && cites(live.text().body)) return void say("thereIn");
      const added = live.add(chip);
      if (added === "there") return void say(picked ? "thereIn" : "there");
      freshNotes.delete(noteId);
      const known = find(noteId);
      if (known) showIcon(known, chip, anchor);
      const undo = () => added.undo() || takeBack(added, null);
      return void say(picked ? "addedTo" : "added", "undo", undo);
    }
    const note = await noteOf(noteId);
    if (!note) return gone();
    const from = readPlace(noteId);
    let to: NotePlace | null = null;
    const { verseInto } = await noteEditor.load();
    const written = await writeInto(
      note,
      async (body) => {
        if (picked && cites(body)) return null;
        const done = await verseInto(body, from, chip);
        to = done?.place ?? null;
        return done?.body ?? null;
      },
      { send, local: (w) => told(w) },
    );
    if (!written) return void say(picked ? "thereIn" : "there");
    if (written.kept) {
      told(written, "kept");
      whenBack(noteId);
    }
    function told(w: Written, key = picked ? "addedTo" : "added") {
      freshNotes.delete(noteId);
      showIcon(find(noteId) ?? note!, chip!, anchor);
      keepPlace(noteId, to);
      say(key, "undo", () => takeBack(w, from));
    }
  }).catch((e: unknown) => {
    relist(); // no icon for what isn't there
    if (e instanceof ApiError && e.status === 404) return gone();
    console.error("[note]", e);
    if (!(e instanceof ApiError && e.status === 401)) say("failed", "error"); // 401: off to sign-in
  });

  function gone() {
    closeTheNote(noteId);
    postNotice("page", { kind: "info", message: i18n.t("addVerse.gone"), ms: undoMs() });
  }

  /** The text as it was, if nothing was written since. */
  function takeBack({ before, after }: Pick<Written, "before" | "after">, from: NotePlace | null) {
    return inTurn(noteId, async () => {
      const live = liveNote(noteId);
      if (live) return live.text().body === after ? live.put(before) : changed();
      const note = await noteOf(noteId);
      if (!note) return gone();
      const written = await writeInto(note, async (body) => (body === after ? before : null), { send });
      if (!written) return changed();
      keepPlace(noteId, from);
      relist();
      if (written.kept) whenBack(noteId);
    });
  }
}
