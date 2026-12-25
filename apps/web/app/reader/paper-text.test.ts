import type { PaperCheck } from "@biblestdy/shared";
import { $getRoot, type LexicalEditor } from "lexical";
import { describe, expect, it } from "vitest";
import { headlessNote } from "./headless-note";
import { locateQuote, paperText } from "./paper-text";

const check = (quote: string, before = "", after = ""): PaperCheck => ({
  id: "c",
  kind: "word",
  pageId: "p",
  quote,
  before,
  after,
  alternatives: [],
  done: false,
});

async function note(markdown: string) {
  const n = await headlessNote(markdown);
  return { ...n, text: paperText(n.realm, n.editor) };
}

/** The caret at `offset` of the note's nth text. */
function caretIn(editor: LexicalEditor, nth: number, offset: number) {
  editor.update(() => void $getRoot().getAllTextNodes()[nth].select(offset, offset), { discrete: true });
  return editor.getEditorState()._selection!.clone();
}

describe("putting a page into a note", () => {
  it("without a caret it goes at the end, and the change is told", async () => {
    const { text, changes } = await note("Before.");
    expect(text.insert("## Page\n\nCopied.")?.markdown).toBe("Before.\n\n## Page\n\nCopied.");
    expect(changes.at(-1)).toEqual({ markdown: "Before.\n\n## Page\n\nCopied.", opening: false });
  });

  it("after the caret's paragraph, never splitting it", async () => {
    const { text, editor } = await note("One two.\n\nThree.");
    text.remember(caretIn(editor, 0, 4));
    expect(text.insert("Copied.")?.markdown).toBe("One two.\n\nCopied.\n\nThree.");
  });

  it("selected words stay", async () => {
    const { text, editor } = await note("One two.\n\nThree.");
    editor.update(() => void $getRoot().getAllTextNodes()[0].select(0, 3), { discrete: true });
    text.remember(editor.getEditorState()._selection!.clone());
    expect(text.insert("Copied.")?.markdown).toBe("One two.\n\nCopied.\n\nThree.");
  });

  it("after the whole list the caret is in", async () => {
    const { text, editor } = await note("* one\n* two\n\nEnd.");
    text.remember(caretIn(editor, 0, 1));
    expect(text.insert("Copied.")?.markdown).toBe("* one\n* two\n\nCopied.\n\nEnd.");
  });

  it("a caret whose paragraph is gone: at the end", async () => {
    const { text, editor } = await note("One.\n\nTwo.");
    text.remember(caretIn(editor, 0, 1));
    editor.update(() => $getRoot().getFirstChild()?.remove(), { discrete: true });
    expect(text.insert("Copied.")?.markdown).toBe("Two.\n\nCopied.");
  });

  it("fills a blank note", async () => {
    const { text, editor } = await note("");
    expect(text.insert("Copied.\n\n* a\n* b")?.markdown).toBe("Copied.\n\n* a\n* b");
    expect(editor.getEditorState().read(() => $getRoot().getChildrenSize())).toBe(2);
  });

  it("keeps verse links as written", async () => {
    const { text } = await note("Before.");
    expect(text.insert('See [v. 5](bible:LEV.14.5 "written").')?.markdown).toBe('Before.\n\nSee [v. 5](bible:LEV.14.5 "written").');
  });

  it("text the editor can't read changes nothing", async () => {
    const { text, markdown } = await note("Before.");
    expect(text.insert("a <b")).toBeNull();
    expect(text.insert("   ")).toBeNull();
    expect(markdown()).toBe("Before.");
  });

  it("is taken back until something is edited", async () => {
    const { text, editor, markdown, changes } = await note("Before.");
    text.insert("Copied.");
    expect(text.undoInsert()).toBe("Before.");
    expect(changes.at(-1)?.markdown).toBe("Before.");
    expect(text.undoInsert()).toBeNull();

    text.insert("Copied.");
    editor.update(() => $getRoot().getAllTextNodes()[0].setTextContent("Edited."), { discrete: true });
    expect(text.undoInsert()).toBeNull();
    expect(markdown()).toBe("Edited.\n\nCopied.");
  });
});

describe("finding a check's words", () => {
  const text = "The bird is clean. Another bird is not. A bird flies";

  it("needs the words and what stood around them", () => {
    expect(locateQuote(text, check("bird", "is clean. Another ", " is not."))).toEqual({ start: 27, end: 31 });
    expect(locateQuote(text, check("fish", "Another ", " is not."))).toBeNull();
  });

  it("one side is enough when the other was corrected", () => {
    expect(locateQuote(text, check("bird", "is dirty. Another ", " is not. A"))).toEqual({ start: 27, end: 31 });
  });

  it("never guesses", () => {
    expect(locateQuote(text, check("bird"))).toBeNull(); // three of them
    expect(locateQuote(text, check("bird", "elsewhere entirely ", " in another place"))).toBeNull();
    expect(locateQuote("one bird", check("bird", "a completely different ", " text"))).toBeNull();
    expect(locateQuote(text, check(""))).toBeNull();
  });

  it("across blocks, emphasis and list items", async () => {
    const { text } = await note("# Head\n\nThe **clean** bird\n\n* and the cedar\n* tree");
    expect(text.find(check("clean", "Head The ", " bird and"))).toBeTruthy();
    expect(text.find(check("cedar", "bird - and the ", " tree"))).toBeTruthy();
    expect(text.find(check("clean bird", "Head The ", " and the"))).toBeTruthy();
  });
});

describe("answering a check", () => {
  it("replaces only those words, in their own emphasis", async () => {
    const { text, changes } = await note("The bird and the **bird** flew.");
    expect(text.replace(check("bird", "and the ", " flew"), "fish")).toBe("The bird and the **fish** flew.");
    expect(changes.at(-1)?.markdown).toBe("The bird and the **fish** flew.");
  });

  it("links a verse, the words as written", async () => {
    const { text } = await note("See v. 5 today.");
    expect(text.replace(check("v. 5", "See ", " today"), '[v. 5](bible:LEV.14.5 "written")')).toBe(
      'See [v. 5](bible:LEV.14.5 "written") today.',
    );
  });

  it("the next check is still found, its neighbour corrected", async () => {
    const { text } = await note("Take a clean brid and a cedr tree.");
    expect(text.replace(check("brid", "Take a clean ", " and a cedr tree."), "bird")).toContain("clean bird and");
    expect(text.replace(check("cedr", "Take a clean brid and a ", " tree."), "cedar")).toBe("Take a clean bird and a cedar tree.");
  });

  it("words that would read as markdown stay words", async () => {
    const { text } = await note("See x here.");
    expect(text.replace(check("x", "See ", " here"), "1. Mos")).toBe("See 1. Mos here.");
  });

  it("not found: nothing changes", async () => {
    const { text, markdown, changes } = await note("The bird.");
    expect(text.replace(check("fish", "The ", ""), "bird")).toBeNull();
    expect(markdown()).toBe("The bird.");
    expect(changes.filter((c) => !c.opening)).toEqual([]);
  });
});
