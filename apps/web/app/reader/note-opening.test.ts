import { $getRoot } from "lexical";
import { describe, expect, it } from "vitest";
import composed from "../../../api/src/paper/fixtures/composed.json";
import { headlessNote } from "./headless-note";
import { openedBody } from "./opened-body";

/** Bodies as older versions, other editors and imports wrote them. */
const BODIES = [
  "",
  "Plain words.",
  "- one\n- two\n  - nested",
  "* one\n\n* two",
  "Text\n\n```js\nlet a = 1\n```",
  "Text\n\n---",
  "Text\n\n***",
  "# Title\nfirst line\nsecond line",
  "__bold__ and _soft_ and <u>under</u>",
  "a\\\nb",
  "| a | b |\n|---|---|\n| 1 | 2 |",
  "- [ ] to do\n- [x] done",
  "> quoted\nlazy",
  '[v. 5](bible:LEV.14.5 "written") and [Joh 3,16](bible:JHN.3.16)',
  "Trailing  \nspaces\n\n\n",
];

describe("opening a note", () => {
  it.each(BODIES)("never changes it: %j", async (body) => {
    const { changes, errors } = await headlessNote(body);
    expect(errors).toEqual([]);
    const opened = openedBody(body);
    for (const c of changes) expect(opened(c.markdown, c.opening)).toBe(body);
  });

  it.each(Object.entries(composed))("keeps what a photo became, letter for letter: %s", async (_name, { markdown }) => {
    const { changes, errors } = await headlessNote(markdown);
    expect(errors).toEqual([]);
    for (const c of changes) expect(c.markdown).toBe(markdown);
  });

  it.each(BODIES)("the first word typed is heard: %j", async (body) => {
    const { editor, changes } = await headlessNote(body);
    const opened = openedBody(body);
    for (const c of changes.splice(0)) opened(c.markdown, c.opening);
    editor.update(() => void $getRoot().selectEnd().insertText("typed"), { discrete: true });
    const last = changes.at(-1);
    expect(last?.opening).toBe(false);
    expect(opened(last!.markdown, last!.opening)).toContain("typed");
  });

  it("typed and taken back is the note as it was", async () => {
    const body = "- one\n- two";
    const { editor, changes } = await headlessNote(body);
    const opened = openedBody(body);
    const before = editor.getEditorState();
    editor.update(() => void $getRoot().selectEnd().insertText("typed"), { discrete: true });
    editor.setEditorState(before);
    expect(changes.map((c) => opened(c.markdown, c.opening))).toEqual([body, expect.stringContaining("typed"), body]);
  });
});
