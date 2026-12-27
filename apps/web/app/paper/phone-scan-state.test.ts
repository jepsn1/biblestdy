import type { PaperPageState, PaperReading, PaperReadingStatus, PhoneScanState, ScanRequest } from "@biblestdy/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "~/lib/query";
import { heldPages, memoryStore } from "./held-pages";
import type { PaperApi } from "./paper-api";
import { BEAT_MS, phoneScan, type PhoneScan, type PhoneScanDeps } from "./phone-scan-state";

type Page = { position: number; state: PaperPageState; errorCode: PaperReading["pages"][number]["errorCode"]; photo: Blob };

/** The server's side of one request; `down` = no network. */
function server() {
  const s = {
    down: false,
    waiting: true,
    refuse: null as string | null,
    reading: null as { status: PaperReadingStatus; pages: Map<string, Page> } | null,
    told: [] as PhoneScanState[],
    calls: [] as string[],
    others: [] as ScanRequest[],
  };
  const gone = () => new ApiError(404, null, "gone");
  const call = async (name: string) => {
    if (s.down) throw new TypeError("fetch failed");
    s.calls.push(name);
  };
  const there = () => {
    if (!s.reading) throw gone();
    return s.reading;
  };
  const wire = (): PaperReading => ({
    id: "req", target: "insert", noteId: "n1", noteDeleted: false, status: there().status, sample: true, place: null, result: null,
    createdAt: "", updatedAt: "", expiresAt: "", asked: true,
    pages: [...there().pages].map(([id, p]) => ({ id, position: p.position, state: p.state, width: 3, height: 4, errorCode: p.errorCode })),
  });
  const request = (over: Partial<ScanRequest> = {}): ScanRequest => ({
    id: "req", noteId: "n1", translationId: "WEB", locale: "da", askedAt: "2026-12-27T10:00:00Z", expiresAt: "", phoneOpen: true, notified: 0,
    reading: s.reading && wire(), ...over,
  });
  const api = {
    create: async (r) => {
      await call(`create ${r.id} ${r.noteId} ${r.asked}`);
      if (!s.waiting) throw gone();
      s.reading ??= { status: "collecting", pages: new Map() };
    },
    putPage: async (_, id, { jpeg, position }) => {
      await call(`put ${id}`);
      there().pages.set(id, { position, state: "uploaded", errorCode: null, photo: jpeg });
    },
    removePage: async (_, id) => (await call(`remove ${id}`), void there().pages.delete(id)),
    start: async () => {
      await call("start");
      if (s.refuse) throw new ApiError(409, { reason: s.refuse }, "no");
      there().status = "reading";
    },
    retryPage: async (_, id) => (await call(`retry ${id}`), void (there().status = "reading")),
    reading: async () => (await call("get"), wire()),
    discard: async () => (await call("discard"), void (s.reading = null)),
  } as Partial<PaperApi> as PaperApi;
  const requests = {
    requests: async () => (await call("list"), s.others),
    phone: async (_: string, state: PhoneScanState) => {
      if (s.down) throw new TypeError("fetch failed");
      if (!s.waiting || (s.reading && s.reading.status !== "collecting" && s.reading.status !== "attention")) throw gone();
      s.told.push(state);
      return request();
    },
  };
  /** The reader is done with it: these pages failed, the others are read. */
  const fail = (errors: Record<string, Page["errorCode"]>) => {
    there().status = "attention";
    for (const [id, p] of there().pages) Object.assign(p, errors[id] ? { state: "failed", errorCode: errors[id] } : { state: "read", errorCode: null });
    return wire();
  };
  return { s, api, requests, request, wire, fail };
}

const photo = (name: string) => new File([name], `${name}.jpg`, { type: "image/jpeg" });

