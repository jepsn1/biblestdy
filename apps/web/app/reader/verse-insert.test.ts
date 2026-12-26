// @vitest-environment node
import { $getRoot, $getSelection, $isElementNode, $isTextNode, type LexicalNode } from "lexical";
import { describe, expect, it } from "vitest";
import { headlessNote, verseInto } from "./headless-note";
import type { NotePlace } from "./note-place";
import { withWords } from "./verse-chip";
import { $caretTo, $placeOf } from "./verse-insert";

const chip = { href: "bible:JHN.3.16", text: "John 3:16", markdown: "[John 3:16](bible:JHN.3.16)" };
const [M, OTHER] = [chip.markdown, "[Romans 5:8](bible:ROM.5.8)"];
const romans = { href: "bible:ROM.5.8", text: "Romans 5:8", markdown: OTHER };

/** The caret after `words` in `body`, as the writer left it. */
async function stoppedAfter(body: string, words: string): Promise<NotePlace | null> {
  const { editor } = await headlessNote(body);
  let place: NotePlace | null = null;
  editor.update(
    () => {
      const walk = (n: LexicalNode): boolean => {
        const i = $isTextNode(n) ? n.getTextContent().indexOf(words) : -1;
        if ($isTextNode(n) && i >= 0) return !!n.select(i + words.length, i + words.length);
        return $isElementNode(n) && n.getChildren().some(walk);
      };
      expect(walk($getRoot())).toBe(true);
      place = $placeOf($getSelection());
    },
    { discrete: true },
  );
  return place;
}
const put = async (body: string, words: string) => (await verseInto(body, await stoppedAfter(body, words), chip))?.body;

describe("a verse goes in where the writer stopped", () => {
  it("at the end of a line, in the middle of one, after a word the caret stands in", async () => {
    expect(await put("Love gives.\n\nAnd then", "gives.")).toBe(`Love gives. ${M}\n\nAnd then`);
    expect(await put("God loved us first", "loved")).toBe(`God loved ${M} us first`);
    expect(await put("God loved us first", "lov")).toBe(`God loved ${M} us first`);
  });
  it("in a list, a heading, and beside bold words", async () => {
    expect(await put("* one\n* two\n* three", "two")).toBe(`* one\n* two ${M}\n* three`);
    expect(await put("# On love\n\ntext", "love")).toBe(`# On love ${M}\n\ntext`);
    expect(await put("He is **very** kind", "very")).toMatch(/^He is \*\*very\*\* \[John 3:16\]\(bible:JHN\.3\.16\) kind$/);
  });
  it("no place kept: a line of its own at the end", async () => {
    expect((await verseInto("Love gives.", null, chip))?.body).toBe(`Love gives.\n\n${M}`);
    expect((await verseInto("", null, chip))?.body).toBe(M);
  });
  it("on the empty line the writer had made", async () => {
    const line: NotePlace = { block: 1, line: true, at: 0, after: "" };
    expect((await verseInto("One\n\nTwo", line, chip))?.body).toBe(`One\n\n${M}\n\nTwo`);
    expect((await verseInto("One", { ...line, block: 0 }, chip))?.body).toBe(`${M}\n\nOne`);
  });
  it("several, one after the other", async () => {
    const first = await verseInto("He gave", await stoppedAfter("He gave", "gave"), chip);
    const second = await verseInto(first!.body, first!.place, romans);
    expect(second?.body).toBe(`He gave ${M} ${OTHER}`);
    expect(await verseInto(second!.body, second!.place, romans)).toBeNull(); // the same one again
    expect((await verseInto(second!.body, second!.place, chip))?.body).toBe(`He gave ${M} ${OTHER} ${M}`);
  });
  it("the note was written in elsewhere: by its words, else the end", async () => {
    const place = await stoppedAfter("Love gives.\n\nAnd then", "gives.");
    expect((await verseInto("New first line\n\nLove gives.\n\nAnd then", place, chip))?.body).toBe(`New first line\n\nLove gives. ${M}\n\nAnd then`);
    expect((await verseInto("All new", place, chip))?.body).toBe(`All new\n\n${M}`);
  });
  it("an annotation's words come with it: short ones in the line, long ones on their own", async () => {
    const place = (body: string, words: string) => stoppedAfter(body, words);
    const said = async (body: string, words: string, text: string) => (await verseInto(body, await place(body, words), withWords(chip, chip.text, text)))?.body;
    expect(await said("Love gives. And then", "gives.", "so much")).toBe(`Love gives. ${M} so much And then`);
    expect(await said("God loved us", "loved", "so much")).toBe(`God loved ${M} so much us`);
    expect(await said("One", "One", "so *much* [x]")).toBe(`One ${M} so \\*much\\* \\[x]`);
    expect(await said("Love gives. And then\n\nLast", "gives.", "one\n\n1. two\n")).toBe(`Love gives. ${M}\n\none\n\n1\\. two\n\nAnd then\n\nLast`);
    expect(await said("* one\n* two", "one", "a\nb")).toBe(`* one ${M}\n* a\n* b\n* two`);
    expect(await said("# On love\n\ntext", "On", "a\nb")).toBe(`# On ${M} love\n\na\n\nb\n\ntext`);
    expect((await verseInto("", null, withWords(chip, chip.text, "a\nb")))?.body).toBe(`${M}\n\na\n\nb`);
    const long = "word ".repeat(20).trim();
    expect(await said("One", "One", long)).toBe(`One ${M}\n\n${long}`);
  });
  it("the very same verse again, with words, is not refused; a place without a verse is named", async () => {
    const once = await verseInto("One", await stoppedAfter("One", "One"), chip);
    expect((await verseInto(once!.body, once!.place, withWords(chip, chip.text, "mine")))?.body).toBe(`One ${M} ${M} mine`);
    expect((await verseInto("One", await stoppedAfter("One", "One"), withWords(null, "Psalm 3 title", "mine")))?.body).toBe("One Psalm 3 title mine");
  });
  it("writing goes on after an annotation's words", async () => {
    const first = await verseInto("One", await stoppedAfter("One", "One"), withWords(chip, chip.text, "a\nb"));
    expect((await verseInto(first!.body, first!.place, romans))?.body).toBe(`One ${M}\n\na\n\nb ${OTHER}`);
  });
  it("a text the editor can't read keeps every letter", async () => {
    const odd = "a <b\n\n<foo bar";
    expect((await verseInto(odd, null, chip))?.body).toContain(M);
    expect((await verseInto(odd, null, chip))?.body.startsWith("a ")).toBe(true);
  });
  it("the caret comes back after the verse", async () => {
    const after = await verseInto("He gave. Then", await stoppedAfter("He gave. Then", "gave."), chip);
    const { editor } = await headlessNote(after!.body);
    editor.update(() => $caretTo(after!.place), { discrete: true });
    expect(editor.getEditorState().read(() => $placeOf($getSelection()))).toEqual(after!.place);
    expect(after!.place?.after).toBe("He gave. John 3:16");
  });
});
