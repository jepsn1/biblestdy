import type { Annotation, Chapter, Translation } from "@biblestdy/shared";
import * as versification from "@biblestdy/shared/versification";
import { expect, it } from "vitest";
import { makeLocalizer } from "./localizer";
import { placeElsewhere } from "./margins-elsewhere";

const translations = ["WEB", "BPH"].map((abbreviation) => ({ id: `id-${abbreviation}`, abbreviation })) as Translation[];
const abbrOf = (id: string) => translations.find((t) => t.id === id)?.abbreviation ?? "";
const chapter = (translationId: string, book: string, c: number, verses: Chapter["verses"]) => ({ translationId, book, chapter: c, verses }) as Chapter;
const verses = (n: number) => Array.from({ length: n }, (_, i) => ({ verse: i + 1, text: "one two three" }));
const row = (over: Partial<Annotation>): Annotation => ({
  id: "a", text: "Hello", translationId: "id-WEB", book: "JHN", chapter: 3, startVerse: 2, startWord: 4, endVerse: 3, endWord: 1, mark: "underline", quote: "He came", ...over,
});
const placed = (r: Annotation, c: Chapter) => placeElsewhere([r], c, makeLocalizer(versification, translations, c.translationId), abbrOf);

it("stands on its whole verses here, with the translation it was written in", () => {
  expect(placed(row({}), chapter("id-BPH", "JHN", 3, verses(36)))).toMatchObject([
    { id: "a", translationId: "id-WEB", startVerse: 2, startWord: 0, endVerse: 3, endWord: 2, writtenIn: "WEB", quote: "He came" },
  ]);
});

it("lands on the verse the map gives: Malachi 4:5 is Danish 3,23", () => {
  const [at] = placed(row({ book: "MAL", chapter: 4, startVerse: 5, endVerse: 5 }), chapter("id-BPH", "MAL", 3, verses(24)));
  expect(at).toMatchObject({ chapter: 3, startVerse: 23, endVerse: 23 });
});

it("a verse inside a bridge stands at the bridge; one that isn't here nowhere", () => {
  const bridged = chapter("id-BPH", "JHN", 3, [{ verse: 1, text: "a" }, { verse: 2, label: "2–3", text: "b c" }] as Chapter["verses"]);
  expect(placed(row({ startVerse: 3 }), bridged)).toMatchObject([{ startVerse: 2, endVerse: 2, endWord: 1 }]);
  expect(placed(row({ startVerse: 9, endVerse: 9 }), bridged)).toEqual([]);
});
