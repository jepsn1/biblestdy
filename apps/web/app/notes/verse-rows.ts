import { refEndChapter, type ScriptureRef } from "@biblestdy/shared";
import type { Localizer } from "../reader/localizer";
import type { OverviewRow } from "./note-list";

/** Pure parts of the open note's list of verses, in its own lazy chunk
 * (note-list.ts is in the reader's first paint). */

/** How much of a verse a row shows: the whole of one, or of a few; a chapter
 * or a long stretch is cut. */
export function snippetMax(ref: ScriptureRef): number {
  const few = ref.verse !== undefined && refEndChapter(ref) === ref.chapter && (ref.endVerse ?? ref.verse) - ref.verse < 3;
  return few ? Infinity : 280;
}

/** The rows (keys) attached to a note that its text doesn't cite: the page
 * shows them nowhere else. A chapter in the text isn't its verses. */
export function attachedOnly(rows: readonly OverviewRow[], localizer: Pick<Localizer, "canonical">): Set<string> {
  const cited = rows.flatMap((r) => (r.kind === "text" ? [r.ref] : []));
  const out = new Set<string>();
  for (const row of rows) {
    if (row.kind !== "marked") continue;
    const { translationId, book, chapter, startVerse, endVerse } = row.anchor;
    // A psalm's title has no English verse: the psalm stands for it
    const at = localizer.canonical({ book, chapter, verse: startVerse, endVerse }, translationId) ?? { book, chapter };
    if (!cited.some((c) => covers(c, at))) out.add(row.key);
  }
  return out;
}

function covers(outer: ScriptureRef, inner: ScriptureRef): boolean {
  if (outer.book !== inner.book) return false;
  if (inner.verse === undefined) return outer.verse === undefined && outer.chapter <= inner.chapter && refEndChapter(outer) >= inner.chapter;
  if (outer.verse === undefined) return false;
  const at = (chapter: number, verse: number) => chapter * 1000 + verse;
  const end = (r: ScriptureRef) => at(refEndChapter(r), r.endVerse ?? r.verse!);
  return at(outer.chapter, outer.verse) <= at(inner.chapter, inner.verse) && end(outer) >= end(inner);
}
