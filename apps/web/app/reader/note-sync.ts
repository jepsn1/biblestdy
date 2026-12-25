import type { Note } from "@biblestdy/shared";

/**
 * What an open note's editor was written on top of, and whether the note has
 * moved on since: another device may save while it stands open here. Kept
 * apart from the panel (no React), one per opened note.
 */
export type NoteText = Pick<Note, "title" | "body">;
export type NoteVersion = NoteText & Pick<Note, "updatedAt">;

/** The server didn't save: `note` is there, and was written since. */
export class NoteChanged extends Error {
  constructor(readonly note: Note) {
    super("the note was changed since");
    this.name = "NoteChanged";
  }
}

const same = (a: NoteText, b: NoteText) => a.title === b.title && a.body === b.body;

export interface NoteSync {
  /** The version the editor's text comes from. */
  base(): NoteVersion;
  /** A newer one from another device, while the text here isn't saved: the
   * person chooses, and until then nothing is saved. */
  theirs(): NoteVersion | null;
  unsaved(text: NoteText): boolean;
  /** The note as the server has it, heard from anywhere. "load": put it in
   * the editor, where nothing (`text`) was changed. */
  arrived(note: NoteVersion, text: NoteText): "load" | "keep";
  /** Saves on top of `base`, one at a time and in the order asked. `now`:
   * the page is going away, don't wait. Rejects with NoteChanged when the
   * person has to choose first. */
  save(text: NoteText, post: (baseUpdatedAt: string) => Promise<Note>, now?: boolean): Promise<Note>;
  /** The choice: the other device's, now the editor's to show… */
  takeTheirs(): NoteVersion | null;
  /** …or what is here, saved over it. */
  keepOurs(): void;
}

export function noteSync(opened: NoteVersion): NoteSync {
  let base = opened;
  let theirs: NoteVersion | null = null;
  /** Sent from here, and not known to be in `base`: an answer can be late or
   * lost, and our own words are nobody else's. */
  let sent: { n: number; text: NoteText }[] = [];
  let asked = 0;
  /** The last save known to have landed. */
  let landed: { n: number; note: Note } | null = null;
  let last: Promise<unknown> = Promise.resolve();

  const ours = (v: NoteText) => same(v, base) || sent.some((s) => same(s.text, v));

  function arrived(note: NoteVersion, text: NoteText): "load" | "keep" {
    // A list asked for before the last save, arriving after it
    if (note.updatedAt < (theirs ?? base).updatedAt) return "keep";
    const load = !ours(note) && !same(text, note) && same(text, base);
    if (load || ours(note) || same(text, note)) {
      base = note;
      theirs = null;
    } else theirs = note;
    return load ? "load" : "keep";
  }

  async function run(n: number, text: NoteText, post: (baseUpdatedAt: string) => Promise<Note>): Promise<Note> {
    for (let tries = 1; ; tries++) {
      // A save that didn't wait went past this one: its text is the newer
      if (landed && landed.n > n) return landed.note;
      if (theirs) throw new NoteChanged(theirs as Note);
      if (!sent.some((s) => s.n === n)) sent.push({ n, text });
      try {
        const saved = await post(base.updatedAt);
        sent = sent.filter((s) => s.n > n);
        landed = { n, note: saved };
        if (saved.updatedAt >= base.updatedAt) base = saved;
        dropOlder(saved);
        return saved;
      } catch (e) {
        if (!(e instanceof NoteChanged)) throw e;
        if (sent.some((s) => s.n > n && same(s.text, e.note))) return e.note;
        // Nothing of ours to save: the panel loads it when it hears of it
        if (same(text, base) && !ours(e.note)) return e.note;
        arrived(e.note, text);
        if (theirs || tries === 4) throw e;
      }
    }
  }

  function dropOlder(than: NoteVersion) {
    if (theirs && theirs.updatedAt <= than.updatedAt) theirs = null;
  }

  return {
    base: () => base,
    theirs: () => theirs,
    unsaved: (text) => !same(text, base),
    arrived,
    save(text, post, now = false) {
      const n = ++asked;
      const job = now ? run(n, text, post) : last.then(() => run(n, text, post));
      last = Promise.allSettled([last, job]);
      return job;
    },
    takeTheirs() {
      if (theirs) base = theirs;
      theirs = null;
      return base;
    },
    keepOurs() {
      if (theirs) base = theirs;
      theirs = null;
    },
  };
}
