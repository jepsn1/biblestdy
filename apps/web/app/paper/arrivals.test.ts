import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dropAsked, keepAsked } from "./asked";
import { expectInsert, expectNote, insertExpected, isFreshNote, isLanding, landed, landOn, noteOnScreen, noteOpened, replaceAnswered, replacedBy, takesPlaceOf } from "./arrivals";

describe("notes on their way from paper", () => {
  beforeEach(() => {
    const kept = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => kept.get(k) ?? null,
      setItem: (k: string, v: string) => void kept.set(k, v),
      removeItem: (k: string) => void kept.delete(k),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("are fresh until opened", () => {
    expectNote("a");
    expectNote("b");
    expect([isFreshNote("a"), isFreshNote("x")]).toEqual([true, false]);
    noteOpened("a");
    expect([isFreshNote("a"), isFreshNote("b")]).toEqual([false, true]);
  });
  it("forget the oldest when they pile up", () => {
    for (let i = 0; i < 25; i++) expectNote(String(i));
    expect([isFreshNote("4"), isFreshNote("5"), isFreshNote("24")]).toEqual([false, true, true]);
  });
  it("one that replaces another knows it until that is answered", () => {
    takesPlaceOf("new", "old");
    takesPlaceOf("newer", "new");
    expect([replacedBy("new"), replacedBy("newer"), replacedBy("old")]).toEqual(["old", "new", null]);
    replaceAnswered("new");
    expect([replacedBy("new"), replacedBy("newer")]).toEqual([null, "new"]);
    localStorage.setItem("paper.replaces", "[1,[2]]");
    expect(replacedBy("newer")).toBeNull();
  });
  it("take the focus once", () => {
    landOn("a");
    landed("b");
    expect([isLanding("b"), isLanding("a")]).toEqual([false, true]);
    landed("a");
    expect(isLanding("a")).toBe(false);
  });
});

it("text goes in by itself only while its note stays open", () => {
  expectInsert("r0", "n");
  expect(insertExpected("r0")).toBe(false);
  const closeA = noteOnScreen("n");
  const closeB = noteOnScreen("n");
  expectInsert("r1", "n");
  closeA();
  expect(insertExpected("r1")).toBe(true);
  closeB();
  expect(insertExpected("r1")).toBe(false);
});

it("a page asked from a phone goes in by itself, its note closed or not, until it is dropped", () => {
  keepAsked({ id: "r2", noteId: "n", askedAt: 0, place: null });
  noteOnScreen("n")();
  expect(insertExpected("r2")).toBe(true);
  dropAsked("r2");
  expect(insertExpected("r2")).toBe(false);
});
