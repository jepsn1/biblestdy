import type { PaperReading } from "@biblestdy/shared";
import { describe, expect, it } from "vitest";
import { headlessNote } from "../reader/headless-note";
import { paperText } from "../reader/paper-text";
import type { MarkedPlace, PaperBridge } from "./contracts";
import { insertion } from "./insert-text";
import { landPage, leftToAsker, type Landed, type Landing } from "./land-page";

const RESULT = { title: "", markdown: "A copied line." };
const ready = (change: Partial<PaperReading> = {}) => ({ id: "r", noteId: "n", status: "ready", asked: true, result: RESULT, updatedAt: "2026-12-27T12:00:00Z", ...change }) as PaperReading;

/** The server's side of it, and what the tabs of a browser share. */
function world() {
  let queue: Promise<unknown> = Promise.resolve();
  return {
    reading: ready() as PaperReading | null,
    claimed: null as string | null,
    lock: () =>
      new Promise<() => void>((got) => {
        queue = queue.then(() => new Promise<void>((free) => got(free)));
      }),
  };
}

/** A tab with the note open. */
async function tab(w: ReturnType<typeof world>, body: string, name = "a") {
  const time = { now: 10_000, typed: 0, composing: false };
  /** Something happens after so many ms of waiting. */
  let then: { at: number; run: () => void }[] = [];
  const bridgeOn = async (markdown: string) => {
    const note = await headlessNote(markdown);
    const text = paperText(note.realm, note.editor);
    return { note, text, bridge: { text: () => ({ title: "Mine", body: note.markdown() }) } as PaperBridge };
  };
  let ed = await bridgeOn(body);
  const view = { open: true, undecided: false, wanted: true, place: null as MarkedPlace | null, times: 0 };
  const landing: Landing = {
    open: () => (view.open ? { bridge: ed.bridge, undecided: view.undecided } : null),
    wanted: () => view.wanted,
    typing: { idle: () => time.now - time.typed, composing: () => time.composing },
    lock: w.lock,
    claim: { others: () => w.claimed !== null && w.claimed !== name, take: () => void (w.claimed = name), drop: () => void (w.claimed = null) },
    reading: async () => w.reading,
    insert: (_b, result) => {
      view.times++;
      return ed.text.insertAt(insertion(result, ed.bridge.text()).markdown, view.place) !== null;
    },
    wait: async (ms) => {
      time.now += ms;
      const due = then.filter((t) => t.at <= time.now - 10_000);
      then = then.filter((t) => !due.includes(t));
      for (const t of due) t.run();
    },
  };
  return {
    landing,
    view,
    time,
    after: (at: number, run: () => void) => void then.push({ at, run }),
    remount: async (markdown: string) => void (ed = await bridgeOn(markdown)),
    body: () => ed.note.markdown(),
  };
}
const saved = (landed: Landed, w: ReturnType<typeof world>) => {
  if (!("settled" in landed)) throw new Error(landed.at);
  w.reading = null; // applied
  landed.settled();
};

describe("a page from the phone lands in the note", () => {
  it("at once where nobody types", async () => {
    const w = world();
    const t = await tab(w, "One.");
    expect((await landPage(t.landing)).at).toBe("in");
    expect(t.body()).toBe("One.\n\nA copied line.");
    expect(t.time.now).toBe(10_000);
    expect(w.claimed).toBe("a");
  });

  it("waits for a pause, not longer than five seconds", async () => {
    const t = await tab(world(), "One.");
    t.time.typed = t.time.now;
    await landPage(t.landing);
    expect(t.time.now).toBe(11_000);
    const busy = await tab(world(), "One.");
    busy.landing.typing.idle = () => 50;
    await landPage(busy.landing);
    expect(busy.time.now).toBe(15_000);
  });

  it("never while a letter is being composed", async () => {
    const t = await tab(world(), "One.");
    t.time.composing = true;
    t.after(9000, () => (t.time.composing = false));
    await landPage(t.landing);
    expect(t.time.now).toBeGreaterThanOrEqual(19_000);
  });

  it("two tabs: once", async () => {
    const w = world();
    const a = await tab(w, "One.", "a");
    const b = await tab(w, "One.", "b");
    const first = landPage(a.landing);
    const second = landPage(b.landing);
    saved(await first, w);
    expect((await second).at).toBe("over");
    expect([a.view.times, b.view.times]).toEqual([1, 0]);
  });

  it("a tab that died in between: offered, not put in", async () => {
    const w = world();
    const a = await tab(w, "One.", "a");
    const landed = await landPage(a.landing);
    if (landed.at === "in") landed.free();
    const b = await tab(w, "One.", "b");
    expect((await landPage(b.landing)).at).toBe("offer");
    // …and pressed there, it goes in
    b.landing.pressed = true;
    expect((await landPage(b.landing)).at).toBe("in");
  });

  it("there already after a reload: only the server is told", async () => {
    const w = world();
    w.claimed = "before the reload";
    const t = await tab(w, "One.\n\nA copied line.");
    const landed = await landPage(t.landing);
    expect(landed.at).toBe("there");
    expect(t.view.times).toBe(0);
    saved(landed, w);
    expect(w.claimed).toBeNull();
  });

  it("handled on the phone, cancelled, or no answer: nothing goes in", async () => {
    const w = world();
    const t = await tab(w, "One.");
    w.reading = null;
    expect((await landPage(t.landing)).at).toBe("over");
    w.reading = ready({ status: "done", result: null });
    expect((await landPage(t.landing)).at).toBe("over");
    w.reading = ready({ status: "attention", result: null });
    expect((await landPage(t.landing)).at).toBe("later");
    t.landing.reading = () => Promise.reject(new TypeError());
    expect((await landPage(t.landing)).at).toBe("later");
    t.landing.reading = async () => ((t.view.wanted = false), ready());
    expect((await landPage(t.landing)).at).toBe("over");
    expect(t.body()).toBe("One.");
    // The next tab isn't kept waiting
    expect((await landPage((await tab(w, "One.", "b")).landing)).at).toBe("later");
  });

  it("the editor starts again while the page is fetched: into the new one", async () => {
    const t = await tab(world(), "One.\n\nTwo.");
    let asked = 0;
    t.landing.reading = async () => {
      if (!asked++) await t.remount("One.\n\nTwo.\n\nFrom another device.");
      return ready();
    };
    expect((await landPage(t.landing)).at).toBe("in");
    expect([asked, t.view.times]).toEqual([2, 1]);
    expect(t.body()).toBe("One.\n\nTwo.\n\nFrom another device.\n\nA copied line.");
  });

  it("which of two texts is asked first, and the note may be closed meanwhile", async () => {
    const t = await tab(world(), "One.");
    t.view.undecided = true;
    t.after(2000, () => (t.view.undecided = false));
    expect((await landPage(t.landing)).at).toBe("in");
    expect(t.time.now).toBeGreaterThanOrEqual(12_000);
    const shut = await tab(world(), "One.");
    shut.view.undecided = true;
    shut.after(500, () => (shut.view.open = false));
    expect((await landPage(shut.landing)).at).toBe("closed");
  });
});

it("another device leaves the page to the one that asked for a minute", () => {
  const at = Date.parse("2026-12-27T12:00:00Z");
  expect(leftToAsker(ready(), at + 20_000)).toBe(40_000);
  expect(leftToAsker(ready(), at + 60_000)).toBe(0);
  expect(leftToAsker(ready(), at - 3_600_000)).toBe(60_000);
  expect(leftToAsker(ready({ asked: false }), at)).toBe(0);
});
