import type { Annotation, Highlight, Note } from "@biblestdy/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";

/** Object.keys() lists what is kept, like the real one. */
const store: Record<string, string> = {};
Object.defineProperties(store, {
  getItem: { value: (k: string) => store[k] ?? null },
  setItem: { value: (k: string, v: string) => void (store[k] = v) },
  removeItem: { value: (k: string) => void delete store[k] },
});
vi.stubGlobal("localStorage", store);

const { ApiError, queryClient } = await import("~/lib/query");
const query = await import("~/lib/query");
const { clearAllDrafts, readDraft, setDraftUser } = await import("~/lib/note-drafts");
const { dropMarginDraft, keepMarginDraft, marginDraft, openMarginDrafts } = await import("~/lib/margin-drafts");
const { mountPlace, peekNotice, resetNotices } = await import("~/lib/notices");
const { addClipping } = await import("./add-clipping");
const { closeTheNote } = await import("./open-note");

const strip = (words: string, mark = "") => `> [John 3:5](bible:JHN.3.5) · [WEB](/read/JHN/3?v=5#clip=web,5.0-5.3${mark})\n>\n> ${words}`;
const row = (over: Partial<Annotation> = {}): Annotation => ({
  id: "a1", translationId: "web", book: "JHN", chapter: 3, startVerse: 5, startWord: 0, endVerse: 5, endWord: 3,
  text: "born of water", mark: null, quote: "Jesus answered", offsetX: null, offsetY: null, width: null, updatedAt: "2026-12-26T10:00:00.000Z", ...over,
});
type Row = Annotation & { deleted?: boolean };

/** The server, and what it was asked, in order. */
let notes: Note[], annotations: Row[], asked: string[], down: (call: string) => boolean;
const list = () => structuredClone(annotations.filter((a) => !a.deleted));
let tick = 0;

beforeEach(() => {
  setDraftUser("me");
  openMarginDrafts();
  clearAllDrafts();
  dropMarginDraft("a1");
  closeTheNote();
  resetNotices();
  mountPlace("page");
  notes = [{ id: "n1", title: "On love", body: "One", updatedAt: "2026-12-26T10:00:00.000Z", anchors: [], refs: [] } as unknown as Note];
  annotations = [row()];
  asked = [];
  down = () => false;
  vi.spyOn(query, "api").mockImplementation((async (url: string, init?: RequestInit) => {
    const call = `${init?.method ?? "GET"} ${url}`;
    asked.push(call);
    if (down(call)) throw new TypeError("no network");
    const body = init?.body ? JSON.parse(String(init.body)) : {};
    const [, , kind, id, act] = url.split("/");
    if (kind === "notes") {
      if (call === "GET /api/notes") return structuredClone(notes);
      if (init?.method === "POST") return notes[notes.push({ id: "new", title: "", anchors: [], refs: [], updatedAt: "2026-12-26T12:00:00.000Z", ...body }) - 1];
      const n = notes.find((x) => x.id === id);
      if (!n) throw new ApiError(404, null, call);
      if (init?.method === "DELETE") return void notes.splice(notes.indexOf(n), 1);
      if (body.baseUpdatedAt && body.baseUpdatedAt !== n.updatedAt) throw new ApiError(409, { reason: "changed", note: { ...n } }, call);
      return { ...Object.assign(n, body, { updatedAt: `2026-12-26T12:00:${String(++tick).padStart(2, "0")}.000Z` }) };
    }
    if (call === "GET /api/annotations") return list();
    if (init?.method === "POST" && !id) return annotations[annotations.push(body) - 1];
    const a = annotations.find((x) => x.id === id);
    if (!a || !!a.deleted !== (act === "restore")) throw new ApiError(404, null, call);
    if (init?.method === "DELETE") return void (a.deleted = true);
    return { ...Object.assign(a, act ? { deleted: false } : body) };
  }) as typeof query.api);
  queryClient.clear();
  queryClient.setQueryData(["translations"], [{ id: "web", abbreviation: "WEB" }]);
  queryClient.setQueryData(["notes", "all"], structuredClone(notes));
  queryClient.setQueryData(["annotations", "all"], list());
});

const add = (over: { text?: string; to?: string | null; onOpen?: () => void } = {}) =>
  addClipping({ annotation: annotations[0] ?? row(), text: "born of water", to: "n1", onOpen: () => {}, ...over });
const said = () => peekNotice("page");
const inNote = () => notes[0]!.body.trim();
const others = () => asked.filter((c) => c.includes("/api/annotations"));

