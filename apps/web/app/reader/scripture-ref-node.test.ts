import * as MDX from "@mdxeditor/editor";
import { headingsPlugin, linkPlugin, listsPlugin, markdown$, Realm, rootEditor$ } from "@mdxeditor/editor";
import { $createRangeSelection, $getRoot, $getSelection, $isParagraphNode, $setSelection, type EditorState, type LexicalEditor } from "lexical";
import { describe, expect, it } from "vitest";
import {
  $insertScriptureRef,
  $isScriptureRefNode,
  $linkWords,
  $restoreSelection,
  $unlinkWords,
  $wordsToLink,
  saveSelection,
  scriptureRefPlugin,
} from "./scripture-ref-node";

/** A headless MDXEditor (no DOM): the realm with the plugins the note uses. */
function editorWith(markdown: string) {
  const realm = new Realm();
  const plugins = [
    // corePlugin isn't in MDXEditor's typings, but is its first plugin
    ((MDX as unknown as Record<string, (p: object) => { init: (r: Realm) => void; postInit: (r: Realm) => void }>).corePlugin)({
      initialMarkdown: markdown,
      trim: true,
      onChange: () => {},
      onBlur: () => {},
      onError: (e: unknown) => {
        throw e;
      },
      toMarkdownOptions: { listItemIndent: "one" },
      translation: (_k: string, d: string) => d,
      iconComponentFor: () => null,
      placeholder: "",
      contentEditableClassName: "",
      suppressHtmlProcessing: false,
      additionalLexicalNodes: [],
    }),
    scriptureRefPlugin(),
    linkPlugin(),
    headingsPlugin(),
    listsPlugin(),
  ];
  for (const p of plugins) p.init?.(realm);
  for (const p of plugins) p.postInit?.(realm);
  const editor = realm.getValue(rootEditor$) as LexicalEditor;
  return { realm, editor, markdown: () => realm.getValue(markdown$) };
}

/** Lets Lexical's queued update commit. */
const settle = () => new Promise((r) => setTimeout(r, 0));

function chips(editor: LexicalEditor): { href: string; text: string }[] {
  return editor.getEditorState().read(() => {
    const out: { href: string; text: string }[] = [];
    for (const block of $getRoot().getChildren()) {
      if (!$isParagraphNode(block)) continue;
      for (const n of block.getChildren()) if ($isScriptureRefNode(n)) out.push({ href: n.getHref(), text: n.getTextContent() });
    }
    return out;
  });
}

const BODY = [
  "Moses lifted the serpent ([Num 21,4–9](bible:NUM.21.4-9)); so must the Son of Man be lifted up — [Joh 3,14–15](bible:JHN.3.14-15).",
  "",
  "*God so loved* the world: [John 3:16](bible:JHN.3.16) and see [Isa 52:13–53:12](bible:ISA.52.13-53.12).",
].join("\n");

describe("ScriptureRefNode: markdown round-trip", () => {
  it("imports `bible:` links as chips (not blanked links)", async () => {
    const { editor } = editorWith(BODY);
    await settle();
    expect(chips(editor)).toEqual([
      { href: "bible:NUM.21.4-9", text: "Num 21,4–9" },
      { href: "bible:JHN.3.14-15", text: "Joh 3,14–15" },
      { href: "bible:JHN.3.16", text: "John 3:16" },
      { href: "bible:ISA.52.13-53.12", text: "Isa 52:13–53:12" },
    ]);
  });

  it("exports the body byte for byte", async () => {
    const { markdown } = editorWith(BODY);
    await settle();
    expect(markdown().trim()).toBe(BODY);
  });

  it("leaves other links (and malformed bible: ones) as links", async () => {
    const body = "See [the site](https://example.com) and [odd](bible:XYZ.1.1).";
    const { editor, markdown } = editorWith(body);
    await settle();
    expect(chips(editor)).toEqual([]);
    expect(markdown().trim()).toContain("[the site](https://example.com)");
  });

  it("serializes to JSON and back (copy/paste)", async () => {
    const { editor } = editorWith("[Joh 3,16](bible:JHN.3.16)");
    await settle();
    const json = editor.getEditorState().toJSON();
    const again = editor.parseEditorState(json);
    const found = again.read(() =>
      $getRoot()
        .getAllTextNodes()
        .map((n) => n.getTextContent()),
    );
    expect(JSON.stringify(json)).toContain('"href":"bible:JHN.3.16"');
    expect(found).toEqual([]);
    expect(again.read(() => $getRoot().getTextContent())).toBe("Joh 3,16");
  });
});

