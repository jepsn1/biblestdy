import { askedById } from "./asked";

/**
 * What the paper sheet tells the note it leads to. Small and without data, so
 * the note panel can ask without loading the paper parts.
 */

const KEY = "paper.fresh";
const MAX = 20;

function fresh(): string[] {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? "[]") as unknown;
    return Array.isArray(list) ? list.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function keep(ids: string[]) {
  try {
    if (ids.length) localStorage.setItem(KEY, JSON.stringify(ids.slice(-MAX)));
    else localStorage.removeItem(KEY);
  } catch {
    // storage blocked: the note opens like any other
  }
}

/** Pages are being read into a new note: its id is the reading's own, so its
 * first opening is known even after a reload. */
export function expectNote(noteId: string) {
  keep([...fresh().filter((id) => id !== noteId), noteId]);
}

/** A note made from paper on this device that hasn't been opened yet. */
export function isFreshNote(noteId: string): boolean {
  return fresh().includes(noteId);
}

export function noteOpened(noteId: string) {
  const ids = fresh();
  if (ids.includes(noteId)) keep(ids.filter((id) => id !== noteId));
}

const REPLACES = "paper.replaces";

function replaces(): [reading: string, note: string][] {
  try {
    const list = JSON.parse(localStorage.getItem(REPLACES) ?? "[]") as unknown;
    return Array.isArray(list) ? list.filter((x): x is [string, string] => Array.isArray(x) && x.length === 2 && x.every((s) => typeof s === "string")) : [];
  } catch {
    return [];
  }
}
function keepReplaces(list: [string, string][]) {
  try {
    if (list.length) localStorage.setItem(REPLACES, JSON.stringify(list.slice(-MAX)));
    else localStorage.removeItem(REPLACES);
  } catch {
    // storage blocked: both notes stay, and nothing asks about them
  }
  replaced.forEach((l) => l());
}
const replaced = new Set<() => void>();
/** Told when a note has taken another's place, or that was answered. */
export function onReplaced(told: () => void): () => void {
  replaced.add(told);
  return () => void replaced.delete(told);
}

/** A page is scanned again into a note of its own (from a phone's camera the
 * reading's id becomes the note's); its first note stays until the person has seen the new one. */
export function takesPlaceOf(newId: string, noteId: string) {
  keepReplaces([...replaces().filter(([id]) => id !== newId), [newId, noteId]]);
}
/** The note this one was made to replace, until that is answered. */
export function replacedBy(noteId: string): string | null {
  return replaces().find(([id]) => id === noteId)?.[1] ?? null;
}
export function replaceAnswered(noteId: string) {
  keepReplaces(replaces().filter(([id]) => id !== noteId));
}

let landing: string | null = null;

/** The sheet closes and this note opens in its place: it takes the focus. */
export function landOn(noteId: string) {
  landing = noteId;
}

export function isLanding(noteId: string): boolean {
  return landing === noteId;
}

/** It has the focus: another opening is an ordinary one. */
export function landed(noteId: string) {
  if (landing === noteId) landing = null;
}

/** Notes on screen, and the readings asked for while they were: only those go
 * into the text by themselves. */
const open = new Map<string, number>();
const expected = new Map<string, string>();

export function noteOnScreen(noteId: string): () => void {
  open.set(noteId, (open.get(noteId) ?? 0) + 1);
  return () => {
    const left = (open.get(noteId) ?? 1) - 1;
    if (left > 0) {
      open.set(noteId, left);
      return;
    }
    open.delete(noteId);
    for (const [reading, note] of expected) if (note === noteId) expected.delete(reading);
  };
}

export function isOnScreen(noteId: string): boolean {
  return open.has(noteId);
}

export function expectInsert(readingId: string, noteId: string) {
  if (open.has(noteId)) expected.set(readingId, noteId);
}

/** …or this tab asked a phone for it: then also after a reload, and when its
 * note was closed meanwhile. */
export function insertExpected(readingId: string): boolean {
  return expected.has(readingId) || askedById(readingId) !== undefined;
}
