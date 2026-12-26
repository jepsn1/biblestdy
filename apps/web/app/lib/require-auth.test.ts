import { afterEach, describe, expect, it, vi } from "vitest";

const getSession = vi.hoisted(() => vi.fn());
vi.mock("./auth-client", () => ({ authClient: { getSession, $store: { atoms: {} } } }));
vi.mock("./margin-drafts", () => ({ openMarginDrafts: vi.fn() }));
vi.mock("./note-drafts", () => ({ pruneDrafts: vi.fn(), setDraftUser: vi.fn() }));

import { requireAuth, sessionIfAny } from "./require-auth";
import { describeRouteError } from "./route-error";

afterEach(() => vi.clearAllMocks());

const outcome = () => requireAuth({ next: "/notes" }).catch((e: unknown) => e);

describe("requireAuth", () => {
  it.each([
    ["no session", { data: null, error: null }],
    ["a session the server refuses", { data: null, error: { status: 401 } }],
  ])("%s: to sign-in, and back", async (_, answer) => {
    getSession.mockResolvedValue(answer);
    const res = await outcome();
    expect(res).toBeInstanceOf(Response);
    expect((res as Response).headers.get("Location")).toMatch(/^\/signin\?next=/);
  });

  it.each([
    ["too many checks", 429, "unexpected"],
    ["the server down", 502, "unexpected"],
    ["no answer at all", 0, "unreachable"],
  ])("%s: the error page, never sign-in", async (_, status, kind) => {
    getSession.mockResolvedValue({ data: null, error: { status } });
    expect(describeRouteError(await outcome(), true).kind).toBe(kind);
  });

  it("a session: carried on", async () => {
    const data = { user: { id: "u" }, session: { id: "s" } };
    getSession.mockResolvedValue({ data, error: null });
    expect(await outcome()).toBe(data);
  });
});

describe("sessionIfAny (a page that also works signed out)", () => {
  it("nobody: null, not sign-in", async () => {
    getSession.mockResolvedValue({ data: null, error: null });
    expect(await sessionIfAny()).toBeNull();
  });

  it("no answer is not signed out", async () => {
    getSession.mockResolvedValue({ data: null, error: { status: 502 } });
    await expect(sessionIfAny()).rejects.toThrow();
  });
});