describe("a chip tagged with a mark (#216)", () => {
  const id = "0b7c1d2e-3f40-4a5b-8c6d-7e8f9a0b1c2d";
  const marks = (editor: LexicalEditor) => marksIn(editor.getEditorState());
  const marksIn = (state: EditorState) =>
    state.read(() => {
      const out: unknown[] = [];
      for (const block of $getRoot().getChildren())
        if ($isParagraphNode(block)) for (const n of block.getChildren()) if ($isScriptureRefNode(n)) out.push(n.getMark());
      return out;
    });

  it("reads the mark from the title and writes it back byte for byte", async () => {
    const body = `Loved: [Joh 3,16](bible:JHN.3.16 "mark:hl:${id}") and [Joh 3,3](bible:JHN.3.3 "mark:pen:${id}").`;
    const { editor, markdown } = editorWith(body);
    await settle();
    expect(marks(editor)).toEqual([
      { kind: "highlight", id },
      { kind: "annotation", id },
    ]);
    expect(markdown().trim()).toBe(body);
  });

  it("an old body (no title) stays a plain chip; other titles are dropped, the verse kept", async () => {
    const { editor, markdown } = editorWith('[Joh 3,16](bible:JHN.3.16) [Sl 23](bible:PSA.23 "x")');
    await settle();
    expect(marks(editor)).toEqual([null, null]);
    expect(markdown().trim()).toBe("[Joh 3,16](bible:JHN.3.16) [Sl 23](bible:PSA.23)");
  });

  it("$insertScriptureRef tags it", async () => {
    const { editor, markdown } = editorWith("See");
    await settle();
    editor.update(() => {
      $restoreSelection(null);
      $insertScriptureRef("bible:JHN.3.16", "Joh 3,16", { kind: "highlight", id });
    });
    await settle();
    expect(markdown().trim()).toBe(`See [Joh 3,16](bible:JHN.3.16 "mark:hl:${id}")`);
  });

  it("JSON carries the mark; a v1 node (no mark) still imports", async () => {
    const { editor } = editorWith(`[Joh 3,16](bible:JHN.3.16 "mark:hl:${id}")`);
    await settle();
    const json = editor.getEditorState().toJSON();
    const chip = JSON.stringify(json).match(/\{[^{}]*"type":"scripture-ref"[^{}]*\{[^{}]*\}[^{}]*\}/)?.[0];
    expect(chip && JSON.parse(chip)).toMatchObject({ version: 3, href: "bible:JHN.3.16", mark: { kind: "highlight", id } });
    expect(marksIn(editor.parseEditorState(json))).toEqual([{ kind: "highlight", id }]);
    const v1 = editor.parseEditorState(JSON.stringify(json).replace(chip!, JSON.stringify({ ...JSON.parse(chip!), version: 1, mark: undefined })));
    expect(marksIn(v1)).toEqual([null]);
  });
});

describe("a chip copied from paper", () => {
  const BODY = 'See [v. 5](bible:LEV.14.5 "written") and [3 Mos 14,5](bible:LEV.14.5).';
  const written = (state: EditorState) =>
    state.read(() =>
      $getRoot()
        .getChildren()
        .flatMap((b) => ($isParagraphNode(b) ? b.getChildren() : []))
        .filter($isScriptureRefNode)
        .map((n) => [n.getTextContent(), n.isWritten()]),
    );

  it("keeps its words and title byte for byte", async () => {
    const { editor, markdown } = editorWith(BODY);
    await settle();
    expect(written(editor.getEditorState())).toEqual([
      ["v. 5", true],
      ["3 Mos 14,5", false],
    ]);
    expect(markdown().trim()).toBe(BODY);
  });

  it("through copy and paste; a v2 node is an ordinary chip", async () => {
    const { editor } = editorWith(BODY);
    await settle();
    const json = JSON.stringify(editor.getEditorState().toJSON());
    expect(written(editor.parseEditorState(json))[0]).toEqual(["v. 5", true]);
    expect(written(editor.parseEditorState(json.replaceAll(',"written":true', "").replaceAll('"version":3', '"version":2')))[0]).toEqual(["v. 5", false]);
  });
});

