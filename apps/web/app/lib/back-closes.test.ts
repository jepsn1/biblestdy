import { describe, expect, it } from "vitest";
import { backCloses } from "./back-closes";

/** A browser's history: entries by name, "+" = ours; back() is heard later. */
function setUp() {
  const entries = ["list", "note"];
  let waiting: (() => void)[] = [];
  const back = () => {
    entries.pop();
    stack.popped();
  };
  const stack = backCloses({
    marked: () => entries.at(-1) === "+",
    mark: () => void entries.push("+"),
    unmark: () => void entries.splice(-1, 1, "note"),
    back: () => void waiting.push(back),
    later: (run) => void waiting.push(run),
  });
  const settle = () => {
    while (waiting.length) {
      const now = waiting;
      waiting = [];
      now.forEach((run) => run());
    }
  };
  /** Something that closes when Back asks it to. */
  const closing = (name: string, closed: string[]) => {
    const close = stack.add(() => (closed.push(name), close()));
    return close;
  };
  return { entries, stack, back, settle, closing };
}

describe("backCloses", () => {
  it("Back closes what is open and stays on the page; the next leaves it", () => {
    const { entries, back, settle, closing } = setUp();
    const closed: string[] = [];
    closing("sheet", closed);
    expect(entries).toEqual(["list", "note", "+"]);
    back();
    settle();
    expect(closed).toEqual(["sheet"]);
    expect(entries).toEqual(["list", "note"]);
    back();
    expect(entries).toEqual(["list"]);
  });
  it("one entry for all of them, the topmost first", () => {
    const { entries, back, settle, closing } = setUp();
    const closed: string[] = [];
    closing("photo", closed);
    closing("question", closed);
    expect(entries.filter((e) => e === "+")).toHaveLength(1);
    back();
    settle();
    expect(closed).toEqual(["question"]);
    expect(entries.at(-1)).toBe("+");
    back();
    settle();
    expect(closed).toEqual(["question", "photo"]);
    expect(entries).toEqual(["list", "note"]);
  });
  it("closed another way, its entry goes too", () => {
    const { entries, settle, closing } = setUp();
    closing("sheet", [])();
    settle();
    expect(entries).toEqual(["list", "note"]);
  });
  it("closed and opened again at once (a remount), it keeps the entry", () => {
    const { entries, settle, closing } = setUp();
    closing("sheet", [])();
    closing("sheet", []);
    settle();
    expect(entries).toEqual(["list", "note", "+"]);
  });
  it("one that asks first stays, and Back answers the question", () => {
    const { entries, stack, back, settle, closing } = setUp();
    const closed: string[] = [];
    stack.add(() => void closing("question", closed));
    back();
    settle();
    expect(entries.at(-1)).toBe("+");
    back();
    settle();
    expect(closed).toEqual(["question"]);
    expect(entries.at(-1)).toBe("+"); // the sheet is still open
  });
  it("another page takes the entry's place, and no close undoes that", () => {
    const { entries, stack, settle, closing } = setUp();
    const close = closing("sheet", []);
    expect(stack.leave()).toBe(true);
    entries.splice(-1, 1, "new note");
    close();
    settle();
    expect(entries).toEqual(["list", "note", "new note"]);
    expect(stack.leave()).toBe(false);
  });
  it("skips an entry left under a followed link", () => {
    const { entries, back, settle, closing } = setUp();
    const close = closing("photo", []);
    entries.push("bible");
    close();
    settle();
    back();
    settle();
    expect(entries).toEqual(["list", "note"]);
  });
});
