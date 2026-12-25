import type { PaperCheck, PaperDetails } from "@biblestdy/shared";

/**
 * The questions a note from paper leaves behind, and what may be answered.
 * Pure: the strip and the photo viewer show the same one.
 */

/** A question's words: a key under `paper.check` and its values. */
export interface Question {
  key: "book" | "word" | "verse" | "verseOpen" | "unreadable" | "lost";
  quote?: string;
  label?: string;
}

export type Answer =
  | { kind: "book"; book: string }
  | { kind: "otherBook" }
  /** None to offer: "another" would ask "than which?". */
  | { kind: "pickBook" }
  | { kind: "noBook" }
  /** Right as it stands. */
  | { kind: "yes" }
  | { kind: "alternative"; text: string }
  /** Type the word: correcting one, or writing one that couldn't be read. */
  | { kind: "fix" }
  | { kind: "write" }
  | { kind: "link"; href: string }
  | { kind: "otherVerse" }
  | { kind: "pickVerse" }
  | { kind: "leave" }
  /** Nothing left to change: only that it was seen. */
  | { kind: "done" };

/** `found`: its words are still in the text. If not, no place is guessed. */
export function questionOf(check: PaperCheck, found: boolean): Question {
  if (check.kind === "book") return { key: "book" };
  if (!found) return { key: "lost" };
  if (check.kind === "unreadable") return { key: "unreadable" };
  if (check.kind === "word") return { key: "word", quote: check.quote };
  return check.suggestion
    ? { key: "verse", quote: check.quote, label: check.suggestion.label }
    : { key: "verseOpen", quote: check.quote };
}

export function answersOf(check: PaperCheck, found: boolean): Answer[] {
  if (check.kind === "book") {
    const likely = [...new Set(check.books ?? [])].slice(0, 2);
    return [
      ...likely.map((book): Answer => ({ kind: "book", book })),
      { kind: likely.length ? "otherBook" : "pickBook" },
      { kind: "noBook" },
    ];
  }
  if (!found) return [{ kind: "done" }];
  if (check.kind === "unreadable") return [{ kind: "write" }, { kind: "leave" }];
  if (check.kind === "word")
    return [
      { kind: "yes" },
      ...check.alternatives.slice(0, 2).map((text): Answer => ({ kind: "alternative", text })),
      { kind: "fix" },
    ];
  return check.suggestion
    ? [{ kind: "link", href: check.suggestion.href }, { kind: "otherVerse" }, { kind: "leave" }]
    : [{ kind: "pickVerse" }, { kind: "leave" }];
}

/** A word nobody can guess from the text around it: the photo is needed to
 * answer, so a phone, which has no room for both, asks under the photo. */
export function asksThePhoto(check: PaperCheck | undefined): boolean {
  return check?.kind === "word" || check?.kind === "unreadable";
}

/** The one to show first. */
export function firstOpen(checks: readonly PaperCheck[]): number {
  return Math.max(0, checks.findIndex((c) => !c.done));
}

/** More than a quarter of the words are in doubt: better to take the page
 * again than to answer them one by one. */
export function hardToRead(details: Pick<PaperDetails, "checks">, body: string): boolean {
  const doubts = details.checks.filter((c) => c.kind === "word" || c.kind === "unreadable").length;
  const words = body.match(/[\p{L}\p{N}]+/gu)?.length ?? 0;
  return doubts > 0 && doubts > words / 4;
}

/**
 * Where a page's remarks ("Printed Bible text was left out.") stand: in the
 * photo's row the first time, until seen; later with the questions only, so
 * a note at rest is its text. `first`: the page came in on this visit.
 * `waits`: no room for them in the row, and there are questions to come.
 */
export function remarksPlace({ asking, first, seen, waits = false }: { asking: boolean; first: boolean; seen: boolean; waits?: boolean }): "row" | "question" | null {
  if (asking) return "question";
  return first && !seen && !waits ? "row" : null;
}
