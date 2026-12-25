import type { Note } from "@biblestdy/shared";
import { describe, expect, it } from "vitest";
import { KEEPALIVE_MAX, mergeNote, patchInit, putNote } from "./use-notes";

describe("patchInit (#261: a screen-off save outlives the page)", () => {
  it("a plain save is a plain PATCH", () => {
    expect(patchInit({ body: "x" })).toEqual({ method: "PATCH", body: '{"body":"x"}' });
  });
  it("hiding the page sends it keepalive", () => {
    expect(patchInit({ body: "x" }, { keepalive: true }).keepalive).toBe(true);
  });
  it("a note past keepalive's 64 KB cap goes as a plain request (keepalive would throw)", () => {
    expect(patchInit({ body: "x".repeat(KEEPALIVE_MAX) }, { keepalive: true }).keepalive).toBeUndefined();
  });
});

const note = (over: Partial<Note> = {}): Note => ({
  id: "n1",
  title: "",
  body: "",
  anchors: [],
  refs: [],
  about: null,
  updatedAt: "2026-12-25T00:00:00Z",
  ...over,
});

describe("mergeNote", () => {
  const paper = { photos: [{ id: "p1", width: 3, height: 4 }], openChecks: 1 };
  const known = note({ tags: [{ id: "t1", name: "grace" }], paper });

  it("keeps topics and paper a response leaves out", () => {
    const saved = mergeNote(known, note({ title: "New", about: { book: "LEV" } }));
    expect(saved).toEqual({ ...known, title: "New", about: { book: "LEV" } });
  });
  it("takes them when it has them: no photos left is an answer", () => {
    const none = { photos: [], openChecks: 0 };
    expect(mergeNote(known, note({ tags: [], paper: none }))).toMatchObject({ tags: [], paper: none });
  });
  it("adds no empty fields to a note that had none", () => {
    expect(mergeNote(note(), note())).toEqual(note());
  });
});

describe("putNote", () => {
  const list = [note({ id: "a" }), note({ id: "b" })];
  it("replaces in place, else adds at the asked end", () => {
    expect(putNote(list, note({ id: "a", title: "x" }), "last").map((n) => n.id + n.title)).toEqual(["ax", "b"]);
    expect(putNote(list, note({ id: "c" }), "first").map((n) => n.id)).toEqual(["c", "a", "b"]);
    expect(putNote(list, note({ id: "c" }), "last").map((n) => n.id)).toEqual(["a", "b", "c"]);
  });
});
