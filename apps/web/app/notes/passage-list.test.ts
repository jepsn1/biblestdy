import type { Annotation, Highlight, Note } from "@biblestdy/shared";
import * as place from "@biblestdy/shared/note-place";
import { parseScriptureHref } from "@biblestdy/shared";
import { describe, expect, it } from "vitest";
import type { PassageView } from "./list-view";
import { findPlaces, marksOf, passageGroups, passageMarks } from "./passage-list";
import { written } from "./written";

const abbrOf = (id: string) => id;
const reading = (abbr: string) => ({ place, localizer: { abbr }, abbrOf });
const at = (id: string, translationId: string, book: string, chapter: number, startVerse: number, endVerse = startVerse) => ({ id, translationId, book, chapter, startVerse, startWord: 0, endVerse, endWord: 2 });
const margin = (id: string, tr: string, book: string, chapter: number, v: number, end?: number): Annotation => ({ ...at(id, tr, book, chapter, v, end), text: id, updatedAt: "2026-02-01" });
const note = (id: string, refs: string[], over: Partial<Note> = {}): Note => ({
  id,
  title: id,
  body: "",
  anchors: [],
  refs: refs.map((r, i) => ({ ...parseScriptureHref(`bible:${r}`)!, id: `r${i}`, origin: "inline" as const, position: i })),
  about: null,
  updatedAt: "2026-01-01",
  ...over,
});
const rom8: PassageView = { kind: "passage", book: "ROM", chapter: 8 };

describe("passageGroups", () => {
  const items = written(
    [note("cites", ["ROM.8.3", "ROM.8.28"]), note("chapter", ["ROM.8"]), note("stored", ["JHN.3.16"], { about: { book: "ROM", chapter: 8, scheme: "eng" } }), note("elsewhere", ["ROM.9.1"])],
    [margin("kjv", "KJV", "ROM", 8, 28), margin("web", "WEB", "ROM", 8, 27, 28), margin("one", "WEB", "ROM", 8, 1)],
  );
  const ids = (view: PassageView) => {
    const g = passageGroups(items, view, reading("WEB"));
    return { on: g.on.map((w) => w.id), whole: g.whole.map((w) => w.id), rest: g.rest.map((w) => w.id) };
  };
  it("a verse: what is on it, from every translation, then the rest of the chapter, each once", () => {
    expect(ids({ ...rom8, verse: 28 })).toEqual({ on: ["cites", "web", "kjv"], whole: [], rest: ["chapter", "stored", "one"] });
  });
  it("a range takes in what overlaps it", () => {
    expect(ids({ ...rom8, verse: 1, endVerse: 3 }).on).toEqual(["one", "cites"]);
    expect(ids({ ...rom8, verse: 28, endVerse: Infinity }).on).toEqual(["cites", "web", "kjv"]);
  });
  it("a chapter: the whole of it, cited or stored, then verse by verse", () => {
    expect(ids(rom8)).toEqual({ on: [], whole: ["chapter", "stored"], rest: ["one", "cites", "web", "kjv"] });
  });
  it("in the numbers being read: English Mal 4:5 is on Danish 3,23", () => {
    const mal = written([note("ref", ["MAL.4.5"])], [margin("m", "WEB", "MAL", 4, 5)]);
    const g = passageGroups(mal, { kind: "passage", book: "MAL", chapter: 3, verse: 23 }, reading("BPH"));
    expect(g.on.map((w) => w.id)).toEqual(["m", "ref"]);
  });
});

describe("passageMarks", () => {
  it("highlights and pen marks without words, the verses asked for first", () => {
    const highlight = (id: string, v: number): Highlight => ({ ...at(id, "WEB", "ROM", 8, v), color: "gold" });
    const marks = marksOf([highlight("h30", 30), highlight("h2", 2), { ...highlight("x", 1), chapter: 9 }], [{ ...margin("pen", "WEB", "ROM", 8, 28), text: null }, margin("words", "WEB", "ROM", 8, 28)]);
    expect(passageMarks(marks, rom8, reading("WEB")).map((m) => m.id)).toEqual(["h2", "pen", "h30"]);
    expect(passageMarks(marks, { ...rom8, verse: 28 }, reading("WEB")).map((m) => m.id)).toEqual(["pen", "h2", "h30"]);
  });
});

describe("findPlaces", () => {
  const said = (q: string, locale: "en" | "da" = "en") =>
    findPlaces(q, locale).map((f) => (f.kind === "book" ? f.book : `${f.ref.book} ${f.ref.chapter}${f.ref.verse ? `:${f.ref.verse}` : ""}${f.ref.endVerse ? `-${f.ref.endVerse}` : ""}`));
  it.each([
    ["rom 8 28", ["ROM 8:28"]],
    ["Rom 8,28", ["ROM 8:28"]],
    ["rom 8:28-30", ["ROM 8:28-30"]],
    ["romerne 8", ["ROM 8"]],
    ["sl 23", ["PSA 23"]],
    ["romans", ["ROM"]],
    ["rom", ["ROM"]],
    ["1 mos", ["GEN"]],
  ])("%s", (q, places) => {
    expect(said(q, "da")).toEqual(places);
  });
  it("up to three when it isn't clear; a name begun is no sure thing", () => {
    expect(said("j 3")).toHaveLength(3);
    const begun = findPlaces("corin", "en");
    expect(begun.map((f) => f.kind === "book" && f.book)).toEqual(["1CO", "2CO"]);
    expect(begun.every((f) => !f.sure)).toBe(true);
    expect(findPlaces("john", "en")[0]).toEqual({ kind: "book", book: "JHN", sure: true });
  });
  it("3 john: the book, and John 3", () => {
    expect(said("3 john")).toEqual(["3JN", "JHN 3"]);
  });
  it("words are no place", () => {
    for (const q of ["love", "he", "grace and truth", "nåde", ""]) expect(said(q), q).toEqual([]);
  });
});