describe("words linked to a verse", () => {
  /** `from`…`to`, each "text node, offset"; backwards too. */
  async function link(body: string, from: [number, number], to: [number, number], href = "bible:JHN.3.16") {
    const note = editorWith(body);
    await settle();
    let can: string | undefined;
    note.editor.update(() => {
      const all = $getRoot().getAllTextNodes();
      const sel = $createRangeSelection();
      sel.anchor.set(all[from[0]].getKey(), from[1], "text");
      sel.focus.set(all[to[0]].getKey(), to[1], "text");
      $setSelection(sel);
      can = $wordsToLink($getSelection())?.words;
      $linkWords(href);
    });
    await settle();
    return { ...note, can, body: note.markdown().trim() };
  }

  it("the words stay, in the middle of a line and dragged backwards", async () => {
    expect((await link("God loved us first", [0, 4], [0, 12])).body).toBe('God [loved us](bible:JHN.3.16 "written") first');
    expect((await link("God loved us first", [0, 12], [0, 4])).body).toBe('God [loved us](bible:JHN.3.16 "written") first');
  });
  it("a space taken along stays outside; a chapter works; in a list and a heading", async () => {
    expect((await link("God loved us first", [0, 4], [0, 13], "bible:PSA.23")).body).toBe('God [loved us](bible:PSA.23 "written") first');
    expect((await link("* one\n* two", [1, 0], [1, 3])).body).toBe('* one\n* [two](bible:JHN.3.16 "written")');
    expect((await link("# On love", [0, 0], [0, 7])).body).toBe('# [On love](bible:JHN.3.16 "written")');
  });
  it("bold words stay bold, also beside bold ones, and open so again", async () => {
    const all = await link("**God loved us** first", [0, 0], [0, 12]);
    expect(all.body).toBe('**[God loved us](bible:JHN.3.16 "written")** first');
    const again = editorWith(all.body);
    await settle();
    expect(again.markdown().trim()).toBe(all.body);
    expect((await link("**God loved us** first", [0, 4], [0, 9])).body).toBe('**God [loved](bible:JHN.3.16 "written") us** first');
  });
  it("from the edge of the text before, to the edge of the one after", async () => {
    expect((await link("A **bold thought** on love", [0, 2], [2, 0])).body).toBe('A **[bold thought](bible:JHN.3.16 "written")** on love');
  });
  it("a line taken whole ends at the next one's start; two lines can't be linked", async () => {
    expect(await link("One line\n\nTwo", [0, 0], [1, 0])).toMatchObject({ can: "One line", body: '[One line](bible:JHN.3.16 "written")\n\nTwo' });
    expect(await link("One line\n\nTwo", [0, 0], [1, 2])).toMatchObject({ can: undefined, body: "One line\n\nTwo" });
  });
  it("unlinked, they are words again", async () => {
    const { editor, markdown } = await link("**God loved us** first", [0, 0], [0, 12]);
    editor.update(() => {
      const [p] = $getRoot().getChildren();
      if ($isParagraphNode(p)) p.getChildren().filter($isScriptureRefNode).forEach($unlinkWords);
    });
    await settle();
    expect(markdown().trim()).toBe("**God loved us** first");
  });
});

describe("a verse whose text stands in the note", () => {
  const id = "0b7c1d2e-3f40-4a5b-8c6d-7e8f9a0b1c2d";
  it("is kept in the title, beside what else it says; never the text", async () => {
    const body = `[Joh 3,16](bible:JHN.3.16 "shown") [v. 5](bible:LEV.14.5 "written shown") [Joh 3,3](bible:JHN.3.3 "mark:hl:${id} shown")`;
    const { editor, markdown } = editorWith(body);
    await settle();
    expect(markdown().trim()).toBe(body);
    const json = JSON.stringify(editor.getEditorState().toJSON());
    expect(json.match(/"shown":true/g)).toHaveLength(3);
    const again = editor.parseEditorState(json);
    expect(JSON.stringify(again.toJSON())).toBe(json);
  });
  it("on and off", async () => {
    const { editor, markdown } = editorWith("[Joh 3,16](bible:JHN.3.16)");
    await settle();
    const set = (shown: boolean) =>
      editor.update(() => {
        const [p] = $getRoot().getChildren();
        if ($isParagraphNode(p)) p.getChildren().filter($isScriptureRefNode).forEach((n) => n.setShown(shown));
      });
    set(true);
    await settle();
    expect(markdown().trim()).toBe('[Joh 3,16](bible:JHN.3.16 "shown")');
    set(false);
    await settle();
    expect(markdown().trim()).toBe("[Joh 3,16](bible:JHN.3.16)");
  });
});

