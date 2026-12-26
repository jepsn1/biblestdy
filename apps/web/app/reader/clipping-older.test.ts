// @vitest-environment node
import { realmPlugin } from "@mdxeditor/editor";
import { $createParagraphNode, $createTextNode, $getRoot } from "lexical";
import { expect, it, vi } from "vitest";
import { clippingMarkdown, type Clipping } from "./clipping";

/** The editor as it was before clippings: an open tab, an app not updated. */
vi.mock("./clipping-node", () => ({ clippingPlugin: realmPlugin({}), $isClippingNode: () => false, $putClippings: () => {} }));
const { headlessNote } = await import("./headless-note");

const clip: Clipping = {
  translationId: "9879dbb7cfe39e4d-01", book: "JHN", chapter: 3, startVerse: 12, startWord: 19, endVerse: 13, endWord: 2,
  mark: null, href: "bible:JHN.3.12-13", label: "John 3:12–13", abbr: "WEB", words: "Which *ones*\n1. does he mean?\n\nAnd why",
};

it("an older version of the app saves the note without harming a clipping", async () => {
  const md = clippingMarkdown(clip);
  let body = `Before\n\n${md}\n\nAfter`;
  // Written in and saved, twice
  for (const more of ["one", "two"]) {
    const h = await headlessNote(body);
    h.editor.update(() => void $getRoot().append($createParagraphNode().append($createTextNode(more))), { discrete: true });
    expect(h.editor.getEditorState().read(() => $getRoot().getChildren().map((n) => n.getType()))).toContain("quote");
    body = h.markdown();
  }
  expect(body.trim()).toBe(`Before\n\n${md}\n\nAfter\n\none\n\ntwo`);
});
