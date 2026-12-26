// @vitest-environment node
import { $createParagraphNode, $createTextNode, $getRoot } from "lexical";
import { describe, expect, it, vi } from "vitest";
import { clippingMarkdown, type Clipping } from "./clipping";

/** The first clippings (#326), before highlights: an open tab, an app not
 * updated. Its address, as it was; any other was a quote to it. */
const FIRST = /^\/read\/([1-3A-Z][A-Z0-9]{2})\/(\d{1,3})(?:\?[^#]*)?#clip=([\w-]{1,64}),(\d{1,3})\.(\d{1,4})-(\d{1,3})\.(\d{1,4})(?:,([a-z]+))?$/;
vi.mock("./clipping", async (original) => {
  const now = await original<typeof import("./clipping")>();
  type Md = Parameters<typeof now.clippingOfMd>[0];
  const address = (node: Md) => node.children?.[0]?.children?.at(-1)?.url ?? "";
  return { ...now, clippingOfMd: (node: Md) => (FIRST.test(address(node)) ? now.clippingOfMd(node) : null) };
});
const { headlessNote } = await import("./headless-note");

const clip: Clipping = {
  translationId: "9879dbb7cfe39e4d-01", book: "JHN", chapter: 3, startVerse: 12, startWord: 3, endVerse: 13, endWord: 2,
  mark: null, href: "bible:JHN.3.12-13", label: "John 3:12–13", abbr: "WEB", words: "",
};
const lit = { startVerse: 11, startWord: 4, endVerse: 12, endWord: 9 };

describe("the version before highlights", () => {
  it.each([
    ["a highlight", { ...clip, color: "gold" }],
    ["a highlight and a mark", { ...clip, color: "blue", mark: "underline" as const }],
    ["a highlight and an annotation", { ...clip, color: "rose", lit, mark: "circle" as const, words: "Which *ones*\n1. does he mean?" }],
  ])("shows %s as a quote and saves it unharmed", async (_name, c) => {
    const md = clippingMarkdown(c);
    let body = `Before\n\n${md}\n\nAfter`;
    // Written in and saved, twice
    for (const more of ["one", "two"]) {
      const h = await headlessNote(body);
      h.editor.update(() => void $getRoot().append($createParagraphNode().append($createTextNode(more))), { discrete: true });
      expect(h.errors).toEqual([]);
      expect(h.editor.getEditorState().read(() => $getRoot().getChildren().map((n) => n.getType()))).toContain("quote");
      body = h.markdown();
    }
    expect(body.trim()).toBe(`Before\n\n${md}\n\nAfter\n\none\n\ntwo`);
  });
  it("still has its own strips", async () => {
    const h = await headlessNote(clippingMarkdown({ ...clip, words: "a" }));
    expect(h.editor.getEditorState().read(() => $getRoot().getFirstChild()?.getType())).toBe("clipping");
  });
});
