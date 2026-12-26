import type { Annotation, Note } from "@biblestdy/shared";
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
const { moveAnnotation } = await import("./move-annotation");
const { closeTheNote } = await import("./open-note");

const M = "[John 3:5](bible:JHN.3.5)";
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

const move = (over = {}) => moveAnnotation({ id: "a1", text: "born of water", to: "n1", onOpen: () => {}, ...over });
const said = () => peekNotice("page");
const shown = () => queryClient.getQueryData<Annotation[]>(["annotations", "all"])!.map((a) => a.text);

describe("an annotation goes into a note", () => {
  it("into the note first, then from the text; Undo puts both back", async () => {
    await move();
    expect(notes[0]!.body).toBe(`One\n\n${M} born of water`);
    expect(annotations[0]!.deleted).toBe(true);
    expect(asked.findIndex((c) => c.startsWith("PATCH /api/notes"))).toBeLessThan(asked.indexOf("DELETE /api/annotations/a1"));
    expect(shown()).toEqual([]);
    expect(said()).toMatchObject({ kind: "undo", message: "Moved to On love", lead: { label: "Open" } });
    await said()!.action!.run();
    expect(notes[0]!.body).toBe("One");
    expect(annotations).toMatchObject([{ id: "a1", deleted: false, text: "born of water" }]);
    expect(shown()).toEqual(["born of water"]);
  });
  it("read in another translation: Undo shows it there again at once", async () => {
    const other = ["annotations", "niv", "JHN", 3];
    const elsewhere = () => queryClient.getQueryData<Annotation[]>(other)!.map((x) => x.text);
    for (const gone of [false, true]) {
      queryClient.setQueryData(other, list());
      await move();
      expect(elsewhere()).toEqual([]);
      if (gone) annotations.length = 0; // for good, elsewhere: written again
      await said()!.action!.run();
      expect(elsewhere()).toEqual(["born of water"]);
    }
  });
  it("a mark somebody chose stays on the words", async () => {
    annotations = [row({ mark: "underline" })];
    queryClient.setQueryData(["annotations", "all"], list());
    await move();
    expect(annotations).toMatchObject([{ mark: "underline", text: null }]);
    expect(annotations[0]!.deleted).toBeUndefined();
    await said()!.action!.run();
    expect(annotations).toMatchObject([{ mark: "underline", text: "born of water" }]);
  });
  it("Undo leaves a note alone that was written in since", async () => {
    await move();
    Object.assign(notes[0]!, { body: `${notes[0]!.body}, and more` });
    queryClient.setQueryData(["notes", "all"], structuredClone(notes));
    await said()!.action!.run();
    expect(notes[0]!.body).toContain("and more");
    expect(annotations[0]!.deleted).toBe(false);
    expect(said()!.message).toMatch(/annotation is back/);
  });
  it("the note can't be written: nothing goes", async () => {
    notes = [];
    await move();
    expect(annotations[0]!.deleted).toBeUndefined();
    expect(asked.some((c) => c.startsWith("DELETE"))).toBe(false);
    expect(said()!.message).toBe("That note is no longer here.");
  });
  it("it can't be removed: two copies, said, and tried again without a third", async () => {
    down = (c) => c.startsWith("DELETE");
    await move();
    expect(notes[0]!.body).toContain("born of water");
    expect(annotations[0]!.deleted).toBeUndefined();
    expect(said()).toMatchObject({ kind: "error" });
    down = () => false;
    await move(); // asked again from its sheet
    expect(notes[0]!.body).toBe(`One\n\n${M} born of water`);
    expect(annotations[0]!.deleted).toBe(true);
  });
  it("without a network the note is kept here, and an annotation never sent goes", async () => {
    annotations = [];
    queryClient.setQueryData(["annotations", "all"], []);
    keepMarginDraft(row());
    down = () => true;
    await move();
    expect(readDraft("n1")?.body).toBe(`One\n\n${M} born of water`);
    expect(marginDraft("a1")).toBeUndefined();
    expect(said()!.message).toMatch(/^Moved to On love\. Not saved yet/);
    await said()!.action!.run();
    expect(marginDraft("a1")).toMatchObject({ text: "born of water" });
    expect(readDraft("n1")?.body ?? "One").toBe("One");
  });
  it("without a network a saved one stays", async () => {
    down = () => true;
    await move();
    expect(readDraft("n1")?.body).toContain("born of water");
    expect(shown()).toEqual(["born of water"]);
    expect(said()).toMatchObject({ kind: "error" });
  });
  it("deleted elsewhere: its words are in the note, and Undo writes it again", async () => {
    annotations = [];
    await move();
    expect(notes[0]!.body).toContain("born of water");
    expect(shown()).toEqual([]);
    expect(said()!.message).toBe("Moved to On love");
    await said()!.action!.run();
    expect(annotations).toMatchObject([{ text: "born of water" }]);
    expect(notes[0]!.body).toBe("One");
  });
  it("words not saved yet go along and come back", async () => {
    keepMarginDraft(row({ text: "born of water and wind" }), true);
    await move({ text: "born of water and wind" });
    expect(notes[0]!.body).toContain("water and wind");
    expect(annotations[0]!.deleted).toBe(true);
    expect(marginDraft("a1")).toBeUndefined();
    await said()!.action!.run();
    expect(annotations).toMatchObject([{ deleted: false, text: "born of water and wind" }]);
  });
  it("twice in a row: once", async () => {
    await Promise.all([move(), move()]);
    await move();
    expect(notes[0]!.body).toBe(`One\n\n${M} born of water`);
  });
  it("a new note: opened, and Undo takes it away", async () => {
    const onOpen = vi.fn();
    await move({ to: null, onOpen });
    expect(notes[1]).toMatchObject({ body: `${M}\n\nborn of water` });
    expect(onOpen).toHaveBeenCalledWith("new");
    expect(said()!.message).toBe("Moved to a new note");
    await said()!.action!.run();
    expect(notes).toHaveLength(1);
    expect(annotations[0]!.deleted).toBe(false);
  });
});
