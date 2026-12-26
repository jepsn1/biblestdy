// @vitest-environment node
import { refsInMarkdown, type Chapter } from "@biblestdy/shared";
import {
  $createParagraphNode,
  $createTextNode,
  $getRoot,
  $getSelection,
} from "lexical";
import { describe, expect, it } from "vitest";
import { plainText } from "~/lib/plain-text";
import { notePreview, noteTitle } from "../notes/note-title";
import { clipAddress, clippingMarkdown, clippingOfMd, clippingToMd, cutFrom, parseClipAddress, penOf, type Clipping } from "./clipping";
import { $isClippingNode, ClippingNode } from "./clipping-node";
import { penMark, tornPaper, washOf } from "./clipping-shape";
import { headlessNote, verseInto } from "./headless-note";
import { $placeOf } from "./verse-insert";
import { clippingChip } from "./verse-chip";

const clip: Clipping = {
  translationId: "9879dbb7cfe39e4d-01", book: "JHN", chapter: 3, startVerse: 12, startWord: 19, endVerse: 12, endWord: 20,
  mark: "circle", href: "bible:JHN.3.12", label: "John 3:12", abbr: "WEB", words: "Which ones does he mean?",
};
const MD = `> [John 3:12](bible:JHN.3.12) · [WEB](/read/JHN/3?v=12#clip=9879dbb7cfe39e4d-01,12.19-12.20,circle)
>
> Which ones does he mean?`;
const $strips = () => $getRoot().getChildren().filter($isClippingNode);
/** The body after the editor has read it, and something else was written. */
async function saved(body: string) {
  const h = await headlessNote(body);
  h.editor.update(() => void $getRoot().append($createParagraphNode().append($createTextNode("typed"))), { discrete: true });
  await new Promise((r) => setTimeout(r, 5));
  expect(h.errors).toEqual([]);
  return { body: h.markdown().trim(), strips: h.editor.getEditorState().read(() => $strips().map((n) => n.getClipping())) };
}

describe("a clipping in a note's markdown", () => {
  it("is a quote: the reference, where it was cut, the words", () => {
    expect(clippingMarkdown(clip)).toBe(MD);
    expect(clippingOfMd(clippingToMd(clip))).toEqual(clip);
  });
  it("holds none of the Bible's words", () => {
    expect(plainText(MD)).toBe("John 3:12 · WEB Which ones does he mean?");
  });
  it("is a reference like any other, names a note without a title, and reads as text in a list", () => {
    expect(refsInMarkdown(MD)).toEqual([{ book: "JHN", chapter: 3, verse: 12 }]);
    expect(noteTitle({ title: "", body: MD }, "?")).toBe("John 3:12 · WEB");
    expect(notePreview({ title: "Born again", body: MD })).toBe("John 3:12 · WEB · Which ones does he mean?");
  });
  it.each([
    ["as it was", clip],
    ["several verses, no mark chosen", { ...clip, mark: null, href: "bible:JHN.3.12-14", label: "John 3:12–14", startWord: 0, endVerse: 14, endWord: 3 }],
    ["lines, blank ones, and what looks like markdown", { ...clip, words: "1. *two* [x](y) <b> & `c`\n- three #four\n\n> five_six_\n# seven" }],
    ["no words", { ...clip, words: "" }],
    ["a highlight", { ...clip, mark: null, words: "", color: "gold" }],
    ["a highlight over several verses", { ...clip, mark: null, words: "", color: "rose", href: "bible:JHN.3.12-14", label: "John 3:12–14", startWord: 0, endVerse: 14, endWord: 3 }],
    ["a highlight and a mark", { ...clip, words: "", color: "blue" }],
    ["an annotation in a longer highlight", { ...clip, color: "green", lit: { startVerse: 11, startWord: 4, endVerse: 13, endWord: 0 } }],
    ["a colour this version doesn't know", { ...clip, mark: null, words: "", color: "teal" }],
    ["no counterpart in the numbers notes use", { ...clip, href: "", label: "Psalm 3 · title", book: "PSA", startVerse: 1, endVerse: 1 }],
    ["an odd abbreviation", { ...clip, abbr: "B[P]H" }],
  ])("comes back the same through the editor: %s", async (_name, c) => {
    const once = await saved(`Before\n\n${clippingMarkdown(c)}\n\nAfter`);
    expect(once.strips).toEqual([c]);
    expect(once.body.startsWith("Before\n\n> ")).toBe(true);
    const twice = await saved(once.body);
    expect(twice.strips).toEqual([c]);
    expect(twice.body.startsWith(once.body)).toBe(true);
  });
  it("two in a row stay two", async () => {
    expect((await saved(`${MD}\n\n${clippingMarkdown({ ...clip, words: "Second" })}`)).strips.map((c) => c.words)).toEqual([clip.words, "Second"]);
  });
  it.each([
    ["another quote", "> Which ones does he mean?"],
    ["no address", "> [John 3:12](bible:JHN.3.12) · [WEB](https://example.com)\n>\n> words"],
    ["another book than the reference", MD.replace("/read/JHN", "/read/GEN")],
    ["a chapter that isn't", MD.replace("JHN/3", "JHN/99")],
    ["backwards", MD.replace("12.19-12.20", "12.20-12.19")],
    ["an unknown mark", MD.replace("circle", "star")],
    ["a colour's words that aren't on it", MD.replace("circle", "hl-gold:14.0-15.1,circle")],
    ["a colour's words backwards", MD.replace("circle", "hl-gold:12.9-12.1,circle")],
    ["a colour that is no name", MD.replace("circle", "hl-1")],
    ["written in, with more than a clipping can say", MD.replace("Which ones", "Which **ones**")],
    ["words before it", MD.replace("> [John", "> See [John")],
    ["a list in it", `${MD}\n>\n> * a`],
  ])("falls back to the quote it is, with every word: %s", async (_name, md) => {
    const { body, strips } = await saved(md);
    expect(strips).toEqual([]);
    expect(plainText(body)).toBe(`${plainText(md)} typed`);
  });
  it("a highlight is an address with its colour, and the words stay out of it", () => {
    const { words: _, ...lit } = { ...clip, mark: null, color: "gold" };
    expect(clippingMarkdown({ ...lit, words: "" })).toBe("> [John 3:12](bible:JHN.3.12) · [WEB](/read/JHN/3?v=12#clip=9879dbb7cfe39e4d-01,12.19-12.20,hl-gold)");
  });
  it("addresses: only its own", () => {
    expect(parseClipAddress(clipAddress(clip))).toMatchObject({ book: "JHN", chapter: 3, startWord: 19, mark: "circle" });
    for (const bad of ["", "/read/JHN/3", "/read/JHN/3#clip=", "https://x.y/read/JHN/3?v=12#clip=a,1.1-1.2", "javascript:alert(1)//read/JHN/3#clip=a,1.1-1.2"])
      expect(parseClipAddress(bad)).toBeNull();
  });
  it("copied and pasted: the same; one tampered with is only words", async () => {
    const { editor } = await headlessNote("");
    editor.update(
      () => {
        const json = new ClippingNode(clip).exportJSON();
        expect((ClippingNode.importJSON(json) as ClippingNode).getClipping()).toEqual(clip);
        expect($isClippingNode(ClippingNode.importJSON({ ...json, clipping: { ...clip, translationId: "x y" } }))).toBe(false);
      },
      { discrete: true },
    );
  });
});