describe("an annotation goes into a note as a clipping", () => {
  it("a copy: the annotation is not touched, and Undo takes only the clipping out", async () => {
    const before = structuredClone(annotations);
    await add();
    expect(inNote()).toBe(`One\n\n${strip("born of water")}`);
    expect(said()).toMatchObject({ kind: "undo", message: "Annotation added to On love", lead: { label: "Open" } });
    await said()!.action!.run();
    expect(inNote()).toBe("One");
    expect(annotations).toEqual(before);
    expect(others()).toEqual([]);
  });
  it("with the mark somebody chose, and nothing of the Bible's own words", async () => {
    annotations = [row({ mark: "underline" })];
    queryClient.setQueryData(["annotations", "all"], list());
    await add();
    expect(inNote()).toBe(`One\n\n${strip("born of water", ",underline")}`);
    expect(inNote()).not.toContain("Jesus answered");
  });
  it("what is typed goes in; saving it stays the annotation's own matter", async () => {
    keepMarginDraft(row({ text: "born of water and wind" }), true);
    await add({ text: "born of water and wind" });
    expect(inNote()).toContain("water and wind");
    expect(marginDraft("a1")).toMatchObject({ text: "born of water and wind" });
    expect(others()).toEqual([]);
  });
  it("edited or deleted later, the clipping says what it said", async () => {
    await add();
    const was = inNote();
    annotations[0]!.text = "other";
    await add({ text: "other" });
    expect(inNote()).toBe(`${was}\n\n${strip("other")}`);
  });
  it("Undo leaves a note alone that was written in since", async () => {
    await add();
    Object.assign(notes[0]!, { body: `${notes[0]!.body}\n\nand more` });
    queryClient.setQueryData(["notes", "all"], structuredClone(notes));
    await said()!.action!.run();
    expect(inNote()).toContain("and more");
    expect(inNote()).toContain("born of water");
    expect(said()!.message).toBe("The note has changed since.");
  });
  it("the same one twice, or in a row: once, and it says so", async () => {
    await Promise.all([add(), add()]);
    await add();
    expect(inNote()).toBe(`One\n\n${strip("born of water")}`);
    expect(said()!.message).toBe("The annotation is already in On love");
  });
  it("without a network the note is kept here; Undo takes it out of that", async () => {
    down = () => true;
    await add();
    expect(readDraft("n1")?.body.trim()).toBe(`One\n\n${strip("born of water")}`);
    expect(said()!.message).toMatch(/^Annotation added to On love\. Not saved yet/);
    await said()!.action!.run();
    expect(readDraft("n1")?.body ?? "One").toBe("One");
  });
  it("the note is gone: said, nothing written", async () => {
    notes = [];
    await add();
    expect(said()!.message).toBe("That note is no longer here.");
    expect(others()).toEqual([]);
  });
  it("a new note: opened, and Undo takes it away", async () => {
    const onOpen = vi.fn();
    await add({ to: null, onOpen });
    expect(notes[1]).toMatchObject({ body: strip("born of water") });
    expect(onOpen).toHaveBeenCalledWith("new");
    expect(said()!.message).toBe("Annotation added to a new note");
    await said()!.action!.run();
    expect(notes).toHaveLength(1);
  });
  it("without a network a new note isn't made, and nothing is lost", async () => {
    down = () => true;
    await add({ to: null });
    expect(said()).toMatchObject({ kind: "error", message: "Couldn\u2019t add the annotation." });
    expect(notes).toHaveLength(1);
  });
});

describe("a highlight goes into a note as a clipping", () => {
  const hl = (over: Partial<Highlight> = {}): Highlight => ({
    id: "h1", translationId: "web", book: "JHN", chapter: 3, startVerse: 5, startWord: 0, endVerse: 5, endWord: 3, color: "rose", quote: "Jesus answered", ...over,
  });
  const lit = (mark = "") => `> [John 3:5](bible:JHN.3.5) · [WEB](/read/JHN/3?v=5#clip=web,5.0-5.3,hl-rose${mark})`;
  const put = (over: Partial<Parameters<typeof addClipping>[0]> = {}) => addClipping({ highlight: hl(), to: "n1", onOpen: () => {}, ...over });

  it("its colour and where it stands, no words; Undo takes it out", async () => {
    await put();
    expect(inNote()).toBe(`One\n\n${lit()}`);
    expect(said()).toMatchObject({ kind: "undo", message: "Highlight added to On love" });
    await said()!.action!.run();
    expect(inNote()).toBe("One");
  });
  it("twice: once, and it says so; in another colour it is another", async () => {
    await put();
    await put();
    expect(inNote()).toBe(`One\n\n${lit()}`);
    expect(said()!.message).toBe("The highlight is already in On love");
    await put({ highlight: hl({ color: "blue" }) });
    expect(inNote()).toBe(`One\n\n${lit()}\n\n${lit().replace("rose", "blue")}`);
  });
  it("a mark on the same words: one strip with both, the mark named even when none was chosen", async () => {
    await put({ annotation: row({ text: null }) });
    expect(inNote()).toBe(`One\n\n${lit(",circle")}`);
    expect(said()!.message).toBe("Highlight added to On love");
  });
  it("an annotation inside a longer highlight: its words, its verse, and how far the colour goes", async () => {
    await put({ annotation: row(), highlight: hl({ endVerse: 7, endWord: 2 }) });
    expect(inNote()).toBe(`One\n\n${lit(",circle").replace("hl-rose", "hl-rose:5.0-7.2")}\n>\n> born of water`);
    expect(said()!.message).toBe("Annotation added to On love");
  });
  it("an annotation written in another translation goes alone: its words are counted there", async () => {
    queryClient.setQueryData(["translations"], [{ id: "web", abbreviation: "WEB" }, { id: "kjv", abbreviation: "KJV" }]);
    await put({ annotation: row(), highlight: hl({ translationId: "kjv" }) });
    expect(inNote()).toBe(`One\n\n${strip("born of water")}`);
  });
  it("into a new note", async () => {
    const onOpen = vi.fn();
    await put({ to: null, onOpen });
    expect(notes[1]).toMatchObject({ body: lit() });
    expect(onOpen).toHaveBeenCalledWith("new");
    expect(said()!.message).toBe("Highlight added to a new note");
  });
});
