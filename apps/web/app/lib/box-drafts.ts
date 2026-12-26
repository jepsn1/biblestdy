import { useSyncExternalStore } from "react";
import { DRAFT_MAX_AGE_MS, draftUser, onDraftUser } from "./note-drafts";

/**
 * What stands in the writing box of a passage page (notes/passage-composer),
 * put on this device with every letter: a page reloaded, or lost without a
 * network, has it in its box again. Gone once it is saved, or taken out.
 *
 * Per user (`boxDraft:<user>:<page>`), 30 days, gone on sign-out: like
 * note-drafts.
 */
const PREFIX = "boxDraft:";

export type BoxDraft = {
  /** The passage page it is written on: "/notes?book=ROM&chapter=8". */
  page: string;
  /** "Romans 8" */
  label: string;
  text: string;
  /** For the margin of a verse; else a note on the chapter. */
  margin: boolean;
  at: number;
};

let kept: BoxDraft[] | null = null;
/** On its way to the server: shown nowhere meanwhile. */
const leaving = new Set<string>();
let shown: BoxDraft[] | null = null;
const listeners = new Set<() => void>();
function change() {
  shown = null;
  listeners.forEach((l) => l());
}
onDraftUser(() => {
  kept = null;
  change();
});

const keyOf = (page: string) => `${PREFIX}${draftUser()}:${page}`;

function all(): BoxDraft[] {
  if (kept) return kept;
  kept = [];
  if (!draftUser()) return kept;
  try {
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith(PREFIX)) continue;
      const d = JSON.parse(localStorage.getItem(key)!) as BoxDraft;
      if (!(Date.now() - d.at < DRAFT_MAX_AGE_MS)) localStorage.removeItem(key);
      else if (key === keyOf(d.page) && typeof d.text === "string") kept.push(d);
    }
  } catch {
    // Storage blocked, or not ours to read: nothing was kept
  }
  return kept;
}

/** The words that belong in this page's box. */
export const boxText = (page: string) => (leaving.has(page) ? "" : (all().find((d) => d.page === page)?.text ?? ""));

export function keepBox(draft: Omit<BoxDraft, "at">) {
  // Empty because its words are on their way: they are still kept
  if (!draft.text.trim()) return leaving.has(draft.page) ? undefined : dropBox(draft.page);
  const next = { ...draft, at: Date.now() };
  kept = [...all().filter((d) => d.page !== draft.page), next];
  leaving.delete(draft.page);
  try {
    if (draftUser()) localStorage.setItem(keyOf(draft.page), JSON.stringify(next));
  } catch {
    // Storage blocked or full: it lasts while the app is open
  }
  change();
}

/** `text`: only while it still says this. */
export function dropBox(page: string, text?: string) {
  const mine = all().find((d) => d.page === page);
  if (!mine || (text !== undefined && mine.text !== text)) return;
  kept = all().filter((d) => d !== mine);
  try {
    localStorage.removeItem(keyOf(page));
  } catch {
    // Storage blocked: nothing was kept
  }
  change();
}

/** The box was left with this in it, and `save` puts it away: gone from here
 * when that worked, else still here. */
export async function leaveBox(page: string, text: string, save: () => Promise<boolean>): Promise<boolean> {
  leaving.add(page);
  change();
  const saved = await save().catch(() => false);
  if (saved) dropBox(page, text);
  leaving.delete(page);
  change();
  return saved;
}

/** All there are, for the top of Notes. */
export const boxDrafts = (): BoxDraft[] => (shown ??= all().filter((d) => !leaving.has(d.page)));

export function useBoxDrafts(): BoxDraft[] {
  return useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), boxDrafts, boxDrafts);
}