describe("the phone's scan view", () => {
  let srv: ReturnType<typeof server>;
  let deps: PhoneScanDeps;
  let camera: ((files: File[]) => void)[];
  let holds: number;
  let sent: number;
  let others: string[];
  let open: PhoneScan[];
  const tick = () => vi.advanceTimersByTimeAsync(5);
  const start = (from: ScanRequest | string = srv.request()) => {
    const scan = phoneScan(deps, from);
    open.push(scan);
    return scan;
  };
  const take = async (scan: PhoneScan, ...names: string[]) => {
    for (const name of names) {
      scan.scan();
      camera.pop()!([photo(name)]);
      await vi.waitFor(() => expect(["sent", "unsent"]).toContain(scan.getState().sheet.pages.at(-1)?.upload));
    }
  };
  const again = async (scan: PhoneScan, id: string, name: string) => {
    scan.retake(id);
    camera.pop()!([photo(name)]);
    await vi.waitFor(() => expect(scan.getState().sheet.pages.find((p) => p.id === id)).toMatchObject({ state: null, upload: "sent" }));
  };

  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, "error").mockImplementation(() => {});
    srv = server();
    camera = [];
    others = [];
    open = [];
    holds = sent = 0;
    let seq = 0;
    deps = {
      api: srv.api,
      requests: srv.requests,
      held: heldPages(memoryStore()),
      userId: "anna",
      prepare: async (b) => ({ jpeg: new Blob([await b.text()]), width: 3, height: 4 }),
      uuid: () => `p${++seq}`,
      holdUpdates: () => {
        let held = true;
        holds++;
        return () => {
          if (held) holds--;
          held = false;
        };
      },
      choose: () => new Promise((resolve) => camera.push(resolve)),
      visible: () => true,
      onReading: () => {},
      onSent: () => sent++,
      onOther: (r) => others.push(r.id),
    };
  });
  afterEach(() => {
    open.forEach((s) => s.leave());
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("scan, send, done: the page goes to the request's own note", async () => {
    const scan = start();
    expect(scan.getState().view).toBe("start");
    await take(scan, "one");
    expect(scan.getState()).toMatchObject({ view: "pages", count: 1 });
    expect(srv.s.calls).toContain("create req n1 true");
    const sending = scan.send();
    expect(scan.getState().view).toBe("sending");
    await sending;
    expect(scan.getState().view).toBe("sent");
    expect(sent).toBe(1);
    expect(srv.s.told).toEqual(["open", "camera", "open"]);
    // While it is read the server knows of no waiting request: still Sent
    scan.wake();
    await vi.advanceTimersByTimeAsync(BEAT_MS * 2);
    expect(scan.getState().view).toBe("sent");
  });

  it("opens at once from a notification's id, and finds the rest itself", async () => {
    const first = start();
    await take(first, "one");
    first.leave();
    const scan = start("req");
    expect(scan.getState().view).toBe("start");
    await tick();
    expect(scan.getState().view).toBe("pages");
    // A page of an earlier visit goes from the server too
    scan.remove("p1");
    await tick();
    expect(srv.s.calls).toContain("remove p1");
    expect(scan.getState().view).toBe("start");
  });

  it("says Sent only once the server took them", async () => {
    const scan = start();
    await take(scan, "one");
    srv.s.refuse = "busy";
    await scan.send();
    expect(scan.getState()).toMatchObject({ view: "pages", sheet: { problem: "busy" } });
    srv.s.refuse = null;
    scan.tryAgain();
    await tick();
    expect(scan.getState().view).toBe("sent");
  });

  it("is Sent when only the answer after it is lost", async () => {
    deps.api = {
      ...srv.api,
      reading: async () => {
        throw new TypeError("fetch failed");
      },
    };
    const scan = start();
    await take(scan, "one");
    await scan.send();
    expect(scan.getState().view).toBe("sent");
  });

  it("no network: the pages stay, and go when it is back", async () => {
    const scan = start();
    await tick();
    srv.s.down = true;
    await take(scan, "one");
    await scan.send();
    expect(scan.getState()).toMatchObject({ view: "pages", sheet: { problem: "offline" } });
    expect(await deps.held.of("anna")).toHaveLength(1);
    srv.s.down = false;
    scan.wake();
    await tick();
    expect(scan.getState().sheet).toMatchObject({ problem: null, pages: [{ upload: "sent" }] });
  });

  it("closing never cancels: the computer is only told that the phone went away", async () => {
    const scan = start();
    await take(scan, "one");
    expect(scan.unsent()).toBe(1);
    scan.leave();
    await tick();
    expect(srv.s.told.at(-1)).toBe("closed");
    expect(srv.s.calls).not.toContain("discard");
    expect(srv.s.reading!.pages.size).toBe(1);
    expect(holds).toBe(0);
  });

  it("Delete removes the pages; the request waits on, and a new view starts empty", async () => {
    const scan = start();
    await take(scan, "one");
    expect(await scan.deletePages()).toBe(true);
    scan.leave();
    await tick();
    expect(srv.s.reading).toBeNull();
    expect(srv.s.told.at(-1)).toBe("closed");
    const next = start();
    await tick();
    expect(next.getState().view).toBe("start");
    await take(next, "two");
    expect(srv.s.reading!.pages.size).toBe(1);
  });

  it("the request ends: said, also when the camera was open, and nothing is kept", async () => {
    const scan = start();
    await tick();
    scan.scan();
    srv.s.waiting = false;
    await vi.advanceTimersByTimeAsync(BEAT_MS * 3);
    expect(scan.getState().view).toBe("start"); // behind the camera nothing is asked
    camera.pop()!([photo("late")]);
    await vi.waitFor(() => expect(scan.getState().view).toBe("over"));
    await tick();
    expect(await deps.held.of("anna")).toEqual([]);
  });

  it("ended with nothing scanned, and a newer one waits: that one takes over", async () => {
    const scan = start();
    await tick();
    srv.s.waiting = false;
    srv.s.others = [srv.request({ id: "newer" })];
    await vi.advanceTimersByTimeAsync(BEAT_MS);
    expect(others).toEqual(["newer"]);
    expect(scan.getState().view).toBe("start");
  });

  it("another phone sent them first: over", async () => {
    const scan = start();
    await take(scan, "one");
    srv.s.reading!.status = "reading";
    await vi.advanceTimersByTimeAsync(BEAT_MS);
    expect(scan.getState().view).toBe("over");
  });

  it("a page fails while Sent is open: scan it again, the good ones stay", async () => {
    const scan = start();
    await take(scan, "one", "two");
    await scan.send();
    scan.sync(srv.fail({ p2: "unreadable" }));
    expect(scan.getState()).toMatchObject({ view: "retake", failed: { id: "p2" } });
    await again(scan, "p2", "better");
    expect(scan.getState()).toMatchObject({ view: "pages", count: 1, sheet: { shown: "p2" } });
    await scan.send();
    expect(scan.getState().view).toBe("sent");
    expect(await srv.s.reading!.pages.get("p1")!.photo.text()).toBe("one");
    expect(await srv.s.reading!.pages.get("p2")!.photo.text()).toBe("better");
  });

  it("the second time it fails is heard too", async () => {
    const scan = start();
    await take(scan, "one");
    await scan.send();
    scan.sync(srv.fail({ p1: "unreadable" }));
    await again(scan, "p1", "better");
    await scan.send();
    expect(scan.getState().view).toBe("sent");
    scan.sync(srv.fail({ p1: "unreadable" }));
    expect(scan.getState().view).toBe("retake");
  });

  it("the reader failed, not the page: it is read again as it is", async () => {
    const scan = start();
    await take(scan, "one");
    await scan.send();
    scan.sync(srv.fail({ p1: "service" }));
    expect(scan.getState().view).toBe("retake");
    scan.readAgain("p1");
    await tick();
    expect(scan.getState().view).toBe("sent");
  });

  it("too much on a page: its other half goes right behind it", async () => {
    const scan = start();
    await take(scan, "one", "two");
    await scan.send();
    scan.sync(srv.fail({ p1: "too_long" }));
    await again(scan, "p1", "top half");
    expect(scan.getState()).toMatchObject({ view: "pages", halved: true });
    await take(scan, "bottom half");
    expect(scan.getState()).toMatchObject({ halved: false, count: 2 });
    expect(scan.getState().sheet.pages.map((p) => p.id)).toEqual(["p1", "p3", "p2"]);
  });

  it("a refused page is only in the way when nothing else is to do", async () => {
    const scan = start();
    await take(scan, "one", "two");
    await scan.send();
    scan.sync(srv.fail({ p1: "refused", p2: "blank" }));
    expect(scan.getState().failed!.id).toBe("p2");
    await again(scan, "p2", "better");
    expect(scan.getState()).toMatchObject({ view: "pages", count: 1 });
    await scan.send();
    scan.sync(srv.fail({ p1: "refused" }));
    expect(scan.getState()).toMatchObject({ view: "retake", failed: { id: "p1" } });
  });
});
