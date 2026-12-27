import type { PaperReading, ScanRequest } from "@biblestdy/shared";
import { afterEach, describe, expect, it } from "vitest";
import { ApiError } from "~/lib/query";
import { askedFor, askedHere, dropAsked } from "./asked";
import { phoneAsks } from "./phone-asks";

const tick = () => new Promise((r) => setTimeout(r, 0));
const refused = (status: number, reason?: string) => new ApiError(status, reason ? { reason } : null, "no");

function setup() {
  let ids = 0;
  const server = new Map<string, ScanRequest>();
  const s = {
    now: 1_000_000,
    visible: true,
    list: [] as PaperReading[],
    ended: [] as string[],
    calls: [] as string[],
    fail: null as unknown,
    consent: null as (() => void) | null,
    server,
    timers: [] as (() => void)[],
    /** The next beat, and what it asked. */
    async beat() {
      s.now += 2000;
      for (const t of s.timers.splice(0)) t();
      await tick();
    },
  };
  const iso = (ms: number) => new Date(ms).toISOString();
  const answer = async <T,>(name: string, fn: () => T) => {
    s.calls.push(name);
    await tick();
    if (s.fail) throw s.fail;
    return fn();
  };
  const asks = phoneAsks({
    api: {
      ask: ({ id, noteId }) =>
        answer(`ask ${id}`, () => {
          const r = { id, noteId, askedAt: iso(s.now), expiresAt: iso(s.now + 1_800_000), phoneOpen: false, notified: 1, reading: server.get(id)?.reading ?? null } as ScanRequest;
          server.set(id, r);
          return r;
        }),
      get: (id) =>
        answer(`get ${id}`, () => {
          const r = server.get(id);
          if (!r) throw refused(404);
          return r;
        }),
      cancel: (id) =>
        answer(`cancel ${id}`, () => {
          if (!server.delete(id)) throw refused(404);
        }),
    },
    now: () => s.now,
    uuid: () => `r${++ids}`,
    visible: () => s.visible,
    later: (fn) => void s.timers.push(fn),
    readings: { all: () => s.list, put: (r) => void (s.list = [...s.list.filter((x) => x.id !== r.id), r]), drop: (id) => void (s.list = s.list.filter((r) => r.id !== id)), refetch: () => {} },
    ended: (n) => void s.ended.push(n),
    consent: (_n, go) => void (s.consent = go),
  });
  return { s, asks };
}
const reading = (id: string, status: PaperReading["status"], updatedAt = new Date(1_002_000).toISOString()) => ({ id, noteId: "n", status, updatedAt, pages: [{ id: "p", state: "uploaded" }] }) as unknown as PaperReading;

afterEach(() => askedHere().forEach((a) => dropAsked(a.id)));

describe("asking the phone", () => {
  it("is remembered before the server answers, with the place", async () => {
    const { asks } = setup();
    const place = { hash: "h", index: 2 };
    const asking = asks.ask({ noteId: "n", place });
    expect(askedFor("n")).toMatchObject({ id: "r1", place });
    expect(asks.all()[0]).toMatchObject({ asking: true });
    await asking;
    expect(asks.all()[0]).toMatchObject({ asking: false, request: { notified: 1 } });
  });

  it("a second press asks the same again, and moves the place", async () => {
    const { s, asks } = setup();
    await asks.ask({ noteId: "n", place: null, replaces: "old" });
    await asks.ask({ noteId: "n", place: { hash: "h", index: 0 } });
    expect(s.calls.filter((c) => c.startsWith("ask"))).toEqual(["ask r1", "ask r1"]);
    expect(askedFor("n")).toMatchObject({ place: { hash: "h", index: 0 }, replaces: "old" });
  });

  it("two presses in a row ask once", async () => {
    const { s, asks } = setup();
    await Promise.all([asks.ask({ noteId: "n", place: null }), asks.ask({ noteId: "n", place: null })]);
    expect(s.calls).toEqual(["ask r1"]);
  });

  it("not again while its page is read", async () => {
    const { s, asks } = setup();
    await asks.ask({ noteId: "n", place: null });
    s.list = [reading("r1", "reading")];
    await asks.ask({ noteId: "n", place: { hash: "x", index: 1 } });
    expect(s.calls).toEqual(["ask r1"]);
    expect(askedFor("n")!.place).toBeNull();
  });

  it("fails: said, forgotten after a reload, and the same button asks again", async () => {
    const { s, asks } = setup();
    s.fail = new TypeError("offline");
    await asks.ask({ noteId: "n", place: { hash: "h", index: 1 }, replaces: "old" });
    expect(asks.all()[0]).toMatchObject({ problem: "offline" });
    expect(askedFor("n")).toBeUndefined();
    s.fail = null;
    asks.again("n");
    await tick();
    await tick();
    expect(asks.all()[0]).toMatchObject({ problem: null, asking: false });
    expect(askedFor("n")).toMatchObject({ place: { hash: "h", index: 1 }, replaces: "old" });
  });

  it("an API without phones: said, nothing asked about", async () => {
    const { s, asks } = setup();
    s.fail = refused(404);
    await asks.ask({ noteId: "n", place: null });
    expect(asks.all()[0]).toMatchObject({ problem: "gone" });
    await s.beat();
    expect(s.calls).toEqual(["ask r1"]);
  });

  it("without the yes: asked for it, then asks", async () => {
    const { s, asks } = setup();
    s.fail = refused(403, "consent_required");
    await asks.ask({ noteId: "n", place: { hash: "h", index: 1 } });
    expect(asks.all()).toEqual([]);
    s.fail = null;
    s.consent!();
    await tick();
    expect(askedFor("n")).toMatchObject({ place: { hash: "h", index: 1 } });
  });
});

