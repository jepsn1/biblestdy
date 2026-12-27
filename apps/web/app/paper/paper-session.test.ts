import type { PaperPageState, PaperReading, PaperReadingStatus } from "@biblestdy/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "~/lib/query";
import { heldPages, memoryStore, type HeldPage } from "./held-pages";
import type { PaperApi } from "./paper-api";
import { paperSession, sendHeldPages, type SessionDeps } from "./paper-session";
import { UndecodableImage } from "./prepare-image";

/** A paper API that keeps readings in memory; `down` = no network. */
function fakeApi() {
  const readings = new Map<string, { status: PaperReadingStatus; pages: Map<string, { position: number; state: PaperPageState; photo: Blob }> }>();
  const calls: string[] = [];
  const net = { down: false, refuse: null as string | null };
  const call = async (name: string) => {
    if (net.down) throw new TypeError("fetch failed");
    calls.push(name);
  };
  const of = (id: string) => {
    const r = readings.get(id);
    if (!r) throw new ApiError(404, null, "gone");
    return r;
  };
  const wire = (id: string): PaperReading => ({
    id, target: "new", noteId: null, noteDeleted: false, status: of(id).status, sample: true, place: null, result: null,
    createdAt: "", updatedAt: "", expiresAt: "",
    pages: [...of(id).pages].map(([pid, p]) => ({ id: pid, position: p.position, state: p.state, width: 3, height: 4, errorCode: null })),
  });
  const api: PaperApi = {
    readings: async () => [...readings.keys()].map(wire),
    reading: async (id) => (await call("get"), wire(id)),
    create: async (r) => {
      await call("create");
      if (!readings.has(r.id)) readings.set(r.id, { status: "collecting", pages: new Map() });
    },
    putPage: async (id, pid, { jpeg, position }) => {
      await call(`put ${pid}`);
      of(id).pages.set(pid, { position, state: "uploaded", photo: jpeg });
    },
    removePage: async (id, pid) => (await call(`remove ${pid}`), void of(id).pages.delete(pid)),
    start: async (id) => {
      await call("start");
      if (net.refuse) throw new ApiError(429, { reason: net.refuse }, "no");
      of(id).status = "reading";
    },
    retryPage: async () => call("retry"),
    skipPage: async () => call("skip"),
    applied: async () => call("applied"),
    discard: async (id) => (await call("discard"), void readings.delete(id)),
    photo: async (pid) => (await call(`photo ${pid}`), [...readings.values()].flatMap((r) => [...r.pages]).find(([p]) => p === pid)![1].photo),
    thumb: async (pid) => (await call(`thumb ${pid}`), new Blob()),
  };
  return { api, readings, calls, net };
}

const photo = (name: string) => new Blob([name], { type: "image/jpeg" });

