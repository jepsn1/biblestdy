import { describe, expect, it } from "vitest";
import { holdsText, insertion, plainMarkdown } from "./insert-text";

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
  it("keeps a first heading that says something else", () => {
    expect(insertion({ ...result, title: "3 Mos 14" }, { title: "", body: "" }).markdown).toBe(result.markdown);
  });
});

it("typed words are words, not formatting", () => {
  expect(plainMarkdown("  a *b*\n[c] ")).toBe("a \\*b\\* \\[c\\]");
});
