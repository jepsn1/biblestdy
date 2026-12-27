import { onDraftUser } from "~/lib/note-drafts";
import type { MarkedPlace } from "./contracts";

/**
 * The notes this tab asked a phone to scan pages for: which, when, and after
 * which paragraph the text goes. For this tab only (sessionStorage), so the
 * page goes in by itself here and nowhere else. No words of the note.
 * open-note.ts reads the key itself: a blank note that waits is not thrown away.
 */
export interface Asked {
  /** The request's, and its reading's. */
  id: string;
  noteId: string;
  /** This computer's clock. */
  askedAt: number;
  place: MarkedPlace | null;
  /** The note the page was in already, and was hard to read. */
  replaces?: string;
}

const KEY = "paper.asked";

function read(): Asked[] {
  try {
    const list = JSON.parse(sessionStorage.getItem(KEY) ?? "[]") as unknown;
    return Array.isArray(list) ? (list as Asked[]).filter((a) => typeof a?.id === "string" && typeof a.noteId === "string") : [];
  } catch {
    return [];
  }
}

let list = read();
// Signed out, or someone else: what was kept went with the drafts
onDraftUser(() => void (list = read()));

function keep(next: Asked[]) {
  list = next;
  try {
    if (next.length) sessionStorage.setItem(KEY, JSON.stringify(next));
    else sessionStorage.removeItem(KEY);
  } catch {
    // Blocked: it lasts until a reload; then the page is offered instead
  }
}

export const askedHere = (): readonly Asked[] => list;
export const askedById = (id: string) => list.find((a) => a.id === id);
export const askedFor = (noteId: string) => list.find((a) => a.noteId === noteId);
/** One per note: asking again takes the place of the last. */
export const keepAsked = (a: Asked) => keep([...list.filter((x) => x.noteId !== a.noteId), a]);
export const patchAsked = (id: string, change: Partial<Asked>) => list.some((a) => a.id === id) && keep(list.map((a) => (a.id === id ? { ...a, ...change } : a)));
export const dropAsked = (id: string) => keep(list.filter((a) => a.id !== id));

/** The open note's editor, asked in the click itself: where the text will go. */
const markers = new Map<string, () => MarkedPlace | null>();
export function marksPlaces(noteId: string, mark: () => MarkedPlace | null): () => void {
  markers.set(noteId, mark);
  return () => {
    if (markers.get(noteId) === mark) markers.delete(noteId);
  };
}
export const markPlace = (noteId: string) => markers.get(noteId)?.() ?? null;

/** Which tab is putting a page in, for the others: a tab that dies in between
 * leaves its claim, and the page is offered instead. */
const CLAIMS = "paper.claims";
const MAX = 20;
/** This load of the page: a duplicated tab copies its sessionStorage. */
const me = Math.random().toString(36).slice(2);

function claims(): [id: string, by: string][] {
  try {
    const kept = JSON.parse(localStorage.getItem(CLAIMS) ?? "[]") as unknown;
    return Array.isArray(kept) ? (kept as [string, string][]).filter(Array.isArray) : [];
  } catch {
    return [];
  }
}
function setClaim(id: string, by: string | null) {
  const next = [...claims().filter(([x]) => x !== id), ...(by ? [[id, by] as [string, string]] : [])];
  try {
    if (next.length) localStorage.setItem(CLAIMS, JSON.stringify(next.slice(-MAX)));
    else localStorage.removeItem(CLAIMS);
  } catch {
    // Blocked: the lock is left to keep them apart
  }
}
export const claimOf = (id: string) => ({
  others: () => claims().some(([x, by]) => x === id && by !== me),
  take: () => setClaim(id, me),
  drop: () => setClaim(id, null),
});
