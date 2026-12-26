import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const server = vi.hoisted(() => {
  const start = { data: null as unknown, error: null as unknown, isPending: true, isRefetching: false };
  let value = { ...start };
  const heard = new Set<() => void>();
  const set = (next: Partial<typeof value>) => {
    value = { ...value, ...next };
    heard.forEach((l) => l());
  };
  /** As the auth client's: an error keeps what it held, but for a 401. */
  const refetch = async () => {
    set({ isPending: value.data === null, isRefetching: true, error: null });
    await Promise.resolve();
    const { data, error } = (await fake.answer()) as { data: unknown; error: { status?: number } | null };
    set({ data: error && error.status !== 401 ? value.data : data, error, isPending: false, isRefetching: false });
  };
  const fake = {
    answer: vi.fn(),
    signedOut: () => set(start),
    store: {
      get: () => ({ ...value, refetch }),
      set,
      listen: (l: () => void) => {
        // The first one makes it ask
        if (heard.add(l).size === 1) setTimeout(() => void refetch(), 0);
        return () => heard.delete(l);
      },
    },
  };
  return fake;
});
vi.mock("./auth-client", () => ({ authClient: { $store: { atoms: { session: server.store } } } }));
vi.mock("./margin-drafts", () => ({ openMarginDrafts: vi.fn() }));
vi.mock("./note-drafts", () => ({ pruneDrafts: vi.fn(), setDraftUser: vi.fn() }));
const kept = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (k: string) => kept.get(k) ?? null,
  setItem: (k: string, v: string) => kept.set(k, v),
  removeItem: (k: string) => kept.delete(k),
});

import { redirectIfAuthed, requireAuth, sessionIfAny } from "./require-auth";
import { describeRouteError } from "./route-error";
import { forgetSession } from "./session";
import { noteBusy, SessionBusy } from "./session-busy";

const data = { user: { id: "u", name: "", email: "u@x.dk", defaultHighlightColor: "blue" }, session: { id: "s", token: "secret", expiresAt: new Date(Date.now() + 1e9).toISOString() } };
const busy = { data: null, error: { status: 429 } };

beforeEach(() => {
  server.signedOut();
  kept.clear();
});
afterEach(() => {
  forgetSession();
  vi.clearAllMocks();
});

const outcome = () => requireAuth({ next: "/notes" }).catch((e: unknown) => e);

describe("requireAuth", () => {
  it.each([
    ["no session", { data: null, error: null }],
    ["a session the server refuses", { data: null, error: { status: 401 } }],
  ])("%s: to sign-in, and back", async (_, answer) => {
    server.answer.mockResolvedValue(answer);
    const res = await outcome();
    expect(res).toBeInstanceOf(Response);
    expect((res as Response).headers.get("Location")).toMatch(/^\/signin\?next=/);
  });

  it.each([
    ["too many checks, nobody known here", 429, "busy"],
    ["the server down", 502, "unexpected"],
    ["no answer at all", 0, "unreachable"],
  ])("%s: the error page, never sign-in", async (_, status, kind) => {
    server.answer.mockResolvedValue({ data: null, error: { status } });
    expect(describeRouteError(await outcome(), true).kind).toBe(kind);
  });

  it("a session: carried on", async () => {
    server.answer.mockResolvedValue({ data, error: null });
    expect(await outcome()).toBe(data);
  });
});

describe("sessionIfAny (a page that also works signed out)", () => {
  it("nobody: null, not sign-in", async () => {
    server.answer.mockResolvedValue({ data: null, error: null });
    expect(await sessionIfAny()).toBeNull();
  });

  it("no answer is not signed out", async () => {
    server.answer.mockResolvedValue({ data: null, error: { status: 502 } });
    await expect(sessionIfAny()).rejects.toThrow();
  });
});

describe("too busy to say who it is", () => {
  const known = async () => {
    server.answer.mockResolvedValue({ data, error: null });
    await requireAuth();
    server.signedOut(); // the page is loaded again
    server.answer.mockResolvedValue(busy);
  };

  it("someone signed in here goes on reading, and it is asked again after the wait", async () => {
    await known();
    noteBusy(new Headers({ "x-retry-after": "40" }));
    vi.useFakeTimers();
    try {
      expect((await requireAuth()).user).toMatchObject({ id: "u", email: "u@x.dk", defaultHighlightColor: "blue" });
      const asked = server.answer.mock.calls.length;
      server.answer.mockResolvedValue({ data, error: null });
      await vi.advanceTimersByTimeAsync(39_000);
      expect(server.answer).toHaveBeenCalledTimes(asked);
      await vi.advanceTimersByTimeAsync(32_000);
      expect(server.answer).toHaveBeenCalledTimes(asked + 1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("the session's key is never kept", async () => {
    await known();
    expect([...kept.values()].join()).not.toContain("secret");
  });

  it("nobody known: a wait as long as the server's, spread a little", async () => {
    server.answer.mockResolvedValue(busy);
    noteBusy(new Headers({ "x-retry-after": "40" }));
    const e = (await outcome()) as SessionBusy;
    expect(e).toBeInstanceOf(SessionBusy);
    expect(e.waitMs).toBeGreaterThan(39_000);
    expect(e.waitMs).toBeLessThanOrEqual(50_000);
  });

  it("signed out here: not let in again", async () => {
    await known();
    forgetSession();
    await expect(redirectIfAuthed("/notes")).resolves.toBeUndefined();
    expect(await outcome()).toBeInstanceOf(SessionBusy);
  });

  it("a session that has run out isn't known", async () => {
    server.answer.mockResolvedValue({ data: { ...data, session: { ...data.session, expiresAt: new Date(Date.now() - 1).toISOString() } }, error: null });
    await requireAuth();
    server.signedOut();
    server.answer.mockResolvedValue(busy);
    expect(await outcome()).toBeInstanceOf(SessionBusy);
  });
});

describe("how often it is asked", () => {
  it("held already: not again", async () => {
    server.answer.mockResolvedValue({ data, error: null });
    await requireAuth({ cached: true });
    await requireAuth({ cached: true });
    expect(server.answer).toHaveBeenCalledTimes(1);
  });
});
