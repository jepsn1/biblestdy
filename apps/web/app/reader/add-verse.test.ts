import type { Note } from "@biblestdy/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";

/** Object.keys() lists what is kept, like the real one. */
const store: Record<string, string> = {};
Object.defineProperties(store, {
  getItem: { value: (k: string) => store[k] ?? null },
  setItem: { value: (k: string, v: string) => void (store[k] = v) },
  removeItem: { value: (k: string) => void delete store[k] },
});
vi.stubGlobal("localStorage", store);

const { clearAllDrafts, readDraft, setDraftUser, writeDraft } = await import("~/lib/note-drafts");
const { ApiError } = await import("~/lib/query");
const { writeInto } = await import("./add-verse");
const { NoteChanged } = await import("./note-sync");
const { keepPlace, readPlace } = await import("./note-place");
const { closeTheNote, openTheNote, peekOpenNote } = await import("./open-note");

const T1 = "2026-12-26T10:00:00.000Z";
const T2 = "2026-12-26T11:00:00.000Z";
const T3 = "2026-12-26T12:00:00.000Z";
const note = (body: string, updatedAt = T1, title = "On love") => ({ id: "n1", title, body, updatedAt, anchors: [], refs: [], about: null }) as Note;
const add = async (body: string) => `${body} +V`;

/** A server holding `now`: takes a save on its own version only. */
function server(now: Note) {
  const at = { note: now, down: false, saves: [] as string[] };
  const send = vi.fn(async (_id: string, text: { title: string; body: string; baseUpdatedAt: string }) => {
    if (at.down) throw new TypeError("no network");
    if (text.baseUpdatedAt !== at.note.updatedAt) throw new NoteChanged(at.note);
    at.saves.push(text.body);
    return (at.note = { ...at.note, title: text.title, body: text.body, updatedAt: T3 });
  });
  return { at, send };
}

beforeEach(() => {
  setDraftUser("me");
  clearAllDrafts();
});

describe("a verse into a note that isn't on screen", () => {
  it("is kept here before it is sent, and forgotten once it is saved", async () => {
    const { at, send } = server(note("A"));
    let kept: string | undefined;
    const written = await writeInto(note("A"), add, { send, local: () => (kept = readDraft("n1")?.body) });
    expect(written).toEqual({ before: "A", after: "A +V", kept: false });
    expect(kept).toBe("A +V");
    expect(at.note.body).toBe("A +V");
    expect(readDraft("n1")).toBeNull();
  });
  it("goes into the words not saved yet", async () => {
    writeDraft("n1", { title: "New title", body: "A, and more", base: T1 });
    const { at, send } = server(note("A"));
    await writeInto(note("A"), add, { send });
    expect(at.note).toMatchObject({ title: "New title", body: "A, and more +V" });
  });
  it("without a network it stays here, and is said to", async () => {
    const { at, send } = server(note("A"));
    at.down = true;
    expect(await writeInto(note("A"), add, { send })).toMatchObject({ kept: true });
    expect(readDraft("n1")).toMatchObject({ body: "A +V", base: T1 });
    at.down = false;
    await writeInto(note("A"), async (b) => b, { send });
    expect(at.note.body).toBe("A +V");
  });
  it("changed on another device, nothing unsaved here: into that text", async () => {
    const { at, send } = server(note("B, theirs", T2));
    await writeInto(note("A"), add, { send });
    expect(at.saves).toEqual(["B, theirs +V"]);
    expect(readDraft("n1")).toBeNull();
  });
  it("changed on another device and unsaved words here: into both, and the note asks", async () => {
    writeDraft("n1", { title: "On love", body: "A, and more", base: T1 });
    const { at, send } = server(note("B, theirs", T2));
    await writeInto(note("A"), add, { send });
    expect(at.saves).toEqual(["B, theirs +V"]);
    expect(readDraft("n1")).toMatchObject({ body: "A, and more +V", base: T1 });
  });
  it("too long for the server: as it was", async () => {
    writeDraft("n1", { title: "On love", body: "A, and more", base: T1 });
    const send = async () => {
      throw new ApiError(400, null, "too long");
    };
    await expect(writeInto(note("A"), add, { send })).rejects.toBeInstanceOf(ApiError);
    expect(readDraft("n1")).toMatchObject({ body: "A, and more", base: T1 });
  });
  it("nothing to add: nothing is written", async () => {
    const { send } = server(note("A"));
    expect(await writeInto(note("A"), async () => null, { send })).toBeNull();
    expect(send).not.toHaveBeenCalled();
    expect(readDraft("n1")).toBeNull();
  });
});

describe("the note you are working in", () => {
  it("one at a time, until closed; another person has their own", () => {
    openTheNote({ id: "n1", title: "On love" });
    openTheNote({ id: "n2", title: "Hope" });
    expect(peekOpenNote()).toMatchObject({ id: "n2", title: "Hope" });
    setDraftUser("someone else");
    expect(peekOpenNote()).toBeNull();
    setDraftUser("me"); // as after a restart: from this device
    expect(peekOpenNote()).toMatchObject({ id: "n2" });
    closeTheNote("n1");
    expect(peekOpenNote()).not.toBeNull();
    closeTheNote("n2");
    expect(peekOpenNote()).toBeNull();
  });
  it("signing out forgets it, and where the writer was", () => {
    openTheNote({ id: "n1", title: "On love" });
    keepPlace("n1", { block: 1, at: 3, after: "abc" });
    expect(readPlace("n1")).toEqual({ block: 1, at: 3, after: "abc" });
    clearAllDrafts();
    expect(peekOpenNote()).toBeNull();
    expect(readPlace("n1")).toBeNull();
  });
});
