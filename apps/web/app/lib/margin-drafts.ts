import { useEffect, useSyncExternalStore } from "react";
import type { Annotation } from "@biblestdy/shared";
import i18n from "./i18n";
import { draftUser } from "./note-drafts";
import { notifyInfo } from "./notify";
import { putAnnotation } from "./annotation-lists";
import { api, ApiError } from "./query";

/**
 * Margin notes not saved yet. A margin note's words are put on the device
 * (`marginDraft:<user>:<id>`) before they are sent, and go when the server
 * has them: a save that fails, or a closed app, loses nothing. They are sent
 * again when the connection is back and when the app opens. The id is the
 * row's own, made here, so a retry after a lost answer is the same row.
 *
 * Per user, 30 days, gone on sign-out: like note-drafts.
 */
const PREFIX = "marginDraft:";
const TYPED = "marginTyped:";
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

export type MarginDraft = Annotation & {
  at: number;
  /** The row is on the server already: its text is what's unsaved. */
  known?: boolean;
  /** The last try to send it failed (this visit): its row says so. */
  failed?: boolean;
};

let drafts: MarginDraft[] = [];
let owner: string | null = null;
const listeners = new Set<() => void>();
const keyOf = (id: string) => `${PREFIX}${owner}:${id}`;

function change(next: MarginDraft[]) {
  drafts = next;
  listeners.forEach((l) => l());
}

export const marginDraft = (id: string) => drafts.find((d) => d.id === id);

/** False: the device kept nothing (storage blocked or full), only this page. */
export function keepMarginDraft(row: Annotation, known?: boolean): boolean {
  owner ??= draftUser();
  const draft: MarginDraft = { ...row, known, failed: undefined, at: Math.max(Date.now(), (marginDraft(row.id)?.at ?? 0) + 1) };
  change([...drafts.filter((d) => d.id !== row.id), draft]);
  try {
    if (owner) localStorage.setItem(keyOf(row.id), JSON.stringify(draft));
    return !!owner;
  } catch {
    return false;
  }
}

export function dropMarginDraft(id: string) {
  change(drafts.filter((d) => d.id !== id));
  try {
    localStorage.removeItem(keyOf(id));
  } catch {
    // storage blocked: nothing was kept
  }
}

/** The app opened, or somebody signed in: what this user left unsaved is
 * read and sent. */
export function openMarginDrafts() {
  const user = draftUser();
  if (user === owner) return;
  owner = user;
  const found: MarginDraft[] = [];
  try {
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith(PREFIX)) continue;
      const d = JSON.parse(localStorage.getItem(key)!) as MarginDraft;
      if (!(Date.now() - d.at < MAX_AGE_MS)) localStorage.removeItem(key);
      else if (key === keyOf(d.id)) found.push(d);
    }
  } catch {
    // storage blocked, or not ours to read: nothing was kept
  }
  change(found);
  takeTyped();
  sendAll();
}

/* What is being typed, before it is saved: with every letter, in this tab only
 * (another one mustn't save half a sentence), so a reload or a page lost
 * without a network keeps it. The app opens: it is saved like any other. */
const typedKey = (id: string) => `${TYPED}${draftUser()}:${id}`;

export function keepTyped(row: Annotation, text: string, isNew: boolean) {
  const words = text.trim();
  if (!words || words === row.text?.trim()) return dropTyped(row.id);
  const unsaved = marginDraft(row.id);
  try {
    if (draftUser()) sessionStorage.setItem(typedKey(row.id), JSON.stringify({ ...row, text: words, known: unsaved ? unsaved.known : !isNew }));
  } catch {
    // storage blocked or full: kept in the field only
  }
}
function dropTyped(id: string) {
  try {
    sessionStorage.removeItem(typedKey(id));
  } catch {
    // nothing was kept
  }
}
function takeTyped() {
  try {
    for (const key of Object.keys(sessionStorage)) {
      if (!key.startsWith(typedKey(""))) continue;
      const { known, ...row } = JSON.parse(sessionStorage.getItem(key)!) as MarginDraft;
      keepMarginDraft(row, known);
      sessionStorage.removeItem(key);
    }
  } catch {
    // storage blocked, or not ours to read
  }
}
/** Keeps what is typed in `row`'s field. Closed any way (saved, cancelled),
 * the field's owner has decided about the words: nothing is kept here. */
