import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { returnAfterJump, returnsTo } from "./note-drawer";

describe("closing a note after \"Show in Bible\"", () => {
  it("goes back only when the text is still where the note scrolled it", () => {
    expect(returnsTo(900, { from: 200, to: 900 })).toBe(true);
    expect(returnsTo(901.5, { from: 200, to: 900 })).toBe(true);
    // The reader scrolled meanwhile: stay
    expect(returnsTo(1300, { from: 200, to: 900 })).toBe(false);
    // Nothing moved: nothing to undo
    expect(returnsTo(200, { from: 200, to: 200 })).toBe(false);
  });
  it("keeps the first place through several verses", () => {
    const one = returnAfterJump(null, 200, 900, false);
    expect(one).toEqual({ from: 200, to: 900 });
    expect(returnAfterJump(one, 900, 1500, false)).toEqual({ from: 200, to: 1500 });
  });
  it("counts from where the reader scrolled to in between", () => {
    expect(returnAfterJump({ from: 200, to: 900 }, 1100, 1500, false)).toEqual({ from: 1100, to: 1500 });
  });
  it("stays in another chapter, also after more verses there", () => {
    const there = returnAfterJump({ from: 200, to: 900 }, 0, 700, true);
    expect(returnsTo(700, there)).toBe(false);
    expect(returnsTo(300, returnAfterJump(there, 700, 300, false))).toBe(false);
  });
});

describe("the reader's drawer for a note", () => {
  const src = readFileSync(new URL("./paginated-chapter.tsx", import.meta.url), "utf8");
  const drawer = src.slice(src.indexOf("open={!!openNote}"), src.indexOf("</Drawer>", src.indexOf("open={!!openNote}")));
  it("has one step, and the bar only while a verse is shown", () => {
    expect(src).toMatch(/folded \? \[barPoint, NOTE_FULL\] : \[NOTE_FULL\]/);
    expect(drawer).toMatch(/snapPoint=\{folded \? barPoint : NOTE_FULL\}/);
  });
  it("leaves the text to the reader under the bar", () => {
    expect(drawer).toMatch(/modal=\{!folded\}/);
    expect(drawer).toMatch(/disablePointerDismissal=\{folded\}/);
  });
  it("opens from the text without moving it", () => {
    const open = src.slice(src.indexOf("const openNoteAt"), src.indexOf("const [noteList"));
    expect(open).not.toMatch(/scrollTo|setFolded\(true\)|foldNote/);
  });
});