describe("inserting a chip at a saved selection", () => {
  it("lands where the caret was, even after the selection moved away", async () => {
    const { editor, markdown } = editorWith("Grace and peace.");
    await settle();
    // Caret after "Grace" (as when the toolbar button is pressed)
    editor.update(() => {
      const text = $getRoot().getAllTextNodes()[0];
      text.select(5, 5);
    });
    await settle();
    const saved = saveSelection(editor);
    // Focus leaves (dialog): the editor's selection goes
    editor.update(() => $getRoot().selectStart());
    await settle();
    editor.update(() => {
      $restoreSelection(saved);
      $insertScriptureRef("bible:ROM.1.7", "Rom 1,7");
    });
    await settle();
    expect(markdown().trim()).toBe("Grace [Rom 1,7](bible:ROM.1.7) and peace.");
  });

  it("goes to the end of the note with no selection", async () => {
    const { editor, markdown } = editorWith("Grace");
    await settle();
    editor.update(() => {
      $restoreSelection(null);
      $insertScriptureRef("bible:ROM.1.7", "Rom 1,7");
    });
    await settle();
    expect(markdown().trim()).toBe("Grace [Rom 1,7](bible:ROM.1.7)");
  });

  it("after a full stop, a space before it (#277)", async () => {
    const { editor, markdown } = editorWith("Believing.");
    await settle();
    editor.update(() => {
      $restoreSelection(null);
      $insertScriptureRef("bible:ROM.8.28", "Rom 8,28");
    });
    await settle();
    expect(markdown().trim()).toBe("Believing. [Rom 8,28](bible:ROM.8.28)");
  });

  it("one after another, a space between them", async () => {
    const { editor, markdown } = editorWith("See");
    await settle();
    for (const n of [7, 8]) {
      editor.update(() => {
        if (n === 7) $restoreSelection(null);
        $insertScriptureRef(`bible:ROM.1.${n}`, `Rom 1,${n}`);
      });
      await settle();
    }
    expect(markdown().trim()).toBe("See [Rom 1,7](bible:ROM.1.7) [Rom 1,8](bible:ROM.1.8)");
  });

  it("after a space, no second one", async () => {
    const { editor, markdown } = editorWith("See it");
    await settle();
    editor.update(() => $getRoot().getAllTextNodes()[0].select(4, 4));
    editor.update(() => $insertScriptureRef("bible:ROM.1.7", "Rom 1,7"));
    await settle();
    expect(markdown().trim()).not.toContain("  ");
  });

  it("before a word, a space separates them", async () => {
    const { editor, markdown } = editorWith("See it");
    await settle();
    editor.update(() => $getRoot().getAllTextNodes()[0].select(4, 4));
    editor.update(() => $insertScriptureRef("bible:ROM.1.7", "Rom 1,7"));
    await settle();
    expect(markdown().trim()).toBe("See [Rom 1,7](bible:ROM.1.7) it");
  });

  it("a saved selection whose text is gone falls back to the end", async () => {
    const { editor, markdown } = editorWith("One\n\nTwo");
    await settle();
    editor.update(() => $getRoot().getAllTextNodes()[0].select(3, 3));
    await settle();
    const saved = saveSelection(editor);
    editor.update(() => $getRoot().getFirstChild()?.remove());
    await settle();
    editor.update(() => {
      $restoreSelection(saved);
      $insertScriptureRef("bible:PSA.23", "Sl 23");
    });
    await settle();
    expect(markdown().trim()).toBe("Two [Sl 23](bible:PSA.23)");
  });
});