export function useKeepTyped(row: Annotation | null | undefined, text: string, isNew = false) {
  const id = row?.id;
  useEffect(() => {
    if (row) keepTyped(row, text, isNew);
  }, [row, text, isNew]);
  useEffect(() => (id ? () => dropTyped(id) : undefined), [id]);
}

/** "Saved" takes the place of the "Not saved yet" that may still stand. */
const sendAll = () => drafts.forEach((d) => void sendMarginDraft(d.id).then(() => notifyInfo(i18n.t("margin.saved")), () => {}));
if (typeof window !== "undefined") window.addEventListener("online", sendAll);

const sending = new Map<string, Promise<void>>();
/** Sends one, and whatever was written in it meanwhile. Rejects when it
 * couldn't: it stays here. */
export function sendMarginDraft(id: string): Promise<void> {
  const under = sending.get(id);
  if (under) return under;
  const run = send(id).finally(() => sending.delete(id));
  sending.set(id, run);
  return run;
}

async function send(id: string) {
  let renamed = false;
  for (let d = marginDraft(id); d; d = marginDraft(id)) {
    const { at, known, failed: _, updatedAt: __, ...row } = d;
    let got: Annotation;
    try {
      got = await api<Annotation>(known ? `/api/annotations/${id}` : "/api/annotations", {
        method: known ? "PATCH" : "POST",
        body: JSON.stringify(known ? { text: row.text, mark: row.mark } : row),
      });
    } catch (e) {
      // The row is gone, or the id taken: the words go in as a new one, once
      if (renamed || !(e instanceof ApiError) || (e.status !== 404 && e.status !== 409)) {
        change(drafts.map((x) => (x.id === id ? { ...x, failed: true } : x)));
        throw e;
      }
      renamed = true;
      dropMarginDraft(id);
      id = newId();
      keepMarginDraft({ ...row, id });
      continue;
    }
    const now = marginDraft(id);
    if (!now) {
      // Removed while it was on its way
      await api(`/api/annotations/${got.id}`, { method: "DELETE" }).catch(() => {});
      return;
    }
    // Into the list before it leaves this one: it never blinks
    putAnnotation(got);
    dropMarginDraft(id);
    // Written on since, or a retry met the text of the first try
    if (now.at !== at || (!known && (got.text !== row.text || got.mark !== row.mark))) keepMarginDraft({ ...now, id: got.id }, true);
    id = got.id;
  }
}

/** A chapter's rows, or all there are, with the unsaved ones in their place. */
export function withMarginDrafts(rows: Annotation[], unsaved: MarginDraft[], at?: Pick<Annotation, "translationId" | "book" | "chapter">): Annotation[] {
  const here = at ? unsaved.filter((d) => d.translationId === at.translationId && d.book === at.book && d.chapter === at.chapter) : unsaved;
  if (unsaved.length === 0) return rows;
  const ids = new Set(rows.map((r) => r.id));
  return [
    ...rows.map((r) => {
      const d = unsaved.find((x) => x.id === r.id);
      return d ? { ...r, text: d.text, mark: d.mark, updatedAt: writtenAt(d) } : r;
    }),
    ...here.filter((d) => !ids.has(d.id)).map((d) => ({ ...d, updatedAt: writtenAt(d) })),
  ];
}
const writtenAt = (d: MarginDraft) => new Date(d.at).toISOString();

export function useMarginDrafts(): MarginDraft[] {
  return useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => drafts,
    () => drafts,
  );
}

/** A uuid, also where the page isn't https (crypto.randomUUID isn't there). */
export const newId = () =>
  "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) =>
    (+c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (+c / 4)))).toString(16),
  );