describe("waiting", () => {
  it("asks every beat while looked at, and leaves a page being read to the list", async () => {
    const { s, asks } = setup();
    await asks.ask({ noteId: "n", place: null });
    s.visible = false;
    await s.beat();
    expect(s.calls).toEqual(["ask r1"]);
    s.visible = true;
    s.server.get("r1")!.reading = reading("r1", "reading");
    await s.beat();
    await tick();
    expect(s.list.map((r) => r.status)).toEqual(["reading"]);
    await s.beat();
    expect(s.calls).toEqual(["ask r1", "get r1"]);
  });

  it("handled elsewhere: gone without a word", async () => {
    const { s, asks } = setup();
    await asks.ask({ noteId: "n", place: null });
    s.server.clear();
    await s.beat();
    await tick();
    expect(asks.all()).toEqual([]);
    expect(askedFor("n")).toBeUndefined();
    expect(s.ended).toEqual(["n"]);
  });

  it("no answer: keeps waiting", async () => {
    const { s, asks } = setup();
    await asks.ask({ noteId: "n", place: null });
    s.fail = new TypeError("offline");
    await s.beat();
    await tick();
    expect(asks.all()).toHaveLength(1);
    expect(asks.all()[0]!.problem).toBeNull();
  });

  it("unused for half an hour: leaves", async () => {
    const { s, asks } = setup();
    await asks.ask({ noteId: "n", place: null });
    s.now += 1_800_000;
    await s.beat();
    await tick();
    expect(asks.all()).toEqual([]);
  });
});

describe("no longer", () => {
  it("cancelled: gone at once, told until the server knows; gone there is fine", async () => {
    const { s, asks } = setup();
    await asks.ask({ noteId: "n", place: null });
    s.list = [reading("r1", "ready")];
    s.fail = new TypeError("offline");
    asks.cancel("r1");
    expect([asks.all(), s.list, askedFor("n")]).toEqual([[], [], undefined]);
    await tick();
    await tick();
    s.fail = null;
    await s.beat();
    expect(s.server.size).toBe(0);
    expect(s.calls.filter((c) => c === "cancel r1")).toHaveLength(2);
  });

  it("cancelled while it was being asked: taken back once it is there", async () => {
    const { s, asks } = setup();
    const asking = asks.ask({ noteId: "n", place: null });
    asks.cancel("r1");
    await asking;
    await tick();
    await tick();
    expect(s.server.size).toBe(0);
    expect(asks.all()).toEqual([]);
  });

  it("a new one after its page went in has a new id", async () => {
    const { asks } = setup();
    await asks.ask({ noteId: "n", place: null });
    asks.settled("r1");
    await asks.ask({ noteId: "n", place: null });
    expect(askedFor("n")!.id).toBe("r2");
  });
});
