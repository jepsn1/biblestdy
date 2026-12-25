import { describe, expect, it } from "vitest";
import { plainText } from "./plain-text";

describe("plainText", () => {
  it.each([
    ["marks and links", "## Born **anew**, see [Joh 3,3](bible:JHN.3.3)", "Born anew, see Joh 3,3"],
    ["underline", "The <u>living</u> bird", "The living bird"],
    ["a line break tag", "one<br/>two", "one two"],
    ["bullets and tasks, not a dash in the text", "- cedar\n* [ ] hyssop\n  + scarlet - yarn", "cedar hyssop scarlet - yarn"],
    ["a quote with a list in it", "> - one", "one"],
    ["a rule", "a\n\n---\n\nb", "a b"],
    ["escapes keep their character", "2 \\* 3 \\_x\\_ \\[a\\] \\<b>", "2 * 3 _x_ [a] <b"],
    ["a hard break", "one\\\ntwo", "one two"],
    ["entities", "a&#x20;b &lt;c&gt; d &amp; e", "a b <c> d & e"],
    ["code blocks", "a\n```\ncode\n```\nb", "a b"],
    ["Danish letters and other angle brackets", "Åbenbaringen 3 < 4", "Åbenbaringen 3 < 4"],
  ])("%s", (_, md, want) => {
    expect(plainText(md)).toBe(want);
  });
});
