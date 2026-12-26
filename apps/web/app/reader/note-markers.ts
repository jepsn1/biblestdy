import type { Verse } from "@biblestdy/shared";
import type { NoteMark } from "./note-marks";

/**
 * "This verse is in a note": a small page icon after the number of every verse
 * a note cites, all of a range too, like the cross-reference marks of a study
 * Bible. The whole chapter has its icon at the chapter number alone. A tap
 * opens the note, or lists them. Pure; drawn by note-marker.tsx.
 */

/** On an icon and on the rows it lists, "3:16": what opens a note, so it is
 * fetched in time, and gets the focus back when the note closes. */
export const MARKER = "data-note-marker";

/** A note at an icon, with the references that put it there. */
export type MarkerNote = { noteId: string; title: string; marks: NoteMark[] };
/** `chapter`: notes on the whole of it. They share the first verse's icon, as
 * the chapter number is that verse's number too. */
export type Marker = { chapter: MarkerNote[]; verse: MarkerNote[] };

/** The icons, by the verse they stand at; the closest reference first. */
export function noteMarkers(marks: readonly NoteMark[], verses: readonly Verse[]): Map<number, Marker> {
  const out = new Map<number, Marker>();
  const first = verses[0]?.verse;
  const last = verses.at(-1)?.verse;
  const size = (m: NoteMark) => m.endVerse - m.startVerse;
  for (const m of [...marks].sort((a, b) => size(a) - size(b) || a.startVerse - b.startVerse || a.startWord - b.startWord)) {
    const whole = !!m.wholeChapter || (verses.length > 1 && m.startVerse === first && m.endVerse === last);
    for (const { verse } of verses) {
      if (whole ? verse !== first : verse < m.startVerse || verse > m.endVerse) continue;
      const marker = out.get(verse) ?? { chapter: [], verse: [] };
      out.set(verse, marker);
      const list = marker[whole ? "chapter" : "verse"];
      const note = list.find((n) => n.noteId === m.noteId);
      if (note) note.marks.push(m);
      else list.push({ noteId: m.noteId, title: m.title, marks: [m] });
    }
  }
  return out;
}

/** The notes at an icon, each once. */
export const markerNotes = ({ chapter, verse }: Marker): MarkerNote[] => [
  ...new Map([...verse, ...chapter].map((n) => [n.noteId, n])).values(),
];

/** Does a reference say more than the verse (or chapter) it is listed under? */
export const citesMore = (m: NoteMark, whole: boolean) =>
  (m.ref?.endChapter ?? m.chapter) !== m.chapter || (m.ref?.chapter ?? m.chapter) !== m.chapter || (!whole && m.endVerse !== m.startVerse);
