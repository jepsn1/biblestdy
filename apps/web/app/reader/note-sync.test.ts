import type { Note } from "@biblestdy/shared";
import { describe, expect, it } from "vitest";
import { NoteChanged, noteSync, type NoteText, type NoteVersion } from "./note-sync";

const text = (body: string): NoteText => ({ title: "T", body });
const version = (body: string, at: number): NoteVersion => ({ ...text(body), updatedAt: new Date(at).toISOString() });

/** A server with one note, saved from anywhere. */
function server(body: string) {
  let at = 1;
  let note = version(body, at) as Note;
  const saves: string[] = [];
  return {
    saves,
    now: () => note,
    write: (b: string) => (note = version(b, ++at) as Note),
    post: (t: NoteText) => async (base: string) => {
      await Promise.resolve();
      if (base !== note.updatedAt) throw new NoteChanged(note);
      saves.push(t.body);
      return (note = version(t.body, ++at) as Note);
    },
  };
}

describe("noteSync", () => {
  it("an untouched note takes the newer text, and has nothing to save", () => {
    const s = server("old");
    const sync = noteSync(s.now());
    const newer = s.write("old\n\na page");
    expect(sync.arrived(newer, text("old"))).toBe("load");
    expect(sync.unsaved(text("old\n\na page"))).toBe(false);
    expect(sync.base()).toBe(newer);
  });

  it("with unsaved words here it asks, and saves nothing until told", async () => {
    const s = server("old");
    const sync = noteSync(s.now());
    s.write("theirs");
    expect(sync.arrived(s.now(), text("mine"))).toBe("keep");
    expect(sync.theirs()?.body).toBe("theirs");
    // The draft is still on top of the old one, so reopening asks too
    expect(sync.base().body).toBe("old");
    await expect(sync.save(text("mine"), s.post(text("mine")))).rejects.toBeInstanceOf(NoteChanged);
    expect(s.now().body).toBe("theirs");
    sync.keepOurs();
    await sync.save(text("mine"), s.post(text("mine")));
    expect(s.now().body).toBe("mine");
  });

  it("the other device's text can be taken instead", () => {
    const s = server("old");
    const sync = noteSync(s.now());
    sync.arrived(s.write("theirs"), text("mine"));
    expect(sync.takeTheirs()?.body).toBe("theirs");
    expect(sync.theirs()).toBeNull();
    expect(sync.unsaved(text("theirs"))).toBe(false);
  });

  it("finds out by saving, when nothing told it", async () => {
    const s = server("old");
    const sync = noteSync(s.now());
    s.write("theirs");
    await expect(sync.save(text("mine"), s.post(text("mine")))).rejects.toBeInstanceOf(NoteChanged);
    expect(sync.theirs()?.body).toBe("theirs");
    expect(s.saves).toEqual([]);
  });

  it("goes on by itself when only something else of the note changed", async () => {
    const s = server("old");
    const sync = noteSync(s.now());
    s.write("old"); // About, a reference
    await sync.save(text("mine"), s.post(text("mine")));
    expect(s.now().body).toBe("mine");
  });

  it("saves one at a time, in order, each on top of the last", async () => {
    const s = server("");
    const sync = noteSync(s.now());
    await Promise.all(["a", "ab", "abc"].map((t) => sync.save(text(t), s.post(text(t)))));
    expect(s.saves).toEqual(["a", "ab", "abc"]);
    expect(sync.base().body).toBe("abc");
  });

  it("a page going away doesn't wait, and knows the save under way for its own", async () => {
    const s = server("");
    const sync = noteSync(s.now());
    const first = sync.save(text("a"), s.post(text("a")));
    const flush = sync.save(text("ab"), s.post(text("ab")), true);
    await Promise.all([first, flush]);
    expect(s.now().body).toBe("ab");
    expect(sync.theirs()).toBeNull();
  });

  it("an older save can't undo the one that went past it", async () => {
    const s = server("");
    const sync = noteSync(s.now());
    // On its way, and slower than the one after it
    const slow = async (base: string) => {
      await new Promise((r) => setTimeout(r, 5));
      return s.post(text("a"))(base);
    };
    const first = sync.save(text("a"), slow);
    await Promise.resolve();
    await sync.save(text("ab"), s.post(text("ab")), true);
    await first;
    expect(s.now().body).toBe("ab");
    expect(sync.theirs()).toBeNull();
  });

  it("knows its own words when the answer was lost", async () => {
    const s = server("");
    const sync = noteSync(s.now());
    const lost = async (base: string) => {
      await s.post(text("a"))(base);
      throw new TypeError("network");
    };
    await expect(sync.save(text("a"), lost)).rejects.toBeInstanceOf(TypeError);
    await sync.save(text("ab"), s.post(text("ab")));
    expect(s.now().body).toBe("ab");
  });

  it("isn't taken in by an old list arriving late", async () => {
    const s = server("old");
    const sync = noteSync(s.now());
    const before = s.now();
    await sync.save(text("new"), s.post(text("new")));
    expect(sync.arrived(before, text("new"))).toBe("keep");
    expect(sync.base().body).toBe("new");
    expect(sync.theirs()).toBeNull();
  });

  it("its own save heard of while more is typed is no other device", async () => {
    const s = server("");
    const sync = noteSync(s.now());
    const saving = sync.save(text("a"), async (base) => {
      const saved = await s.post(text("a"))(base);
      expect(sync.arrived(saved, text("ab"))).toBe("keep");
      return saved;
    });
    await saving;
    expect(sync.theirs()).toBeNull();
    expect(sync.unsaved(text("ab"))).toBe(true);
  });
});
