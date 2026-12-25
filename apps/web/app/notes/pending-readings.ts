import type { PaperReading } from "@biblestdy/shared";

/** What a page of paper waits for, as its row on Notes says it. */
export type PendingState =
  /** Photos kept, not read yet. */
  | "waiting"
  | "reading"
  /** A page couldn't be read. */
  | "attention"
  /** The text waits to go into its note. */
  | "ready"
  /** …which is in Recently deleted. */
  | "deleted";

/** null = nothing to show: it is done, or no photo was ever added. */
export function pendingState(r: Pick<PaperReading, "status" | "pages" | "noteDeleted">): PendingState | null {
  switch (r.status) {
    case "collecting":
      return r.pages.length ? "waiting" : null;
    case "ready":
      return r.noteDeleted ? "deleted" : "ready";
    case "done":
      return null;
    default:
      return r.status;
  }
}

const DAY = 24 * 60 * 60 * 1000;

/** Days until an unfinished reading is deleted; at least 1. */
export function daysUntil(iso: string, now = Date.now()): number {
  return Math.max(1, Math.ceil((Date.parse(iso) - now) / DAY));
}

/** New notes whose reading left the list since `before`: done, or cancelled
 * (then no note has its id). A new note takes its reading's id. */
export function leftList(before: readonly PaperReading[], now: readonly PaperReading[]): string[] {
  const still = new Set(now.map((r) => r.id));
  return before.filter((r) => r.target === "new" && r.status !== "collecting" && !still.has(r.id)).map((r) => r.id);
}
