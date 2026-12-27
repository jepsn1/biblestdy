import { describe, expect, it } from "vitest";
import { holdsPage, holdsText, insertion, plainMarkdown } from "./insert-text";

describe("holdsText", () => {
  const page = '## Renhed\n\n* rene fugle, jf. [v. 5](bible:LEV.14.5 "written")\n* <u>blod</u> → vand';
  it("knows the page however the editor spells it", () => {
    expect(holdsText(`Før.\n\n## Renhed\n\n- rene fugle, jf\\. [v. 5](bible:LEV.14.5)\n- <u>blod</u> → vand\n\nEfter.`, page)).toBe(true);
  });
  it("misses a word that is missing", () => {
    expect(holdsText("## Renhed\n\n* rene fugle, jf. v. 5\n* vand", page)).toBe(false);
    expect(holdsText("", page)).toBe(false);
  });
});

describe("insertion", () => {
  const result = { title: "Renhed", markdown: "## Renhed\n\nTo fugle." };
  it("names a blank note after the page, once", () => {
    expect(insertion(result, { title: " ", body: "" })).toEqual({ title: "Renhed", markdown: "To fugle." });
  });
  it("leaves a note that has something in it its own title", () => {
    expect(insertion(result, { title: "", body: "x" })).toEqual({ markdown: result.markdown });
    expect(insertion(result, { title: "Min", body: "" })).toEqual({ markdown: result.markdown });
  });
  it("keeps a heading with a verse in it, for its link", () => {
    const linked = { title: "Joh 3", markdown: "## [Joh 3](bible:JHN.3)\n\nTo fugle." };
    expect(insertion(linked, { title: "", body: "" })).toEqual({ title: "Joh 3", markdown: linked.markdown });
    expect(holdsPage({ title: "Joh 3", body: linked.markdown }, linked)).toBe(true);
  });
  it("keeps a first heading that says something else", () => {
    expect(insertion({ ...result, title: "3 Mos 14" }, { title: "", body: "" }).markdown).toBe(result.markdown);
  });
});

describe("holdsPage", () => {
  const result = { title: "Renhed", markdown: "## Renhed\n\nTo fugle." };
  it("finds the heading in the text, or as a once blank note's title", () => {
    expect(holdsPage({ title: "Min", body: "Før.\n\n## Renhed\n\nTo fugle." }, result)).toBe(true);
    expect(holdsPage({ title: "Renhed", body: "To fugle." }, result)).toBe(true);
    expect(holdsPage({ title: "Renhed", body: "" }, { ...result, markdown: "## Renhed" })).toBe(true);
  });
  it("misses a page that is only partly there", () => {
    expect(holdsPage({ title: "Min", body: "To fugle." }, result)).toBe(false);
    expect(holdsPage({ title: "Renhed", body: "" }, result)).toBe(false);
  });
});

it("typed words are words, not formatting", () => {
  expect(plainMarkdown("  a *b*\n[c] ")).toBe("a \\*b\\* \\[c\\]");
});
