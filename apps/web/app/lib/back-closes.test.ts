import { describe, expect, it } from "vitest";
import { backCloses } from "./back-closes";

/** A browser's history: entries by name, "+" = ours; back() is heard later. */
function setUp(entries = ["list", "note"]) {
  let waiting: (() => void)[] = [];
  let below = "";
  const world = { busy: false, /** What the router heard: pages gone back to. */ heard: [] as string[] };
  const back = () => {
    entries.pop();
    if (!stack.popped()) world.heard.push(entries.at(-1)!);
  };
  const stack = backCloses({
    marked: () => entries.at(-1) === "+",
    mark: () => {
      below = entries.at(-1)!;
      entries.push("+");
    },
    under: () => entries.at(-1) === below,
    back: () => void waiting.push(back),
    busy: () => world.busy,
    wait: (run) => void waiting.push(run),
  });
  const settle = () => {
    for (let n = 0; waiting.length && n < 20; n++) {
      const now = waiting;
      waiting = [];
      now.forEach((run) => run());
    }
  };
  /** The router opens a page: ours gives it its place. */
  const push = (page: string) => {
    if (entries.at(-1) !== "+") return void entries.push(page);
    entries.splice(-1, 1, page);
    stack.replaced();
  };
  /** Something that closes when Back asks it to. */
  const closing = (name: string, closed: string[] = []) => {
    const close = stack.add(() => (closed.push(name), close()));
    return close;
  };
  return { entries, stack, back, push, settle, closing, world };
}

describe("backCloses", () => {
  it("Back closes what is open and stays on the page; the next leaves it", () => {
    const { entries, back, settle, closing, world } = setUp();
    const closed: string[] = [];
    closing("sheet", closed);
    expect(entries).toEqual(["list", "note", "+"]);
    back();
    settle();
    expect(closed).toEqual(["sheet"]);
    expect(entries).toEqual(["list", "note"]);
    expect(world.heard).toEqual([]); // nothing for the router: the same page
    back();
    expect(entries).toEqual(["list"]);
    expect(world.heard).toEqual(["list"]);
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
  it("closed another way, its entry goes too, unheard", () => {
    const { entries, settle, closing, world } = setUp();
    closing("sheet")();
    settle();
    expect(entries).toEqual(["list", "note"]);
    expect(world.heard).toEqual([]);
  });
  it("closed and opened again at once (a remount), it keeps the entry", () => {
    const { entries, settle, closing } = setUp();
    closing("sheet")();
    closing("sheet");
    settle();
    expect(entries).toEqual(["list", "note", "+"]);
  });
  it("Back just after closing leaves the page at once", () => {
    const { entries, back, settle, closing } = setUp();
    closing("sheet")();
    back();
    settle();
    expect(entries).toEqual(["list"]);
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
  it("a row that closes its drawer and opens a page: the page takes the entry's place", () => {
    const { entries, push, back, settle, closing, world } = setUp();
    world.busy = true; // the page is loading
    closing("places")();
    settle();
    expect(entries.at(-1)).toBe("+");
    push("chapter");
    world.busy = false;
    settle();
    expect(entries).toEqual(["list", "note", "chapter"]);
    back();
    expect(entries).toEqual(["list", "note"]);
  });
  it("a note that stays open over a new page is covered there too", () => {
    const { entries, push, back, settle, closing } = setUp();
    const closed: string[] = [];
    closing("note", closed);
    push("chapter");
    settle();
    expect(entries).toEqual(["list", "note", "chapter", "+"]);
    back();
    settle();
    expect(closed).toEqual(["note"]);
    expect(entries).toEqual(["list", "note", "chapter"]);
  });
  it("leaving: ours goes first, then the page opens, and no close undoes that", () => {
    const { entries, stack, push, settle, closing } = setUp();
    const close = closing("sheet");
    stack.leave(() => push("new note"));
    close();
    settle();
    expect(entries).toEqual(["list", "note", "new note"]);
    stack.leave(() => push("next"));
    expect(entries.at(-1)).toBe("next");
  });
  it("reloaded with something open: nothing left of it", () => {
    const { entries, settle } = setUp(["list", "+"]);
    settle();
    expect(entries).toEqual(["list"]);
  });
});
