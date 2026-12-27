import type { PaperCheck } from "@biblestdy/shared";
import { $createParagraphNode, $createTextNode, $getRoot, $getSelection, $isElementNode, $isRangeSelection, type LexicalEditor } from "lexical";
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

/** The nth block, by hand. */
function edit(editor: LexicalEditor, fn: () => void) {
  editor.update(fn, { discrete: true });
}
const blocks = (editor: LexicalEditor) => editor.getEditorState().read(() => $getRoot().getChildren().map((n) => n.getTextContent()));
/** An empty line after the nth block, with the caret in it. */
function newLine(editor: LexicalEditor, after: number) {
  edit(editor, () => {
    const line = $createParagraphNode();
    $getRoot().getChildAtIndex(after)!.insertAfter(line);
    line.select();
  });
  return editor.getEditorState()._selection!.clone();
}
/** What someone goes on typing, at the caret. */
const type = (editor: LexicalEditor, words: string) =>
  edit(editor, () => {
    const s = $getSelection();
    if ($isRangeSelection(s)) s.insertText(words);
  });
const caretAt = (editor: LexicalEditor) =>
  editor.getEditorState().read(() => {
    const s = $getSelection();
    return $isRangeSelection(s) ? { in: s.anchor.getNode().getTopLevelElement()?.getTextContent(), at: s.anchor.offset } : null;
  });

describe("a page that arrives while someone writes", () => {
  it("goes after the paragraph it was asked from, not where the caret is by now", async () => {
    const { text, editor } = await note("One.\n\nTwo.\n\nThree.");
    text.remember(caretIn(editor, 0, 2));
    const place = text.mark(() => {});
    text.remember(caretIn(editor, 2, 3));
    expect(text.insertAt("Copied.", place)?.markdown).toBe("One.\n\nCopied.\n\nTwo.\n\nThree.");
    expect(caretAt(editor)).toEqual({ in: "Three.", at: 3 });
    type(editor, "!");
    expect(blocks(editor)).toEqual(["One.", "Copied.", "Two.", "Thr!ee."]);
  });

  it("the same when that paragraph was written on, moved down or made a heading", async () => {
    const { text, editor } = await note("One.\n\nTwo.");
    const places: unknown[] = [];
    text.remember(caretIn(editor, 0, 4));
    const place = text.mark((p) => places.push(p));
    type(editor, " And more.");
    edit(editor, () => {
      const p = $createParagraphNode().append($createTextNode("Zero."));
      $getRoot().getFirstChild()!.insertBefore(p);
    });
    expect(places).toHaveLength(2);
    expect(places[1]).toMatchObject({ index: 1 });
    expect(text.insertAt("Copied.", place)?.markdown).toBe("Zero.\n\nOne. And more.\n\nCopied.\n\nTwo.");
  });

  it("that paragraph deleted: at the end; brought back: after it", async () => {
    const { text, editor } = await note("One.\n\nTwo.");
    text.remember(caretIn(editor, 0, 1));
    const place = text.mark(() => {});
    const before = editor.getEditorState();
    edit(editor, () => $getRoot().getFirstChild()!.remove());
    expect(text.insertAt("Copied.", place)?.markdown).toBe("Two.\n\nCopied.");
    editor.setEditorState(before);
    expect(text.insertAt("Copied.", place)?.markdown).toBe("One.\n\nCopied.\n\nTwo.");
  });

  it("after a reload it is known by its words, the nearest of several", async () => {
    const first = await note("Same.\n\nTwo.\n\nSame.\n\nFour.");
    first.text.remember(caretIn(first.editor, 2, 1));
    const place = first.text.mark(() => {});
    expect(JSON.stringify(place)).not.toContain("Same");
    const again = await note("Same.\n\nTwo.\n\nSame.\n\nFour.");
    expect(again.text.mark(() => {}, place)).toEqual(place);
    expect(again.text.insertAt("Copied.", place)?.markdown).toBe("Same.\n\nTwo.\n\nSame.\n\nCopied.\n\nFour.");
  });

  it("found again after a remount, it is followed from there", async () => {
    const first = await note("One.\n\nTwo.");
    first.text.remember(caretIn(first.editor, 0, 1));
    const place = first.text.mark(() => {});
    const again = await note("One.\n\nTwo.");
    const told: unknown[] = [];
    again.text.mark((p) => told.push(p), place);
    caretIn(again.editor, 0, 4);
    type(again.editor, " More.");
    expect(told).toHaveLength(1);
    expect(again.text.insertAt("Copied.", null)?.markdown).toBe("One. More.\n\nCopied.\n\nTwo.");
  });

  it("no place at all, or one nobody knows: at the end", async () => {
    const { text } = await note("One.\n\nTwo.");
    expect(text.insertAt("Copied.", { hash: "x", index: 0 })?.markdown).toBe("One.\n\nTwo.\n\nCopied.");
  });

  it("an empty line with the caret in it stays, under the page", async () => {
    const { text, editor } = await note("One.\n\nTwo.");
    text.remember(newLine(editor, 0));
    const place = text.mark(() => {});
    text.insertAt("Copied.", place);
    expect(blocks(editor)).toEqual(["One.", "Copied.", "", "Two."]);
    type(editor, "On.");
    expect(blocks(editor)).toEqual(["One.", "Copied.", "On.", "Two."]);
  });

  it("an empty line left behind is used up", async () => {
    const { text, editor } = await note("One.\n\nTwo.");
    text.remember(newLine(editor, 0));
    const place = text.mark(() => {});
    caretIn(editor, 1, 2);
    text.insertAt("Copied.", place);
    expect(blocks(editor)).toEqual(["One.", "Copied.", "Two."]);
    expect(caretAt(editor)).toEqual({ in: "Two.", at: 2 });
  });

  it("an empty line is known after a reload by what it followed", async () => {
    const first = await note("One.\n\nTwo.");
    first.text.remember(newLine(first.editor, 0));
    const place = first.text.mark(() => {});
    const again = await note("One.\n\nTwo.");
    expect(again.text.insertAt("Copied.", place)?.markdown).toBe("One.\n\nCopied.\n\nTwo.");
  });

  it("a blank note: the page, and the line to write on", async () => {
    const { text, editor } = await note("");
    edit(editor, () => {
      const line = $getRoot().getFirstChild();
      if ($isElementNode(line)) line.select();
    });
    expect(text.insertAt("Copied.", null)?.markdown).toBe("Copied.");
    type(editor, "Mine.");
    expect(blocks(editor)).toEqual(["Copied.", "Mine."]);
  });

  it("can be taken out after writing elsewhere, and only it goes", async () => {
    const { text, editor, markdown } = await note("One.\n\nTwo.");
    text.remember(caretIn(editor, 0, 4));
    text.insertAt("## Page\n\nCopied.", text.mark(() => {}));
    type(editor, " More.");
    expect(text.inserted()).toBe("whole");
    expect(text.undoInsert()).toBe("One. More.\n\nTwo.");
    expect(caretAt(editor)).toEqual({ in: "One. More.", at: 10 });
    expect(text.inserted()).toBe("gone");
    expect(text.undoInsert()).toBeNull();
    expect(markdown()).toBe("One. More.\n\nTwo.");
  });

  it("written in, it stays", async () => {
    const { text, editor, markdown } = await note("One.");
    text.insertAt("Copied.", null);
    caretIn(editor, 1, 6);
    type(editor, " Mine");
    expect(text.inserted()).toBe("edited");
    expect(text.undoInsert()).toBeNull();
    expect(markdown()).toContain("Mine");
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
