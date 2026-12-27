import { useSyncExternalStore } from "react";
import { lazyModule } from "~/lib/lazy-module";
import type { Note } from "@biblestdy/shared";
import type { NoteText } from "./note-sync";
import type { Chip } from "./verse-chip";
import { draftUser, onDraftUser, readDraft } from "~/lib/note-drafts";
import { queryClient } from "~/lib/query";
import { memory } from "../tabs/use-tab-spot";
import { ALL_NOTES, discardNote, freshNotes, isUntouched } from "./use-notes";

/**
 * The note you are working in (docs/open-note-spec.md): one at a time, from when
 * it is opened or begun until it is closed or another is. It outlives chapters,
 * tabs and a restart, kept per person on this device. On a phone the bar over
 * the tabs says which it is; on a desktop it stands beside the text.
 */
export type OpenNote = {
  id: string;
  title: string;
  /** Begun here and not written in yet (use-notes' freshNotes: the text it began
   * with): closed like that, it goes. */
  fresh?: string;
};

/** Its bar over the tabs: only fetched where a note is open. */
export const noteBar = lazyModule(() => import("./note-bar"));

const PREFIX = "openNote:";
const listeners = new Set<() => void>();
let open: OpenNote | null | undefined;
let of: string | null = null;

/** Someone signed in or out: theirs. */
function changed() {
  open = undefined;
  listeners.forEach((l) => l());
}
onDraftUser(changed);

export function peekOpenNote(): OpenNote | null {
  const user = draftUser();
  if (open !== undefined && of === user) return open;
  of = user;
  open = null;
  try {
    const kept = user ? (JSON.parse(localStorage.getItem(PREFIX + user) ?? "null") as OpenNote | null) : null;
    if (typeof kept?.id === "string" && typeof kept.title === "string") open = kept;
  } catch {
    // Blocked or not ours: none
  }
  if (typeof open?.fresh === "string") freshNotes.set(open.id, open.fresh);
  return open;
}

function put(next: OpenNote | null) {
  open = next;
  of = draftUser();
  try {
    if (of && next) localStorage.setItem(PREFIX + of, JSON.stringify(next));
    else if (of) localStorage.removeItem(PREFIX + of);
  } catch {
    // Blocked: it lasts the session
  }
  listeners.forEach((l) => l());
}

export function useOpenNote(): OpenNote | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    peekOpenNote,
    () => null,
  );
}

/** This one is open now (or its title was changed). The one before, if it was
 * begun and left empty, goes. */
export function openTheNote({ id, title }: { id: string; title: string }) {
  const before = peekOpenNote();
  const fresh = freshNotes.get(id);
  if (before?.id === id && before.title === title && before.fresh === fresh) return;
  put({ id, title, ...(fresh !== undefined && { fresh }) });
  if (before && before.id !== id) dropUntouched(before.id);
}

/** Closed (`id`: only if it is that one). */
export function closeTheNote(id?: string) {
  const before = peekOpenNote();
  if (!before || (id && before.id !== id)) return;
  places.delete(before.id);
  put(null);
  // The Notes tab was left on it: it comes back to the list
  const [path, list] = memory.href("notes")?.split("?") ?? [];
  if (path === `/notes/${before.id}`) memory.visit("notes", list ? `/notes?${list}` : "/notes");
  dropUntouched(before.id);
}

/** A phone was asked for a page for it, by this tab (paper/asked.ts). */
function waits(id: string): boolean {
  try {
    return !!sessionStorage.getItem("paper.asked")?.includes(id);
  } catch {
    return false;
  }
}

/** A note begun here and never written in: gone without a word. */
export function dropUntouched(id: string) {
  if (!freshNotes.has(id) || waits(id)) return;
  const note = readDraft(id) ?? queryClient.getQueryData<Note[]>(ALL_NOTES)?.find((n) => n.id === id);
  if (note && isUntouched({ id, title: note.title, body: note.body })) void discardNote(queryClient, id, note.body);
}

/** Where a note's page stood when it was left for the text. For this session. */
const places = new Map<string, number>();
export const leftAt = (id: string, top: number) => void places.set(id, top);
export const stoodAt = (id: string): number | null => places.get(id) ?? null;

/* A note just made: its caret is asked for, once. "Back to note": only to see
 * where its writer stopped (`quiet`): no focus, so no keyboard over the note */
type Asked = { id: string | null; keyboard: () => void; quiet?: true };
let asked: Asked | null = null;

/** On the way back to a note, to read it: where it was left comes into view. */
export function askSight(id: string): void {
  asked?.keyboard();
  asked = { id, keyboard: () => {}, quiet: true };
}

/** On the way to a note to write in it: its caret stands where it was left.
 * Inside the tap: iOS keeps the keyboard up for a field focused later only if one
 * was focused in the gesture, so this holds it until the note's text is there.
 * Then say which note (null: none after all). */
export function askCaret(): (id: string | null) => void {
  asked?.keyboard();
  const field = document.createElement("input");
  field.setAttribute("aria-hidden", "true");
  field.tabIndex = -1;
  field.style.cssText = "position:fixed;top:40%;left:0;width:1px;height:1px;opacity:0;border:0;padding:0;font-size:16px";
  const letGo = () => {
    window.clearTimeout(late);
    field.remove();
  };
  const late = window.setTimeout(letGo, 4000);
  if (window.matchMedia("(pointer: coarse)").matches) {
    document.body.append(field);
    field.focus({ preventScroll: true });
  }
  const mine: Asked = (asked = { id: null, keyboard: letGo });
  return (id) => {
    mine.id = id;
    if (!id) letGo();
  };
}
/** The note is there: whether its caret was asked for. Then focus it (`quiet`:
 * only show its place), and call `keyboard`. */
export function takeCaret(id: string): Asked | null {
  if (!asked || asked.id !== id) return null;
  const mine = asked;
  asked = null;
  return mine;
}

/** Whether this note's caret was asked for, and is still to come. */
export const caretAskedFor = (id: string) => asked?.id === id && !asked.quiet;

/** The reader on screen lays the note over its text; false where it can't (its
 * list isn't here yet): then the note's own page is the way. */
type Show = (id: string) => boolean;
let shows: Show | null = null;
export const showNote: Show = (id) => shows?.(id) ?? false;
export function showsNotes(show: Show): () => void {
  shows = show;
  return () => {
    if (shows === show) shows = null;
  };
}

/** The open note's text on screen, for whoever puts something in it. */
export interface LiveNote {
  id: string;
  text(): NoteText;
  /** The verse where the caret last stood, without taking the focus: the text
   * before and after, and a way back while nothing else was written. "there":
   * that verse was the last thing put in. */
  add(chip: Chip): { before: string; after: string; undo: () => boolean } | "there";
  put(body: string): void;
  /** Its caret was asked for while it was on screen already. */
  takeCaret(): void;
}
let live: LiveNote | null = null;
export const liveNote = (id: string) => (live?.id === id ? live : null);
export function noteIsLive(note: LiveNote): () => void {
  live = note;
  return () => {
    if (live === note) live = null;
  };
}
