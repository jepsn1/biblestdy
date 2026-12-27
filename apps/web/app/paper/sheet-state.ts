import type { PaperErrorCode, PaperPageState, PaperReading, PaperReadingStatus, PaperTarget } from "@biblestdy/shared";
import type { PaperProblem } from "./paper-api";

/** What the paper sheet shows, and how it changes. Pure: the work is done in
 * paper-session, the words are in the views. */

/** `unsent`: it didn't reach the server; it is still here. */
export type Upload = "preparing" | "sending" | "sent" | "unsent";

export interface SheetPage {
  id: string;
  position: number;
  upload: Upload;
  /** This device's copy; null = only the server has it (a reading resumed). */
  jpeg: Blob | null;
  width: number;
  height: number;
  /** As the server last said; null = nothing yet, or a new photo since. */
  state: PaperPageState | null;
  errorCode: PaperErrorCode | null;
}

export interface SheetState {
  readingId: string;
  target: PaperTarget;
  noteId: string | null;
  status: PaperReadingStatus;
  /** In page order. */
  pages: SheetPage[];
  /** The page shown large. */
  shown: string | null;
  /** Something was asked of the server and hasn't been answered. */
  busy: boolean;
  problem: PaperProblem | null;
}

export type SheetAction =
  | { type: "added"; id: string; position: number }
  | { type: "prepared"; id: string; jpeg: Blob; width: number; height: number }
  | { type: "upload"; id: string; upload: Upload }
  /** Puts a page back as it was. */
  | { type: "restored"; page: SheetPage }
  | { type: "removed"; id: string }
  | { type: "shown"; id: string }
  | { type: "busy"; busy: boolean }
  | { type: "problem"; problem: PaperProblem | null }
  | { type: "server"; reading: PaperReading };

export function emptySheet(reading: Pick<SheetState, "readingId" | "target" | "noteId">): SheetState {
  return { ...reading, status: "collecting", pages: [], shown: null, busy: false, problem: null };
}

/** Only the server has its photo; a page just added has no size yet, and no
 * photo anywhere until it is prepared. */
export const onServerOnly = (p: Pick<SheetPage, "jpeg" | "width">) => !p.jpeg && p.width > 0;

const inOrder = (pages: SheetPage[]) => [...pages].sort((a, b) => a.position - b.position);

const patch = (s: SheetState, id: string, change: Partial<SheetPage>): SheetState => ({
  ...s,
  pages: s.pages.map((p) => (p.id === id ? { ...p, ...change } : p)),
});

export function sheetReducer(s: SheetState, a: SheetAction): SheetState {
  switch (a.type) {
    case "added":
      return {
        ...s,
        problem: null,
        shown: a.id,
        pages: inOrder([
          ...s.pages,
          { id: a.id, position: a.position, upload: "preparing", jpeg: null, width: 0, height: 0, state: null, errorCode: null },
        ]),
      };
    case "prepared":
      return patch(s, a.id, { jpeg: a.jpeg, width: a.width, height: a.height, state: null, errorCode: null });
    case "upload":
      return patch(s, a.id, { upload: a.upload });
    case "restored":
      return { ...s, shown: a.page.id, pages: inOrder([...s.pages.filter((p) => p.id !== a.page.id), a.page]) };
    case "removed": {
      const at = s.pages.findIndex((p) => p.id === a.id);
      if (at < 0) return s;
      const pages = s.pages.filter((p) => p.id !== a.id);
      const shown = s.shown === a.id ? (pages[Math.min(at, pages.length - 1)]?.id ?? null) : s.shown;
      return { ...s, pages, shown };
    }
    case "shown":
      return { ...s, shown: a.id };
    case "busy":
      return { ...s, busy: a.busy };
    case "problem":
      return { ...s, problem: a.problem };
    case "server":
      return fromServer(s, a.reading);
  }
}