describe("paperSession", () => {
  let server: ReturnType<typeof fakeApi>;
  let deps: SessionDeps;
  let holds = 0;
  let seq = 0;
  const from = {
    target: "new" as const,
    noteId: null,
    describe: async () => ({ target: "new" as const, translationId: "WEB", locale: "da" as const }),
  };
  const quiet = () => vi.waitFor(() => expect(holds).toBe(0));

  beforeEach(() => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    server = fakeApi();
    holds = seq = 0;
    deps = {
      api: server.api,
      held: heldPages(memoryStore()),
      userId: "anna",
      prepare: async (b, turns = 0) => {
        const text = await b.text();
        if (text === "broken") throw new UndecodableImage();
        return { jpeg: photo(text + "↻".repeat(turns)), width: 3, height: 4 };
      },
      uuid: () => `id${seq++}`,
      holdUpdates: () => (holds++, () => void holds--),
      onReading: () => {},
    };
  });
  const sentText = async (pid: string) => server.readings.get("id0")!.pages.get(pid)!.photo.text();

  it("sends each page at once, makes the reading once, and keeps nothing after", async () => {
    const s = paperSession(deps, from);
    s.add([photo("one"), photo("two")]);
    expect(holds).toBe(1);
    await quiet();
    expect(server.calls.filter((c) => c === "create")).toHaveLength(1);
    expect(s.getState().pages.map((p) => [p.id, p.position, p.upload])).toEqual([["id1", 0, "sent"], ["id2", 64, "sent"]]);
    expect(await deps.held.of("anna")).toEqual([]);
    expect(server.calls).not.toContain("start");
  });

  it("offline: the photo stays, and reading it sends it first", async () => {
    server.net.down = true;
    const s = paperSession(deps, from);
    s.add([photo("one")]);
    await vi.waitFor(() => expect(s.getState().problem).toBe("offline"));
    expect(s.getState().pages[0]!.upload).toBe("unsent");
    expect(await deps.held.of("anna")).toHaveLength(1);
    expect(holds).toBe(1);
    expect(await s.start()).toBe(false);
    server.net.down = false;
    expect(await s.start()).toBe(true);
    expect(s.getState().status).toBe("reading");
    expect(s.getState().problem).toBeNull();
    expect(holds).toBe(0);
  });

  it("an app that was ended: the next visit sends what was held", async () => {
    server.net.down = true;
    paperSession(deps, from).add([photo("one"), photo("two")]);
    await vi.waitFor(async () => expect(await deps.held.of("anna")).toHaveLength(2));
    expect(await sendHeldPages(deps)).toBe(false);
    server.net.down = false;
    expect(await sendHeldPages(deps, (id) => id === "id0")).toBe(false);
    expect(await sendHeldPages(deps)).toBe(true);
    expect(server.readings.get("id0")!.pages.size).toBe(2);
    expect(await deps.held.of("anna")).toEqual([]);
  });

  it("one refused reading doesn't keep the next ones back", async () => {
    const reading = (id: string) => ({ id, target: "new" as const, translationId: "WEB", locale: "da" as const });
    for (const id of ["r1", "r2"]) {
      await deps.held.hold({ id: `${id}-page`, userId: "anna", reading: reading(id), position: 0, width: 3, height: 4, jpeg: new ArrayBuffer(2) });
    }
    const { create } = server.api;
    server.api.create = async (r) => {
      if (r.id === "r1") throw new ApiError(404, null, "gone"); // its note was deleted
      return create(r);
    };
    expect(await sendHeldPages(deps)).toBe(true);
    expect(server.readings.get("r2")!.pages.size).toBe(1);
    // Kept, for Notes to offer; never thrown away for being refused
    expect((await deps.held.of("anna")).map((p) => p.id)).toEqual(["r1-page"]);
  });

  it("a computer that no longer waits: its pages are let go of, not kept for a note of their own", async () => {
    const reading = { id: "r1", target: "insert" as const, noteId: "n1", translationId: "WEB", locale: "da" as const, asked: true as const };
    await deps.held.hold({ id: "p1", userId: "anna", reading, position: 0, width: 3, height: 4, jpeg: new ArrayBuffer(2) });
    server.api.create = async () => {
      throw new ApiError(404, null, "gone");
    };
    await sendHeldPages(deps);
    expect(await deps.held.of("anna")).toEqual([]);
  });

  it("lets go of a photo the server has, when it was read before we heard", async () => {
    const s = paperSession(deps, from);
    s.add([photo("one")]);
    await quiet();
    const reading = { id: "id0", target: "new" as const, translationId: "WEB", locale: "da" as const };
    for (const id of ["id1", "never-sent"]) {
      await deps.held.hold({ id, userId: "anna", reading, position: 0, width: 3, height: 4, jpeg: new ArrayBuffer(2) });
    }
    server.api.putPage = async () => {
      throw new ApiError(409, { reason: "busy" }, "no");
    };
    await sendHeldPages(deps);
    expect((await deps.held.of("anna")).map((p) => p.id)).toEqual(["never-sent"]);
  });

  it("goes on with photos the server never heard of", async () => {
    server.net.down = true;
    const first = paperSession(deps, from);
    first.add([photo("one")]);
    await vi.waitFor(() => expect(first.getState().problem).toBe("offline"));
    server.net.down = false;
    const [{ reading }] = (await deps.held.of("anna")) as [HeldPage];
    const s = paperSession(deps, { ...from, unsent: reading });
    await vi.waitFor(() => expect(s.getState().pages[0]?.upload).toBe("sent"));
    expect(server.readings.get(reading.id)!.pages.size).toBe(1);
  });

  it("closed with a photo kept here, it holds no update back; one kept nowhere does", async () => {
    server.net.down = true;
    const s = paperSession(deps, from);
    s.add([photo("one")]);
    await vi.waitFor(() => expect(s.getState().problem).toBe("offline"));
    expect(holds).toBe(1);
    s.leave();
    expect(holds).toBe(0);
    vi.spyOn(console, "error").mockImplementation(() => {});
    const full: SessionDeps = { ...deps, held: { ...deps.held, hold: () => Promise.reject(new Error("no room")) } };
    const only = paperSession(full, from);
    only.add([photo("two")]);
    await vi.waitFor(() => expect(only.getState().problem).toBe("offline"));
    only.leave();
    expect(holds).toBe(1);
  });

  it("turns the photo it has, in order, and the last one wins", async () => {
    const s = paperSession(deps, from);
    s.add([photo("one")]);
    s.turn("id1");
    s.turn("id1");
    await quiet();
    expect(await sentText("id1")).toBe("one↻↻");
  });

  it("leaves out a file it can't open, and photos beyond the limit", async () => {
    const s = paperSession(deps, from);
    s.add([photo("broken")]);
    await vi.waitFor(() => expect(s.getState().problem).toBe("undecodable"));
    expect(s.getState().pages).toEqual([]);
    s.add(Array.from({ length: 8 }, (_, i) => photo(String(i))));
    expect(s.getState().problem).toBe("full");
    await quiet();
    expect(s.getState().pages).toHaveLength(6);
  });

  it("a retake that can't be opened keeps the photo before it", async () => {
    const s = paperSession(deps, from);
    s.add([photo("one")]);
    await quiet();
    s.retake("id1", photo("broken"));
    await vi.waitFor(() => expect(s.getState().problem).toBe("undecodable"));
    expect(s.getState().pages[0]!.upload).toBe("sent");
    expect(await sentText("id1")).toBe("one");
  });

  it("says why it couldn't start, with the pages kept", async () => {
    const s = paperSession(deps, from);
    s.add([photo("one")]);
    server.net.refuse = "user";
    expect(await s.start()).toBe(false);
    expect(s.getState()).toMatchObject({ problem: "user", status: "collecting", busy: false });
    expect(s.getState().pages).toHaveLength(1);
  });

  it("puts a page back when the server couldn't remove it", async () => {
    const s = paperSession(deps, from);
    s.add([photo("one"), photo("two")]);
    await quiet();
    server.net.down = true;
    s.remove("id1");
    expect(s.getState().pages.map((p) => p.id)).toEqual(["id2"]);
    await vi.waitFor(() => expect(s.getState().problem).toBe("offline"));
    expect(s.getState().pages.map((p) => p.id)).toEqual(["id1", "id2"]);
  });

  it("discards everywhere, and nothing sent late brings it back", async () => {
    const s = paperSession(deps, from);
    s.add([photo("one")]);
    expect(await s.discard()).toBe(true);
    expect(server.readings.size).toBe(0);
    expect(await deps.held.of("anna")).toEqual([]);
    expect(holds).toBe(0);
  });

  it("throws away photos that never left the device without asking the server", async () => {
    server.net.down = true;
    const s = paperSession(deps, from);
    s.add([photo("one")]);
    expect(await s.discard()).toBe(true);
    expect(await deps.held.of("anna")).toEqual([]);
  });

  it("a stopped reading gives its photos back", async () => {
    const s = paperSession(deps, from);
    s.add([photo("one"), photo("two")]);
    await s.start();
    const photos = await s.cancel();
    expect(await Promise.all(photos!.map((p) => p.jpeg.text()))).toEqual(["one", "two"]);
    const next = paperSession(deps, from);
    next.add(photos!);
    await quiet();
    expect([...server.readings.keys()]).toEqual([next.getState().readingId]);
    expect(next.getState().pages).toHaveLength(2);
  });

  it("resumes with the server's pages, and those still on this device", async () => {
    const first = paperSession(deps, from);
    first.add([photo("one")]);
    await quiet();
    server.net.down = true;
    first.add([photo("two")]);
    await vi.waitFor(() => expect(first.getState().problem).toBe("offline"));
    server.net.down = false;
    const again = paperSession(deps, { ...from, resume: await server.api.reading("id0") });
    await vi.waitFor(() => expect(again.getState().pages.map((p) => [p.id, p.upload])).toEqual([["id1", "sent"], ["id2", "sent"]]));
    again.turn("id1"); // its photo is only on the server
    await vi.waitFor(async () => expect(await sentText("id1")).toBe("one↻"));
  });

  it("puts the other half of a page right behind it, here and on the server", async () => {
    const s = paperSession(deps, from);
    s.add([photo("one"), photo("two"), photo("three")]);
    const [half] = s.add([photo("one, second half")], "id1");
    // Two at once, in their order; the next one is last again
    s.add([photo("a"), photo("b")], half);
    expect(s.getState().pages.map((p) => p.id)).toEqual(["id1", half, "id5", "id6", "id2", "id3"]);
    await quiet();
    const there = [...server.readings.get("id0")!.pages].sort(([, a], [, b]) => a.position - b.position);
    expect(there.map(([id]) => id)).toEqual(["id1", half, "id5", "id6", "id2", "id3"]);
    s.remove("id5");
    s.add([photo("last")]);
    expect(s.getState().pages.at(-1)!.id).toBe("id7");
  });

  it("never asks for a place the server doesn't take, however often pages are swapped", async () => {
    const s = paperSession(deps, from);
    for (let i = 0; i < 40; i++) {
      const [id] = s.add([photo(String(i))]);
      if (i % 2) s.remove(id!);
      if (s.getState().pages.length > 4) s.remove(s.getState().pages[0]!.id);
    }
    const { pages } = s.getState();
    expect(Math.max(...pages.map((p) => p.position))).toBeLessThanOrEqual(999);
    expect(pages.map((p) => Number(p.id.slice(2)))).toEqual(pages.map((p) => Number(p.id.slice(2))).toSorted((a, b) => a - b));
    await quiet();
  });

  it("a page taken again after it couldn't be read: the new photo is read", async () => {
    const s = paperSession(deps, from);
    s.add([photo("one")]);
    await s.start();
    server.readings.get("id0")!.status = "attention";
    s.sync(await server.api.reading("id0"));
    s.retake("id1", photo("better"));
    expect(await s.start()).toBe(true);
    expect(s.getState().status).toBe("reading");
    expect(await sentText("id1")).toBe("better");
  });
});