describe("it goes in on a line of its own", () => {
  const chip = { href: clip.href, text: clip.label, markdown: MD, clipping: clip };
  async function put(body: string, words: string) {
    const { editor } = await headlessNote(body);
    let place = null as ReturnType<typeof $placeOf>;
    editor.update(
      () => {
        const node = $getRoot().getAllTextNodes().find((t) => t.getTextContent().includes(words))!;
        const at = node.getTextContent().indexOf(words) + words.length;
        node.select(at, at);
        place = $placeOf($getSelection());
      },
      { discrete: true },
    );
    return (await verseInto(body, place, chip))!;
  }
  /** Without the empty line that waits under it for more to be written. */
  const tidy = (body: string) => body.replace(/\n{3,}/g, "\n\n");
  it("under the line, the point or the quote the caret is in; nothing is split", async () => {
    expect(tidy((await put("One line here\n\nAfter", "line")).body)).toBe(`One line here\n\n${MD}\n\nAfter`);
    expect(tidy((await put("* one\n* two\n\nAfter", "one")).body)).toBe(`* one\n* two\n\n${MD}\n\nAfter`);
    expect(tidy((await put("> quoted\n\nAfter", "quoted")).body)).toBe(`> quoted\n\n${MD}\n\nAfter`);
    expect(tidy((await put("# Head\n\nAfter", "Head")).body)).toBe(`# Head\n\n${MD}\n\nAfter`);
  });
  it("into an empty note, and one after another", async () => {
    const first = (await verseInto("", null, chip))!;
    expect(first.body.trim()).toBe(MD);
    const next = (await verseInto(first.body, first.place, { ...chip, clipping: { ...clip, words: "Second" } }))!;
    expect(tidy(next.body.trim())).toBe(`${MD}\n\n${MD.replace("Which ones does he mean?", "Second")}`);
  });
  it("a verse added after it stands under it", async () => {
    const first = await put("One\n\nAfter", "One");
    const next = (await verseInto(first.body, first.place, { href: "bible:ROM.5.8", text: "Romans 5:8", markdown: "" }))!;
    expect(tidy(next.body)).toBe(`One\n\n${MD}\n\n[Romans 5:8](bible:ROM.5.8)\n\nAfter`);
  });
  it("a text the editor can't read gets it at its end", async () => {
    expect((await verseInto("a <b\n\n<foo bar", null, chip))!.body).toContain("#clip=");
  });
  it("pasted in a list it stands after it", async () => {
    const { editor } = await headlessNote("* one\n* two");
    editor.update(() => $getRoot().getAllTextNodes()[0]!.getParentOrThrow().append(new ClippingNode(clip)), { discrete: true });
    expect(editor.getEditorState().read(() => $getRoot().getChildren().map((n) => n.getType()))).toEqual(["list", "clipping", "paragraph"]);
  });
  it("from an annotation: its own words and mark", async () => {
    const row = { ...clip, id: "a", text: " Which ones does he mean? ", quote: "heavenly things?" } as never;
    expect(await clippingChip(row, "John 3:12", "WEB")).toEqual(chip);
  });
});

