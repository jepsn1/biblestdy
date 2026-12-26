import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("../app.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

/** The at-rules and selectors around each declaration that turns blur on. */
function around(): string[] {
  const open: string[] = [];
  const found: string[] = [];
  let from = 0;
  for (let i = 0; i < css.length; i++) {
    if (!"{};".includes(css[i]!)) continue;
    const text = css.slice(from, i).trim();
    from = i + 1;
    if (css[i] === "{") open.push(text);
    else {
      if (/^-webkit-backdrop-filter: blur/.test(text)) found.push(open.join(" > "));
      if (css[i] === "}") open.pop();
    }
  }
  return found;
}

describe("the floating bars' blur", () => {
  it("is on every piece, with nothing around it that iPhone Safari would drop", () => {
    const places = around().filter((p) => /tab-capsule|note-caps|reader-top/.test(p));
    expect(places).toHaveLength(3);
    for (const place of places) expect(place).not.toMatch(/prefers-reduced-transparency|@supports/);
  });
});