/** The server knows a page's state; this device knows its photo, and whether
 * a newer one is on its way. */
function fromServer(s: SheetState, r: PaperReading): SheetState {
  const known = new Map(s.pages.map((p) => [p.id, p]));
  for (const p of r.pages) {
    const mine = known.get(p.id);
    if (mine && mine.upload !== "sent") continue;
    known.set(p.id, {
      ...(mine ?? { id: p.id, upload: "sent", jpeg: null }),
      position: p.position,
      width: p.width,
      height: p.height,
      state: p.state,
      errorCode: p.errorCode,
    });
  }
  const pages = inOrder([...known.values()]);
  return { ...s, status: r.status, noteId: r.noteId ?? s.noteId, pages, shown: s.shown ?? pages.at(-1)?.id ?? null };
}

export type Screen = "pages" | "reading" | "attention" | "finished";

export function screenOf(s: Pick<SheetState, "status">): Screen {
  if (s.status === "reading") return "reading";
  if (s.status === "attention") return "attention";
  return s.status === "collecting" ? "pages" : "finished";
}

/** The page being read now, and its number: real progress, never a guess. */
export function readingNow(s: Pick<SheetState, "pages">): { page: SheetPage | null; n: number; total: number } {
  const pages = s.pages.filter((p) => p.state !== "skipped");
  const at = pages.findIndex((p) => p.state === "reading");
  const next = at >= 0 ? at : pages.findIndex((p) => p.state !== "read" && p.state !== "failed");
  const i = next >= 0 ? next : pages.length - 1;
  return { page: pages[i] ?? null, n: Math.max(1, i + 1), total: Math.max(1, pages.length) };
}

/** Going on without a page leaves something to read: another page is read,
 * or may still be. */
export function canSkip(s: { pages: readonly Pick<SheetPage, "id" | "state">[] }, id: string): boolean {
  return s.pages.some((p) => p.id !== id && p.state !== "skipped");
}

/** "Write it yourself" about a page that couldn't be read: beside pages that
 * were, it is left out and written in the note they make; alone it makes way
 * for a note to write in, and its photo goes unless others wait with it. */
export function writeInstead(s: Pick<SheetState, "pages">, id: string): "skip" | "discard" | "keep" {
  const others = s.pages.filter((p) => p.id !== id && p.state !== "skipped");
  if (others.some((p) => p.state === "read")) return "skip";
  return others.length ? "keep" : "discard";
}

/** What is said about a page that couldn't be read (`paper.trouble`). */
export const TROUBLE = {
  unreadable: "unreadable",
  blank: "unreadable",
  too_long: "too_long",
  refused: "refused",
  not_notes: "not_notes",
  service: "service",
  interrupted: "service",
  unavailable: "wait",
  budget: "wait",
} as const satisfies Record<PaperErrorCode, string>;

/** Pages the next reading takes: all but those read already or left out. */
export function toRead(s: Pick<SheetState, "pages">): number {
  return s.pages.filter((p) => p.state !== "read" && p.state !== "skipped").length;
}

/** Pages to ask about when the sheet closes: scanned, not read. */
export function hasUnread(s: Pick<SheetState, "status" | "pages">): boolean {
  return s.pages.length > 0 && (s.status === "collecting" || s.status === "attention");
}

export type Finish = { id: string; was: PaperReading; now: "done" | "ready" | "attention" };

/** What finished between two answers of the open-readings list. A new note's
 * reading leaves the list when the note is saved. */
export function finishedBetween(before: readonly PaperReading[], after: readonly PaperReading[]): Finish[] {
  return before.flatMap((was): Finish[] => {
    if (was.status !== "reading") return [];
    const now = after.find((r) => r.id === was.id);
    if (!now) return [{ id: was.id, was, now: "done" }];
    return now.status === "done" || now.status === "ready" || now.status === "attention" ? [{ id: was.id, was, now: now.status }] : [];
  });
}