describe("what is on the strip", () => {
  const chapter = {
    translationId: "web", book: "JHN", chapter: 3,
    verses: [1, 2, 3, 4, 5].map((verse) => ({ verse, text: `v${verse} ` + "alpha beta gamma delta ".repeat(5).trim() })),
  } as Chapter;
  const at = (startVerse: number, endVerse = startVerse) => ({ ...clip, startVerse, startWord: 1, endVerse, endWord: 2 });
  it("the verse, its marked words, and about a line on each side", () => {
    const cut = cutFrom(chapter, at(3))!;
    expect(cut.verses).toEqual([{ verse: 3, label: "3", runs: [{ text: "v3", marked: false }, { text: "alpha beta", marked: true }, { text: expect.stringMatching(/^gamma delta alpha/), marked: false }] }]);
    expect(cut.before.length).toBeGreaterThan(35);
    expect(cut.before.length).toBeLessThan(60);
    expect(cut.before).not.toContain("v2");
    expect(cut.after!.text).toMatch(/^v4 alpha/);
    expect(cut.count).toBe(3);
  });
  it("the highlighted words, the pen's, and where they meet", () => {
    const runs = (c: Partial<Clipping>) => cutFrom(chapter, { ...at(3), ...c })!.verses[0].runs.map((r) => [r.text.split(" ").length, r.marked, !!r.lit]);
    expect(runs({ color: "gold" })).toEqual([[1, false, false], [2, true, true], [18, false, false]]);
    expect(runs({ color: "gold", lit: { startVerse: 2, startWord: 3, endVerse: 3, endWord: 4 } })).toEqual([[1, false, true], [2, true, true], [2, false, true], [16, false, false]]);
    expect(cutFrom(chapter, { ...at(2, 5), color: "gold" })!.verses.map((v) => v.runs.filter((r) => r.lit).map((r) => r.text.split(" ").length))).toEqual([[20], [3]]);
  });
  it("the pen: as chosen, else by the verses; none on what is only highlighted", () => {
    expect([penOf(clip), penOf({ ...clip, mark: null }), penOf({ ...clip, mark: null, endVerse: 13 })]).toEqual(["circle", "circle", "bracket"]);
    expect(penOf({ ...clip, mark: null, color: "gold" })).toBeNull();
  });
  it("the highlighter's lines meet, as in the Bible", () => {
    const [a, b] = washOf([{ left: 0, right: 90, top: 5, bottom: 25 }, { left: 0, right: 40, top: 35, bottom: 55 }], 30);
    expect(a.bottom - b.top).toBe(3);
  });
  it("nothing from beyond the chapter; three verses whole, of more the first and last", () => {
    expect(cutFrom(chapter, at(1, 3))).toMatchObject({ before: "", gap: false, verses: [{ verse: 1 }, { verse: 2 }, { verse: 3 }] });
    expect(cutFrom(chapter, at(2, 5))).toMatchObject({ after: null, gap: true, verses: [{ verse: 2 }, { verse: 5 }] });
  });
  it("a verse this text hasn't got: nothing, not a neighbour", () => {
    expect(cutFrom(chapter, at(9))).toBeNull();
  });
  it("tears the same way each time, another way for another", () => {
    expect(tornPaper(300, 200, "a")).toEqual(tornPaper(300, 200, "a"));
    expect(tornPaper(300, 200, "a").paper).not.toBe(tornPaper(300, 200, "b").paper);
  });
  it("words that only wrapped get a loop each; a block of lines one", () => {
    const run = (left: number, right: number, top: number) => ({ left, right, top, bottom: top + 20 });
    const loops = (runs: ReturnType<typeof run>[]) => penMark("circle", runs, { left: 0, right: 300 }, "s").split("M").length - 1;
    expect(loops([run(220, 290, 0), run(0, 60, 30)])).toBe(2);
    expect(loops([run(20, 290, 0), run(0, 260, 30)])).toBe(1);
  });
});
