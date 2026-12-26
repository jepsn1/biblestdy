import type { Annotation } from "@biblestdy/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { clearAllDrafts, setDraftUser } from "./note-drafts";
import { ApiError, queryClient } from "./query";
import { dropMarginDraft, keepMarginDraft, marginDraft, newId, openMarginDrafts, sendMarginDraft, keepTyped, withMarginDrafts } from "./margin-drafts";

type Sent = { method: string; url: string; body: Record<string, unknown> | null };
let sent: Sent[] = [];
/** What the server answers to each request, in order. */
let answers: ((s: Sent) => unknown)[] = [];
vi.mock("./query", async (original) => ({
  ...(await original<typeof import("./query")>()),
  api: async (url: string, init?: RequestInit) => {
    const s = { method: init?.method ?? "GET", url, body: init?.body ? JSON.parse(init.body as string) : null };
    sent.push(s);
    const answer = answers.shift();
    if (!answer) throw new TypeError("Failed to fetch");
    return answer(s);
  },
}));

const store = new Map<string, string>();
const storage = new Proxy({} as Storage, {
  ownKeys: () => [...store.keys()],
  getOwnPropertyDescriptor: (_, k) => (store.has(k as string) ? { enumerable: true, configurable: true, value: store.get(k as string) } : undefined),
  get: (_, k) =>
    ({ getItem: (x: string) => store.get(x) ?? null, setItem: (x: string, v: string) => store.set(x, v), removeItem: (x: string) => store.delete(x) })[k as "getItem"],
});
vi.stubGlobal("localStorage", storage);
vi.stubGlobal("sessionStorage", storage);

const row = (id: string, text: string | null = "Hello"): Annotation => ({
  id, text, translationId: "WEB", book: "JHN", chapter: 3, startVerse: 2, startWord: 0, endVerse: 3, endWord: 5, mark: null, quote: "He came",
});
const key = ["annotations", "WEB", "JHN", 3];
const listed = () => queryClient.getQueryData<Annotation[]>(key)!.map((a) => [a.id, a.text]);
/** The server's row: what was sent, with the row it makes. */
const saves = (s: Sent) => ({ ...row(""), ...s.body, id: (s.body?.id as string) ?? s.url.split("/").pop() });
const refuses = (status: number) => () => {
  throw new ApiError(status, null, String(status));
};
let user = 0;

beforeEach(() => {
  sent = [];
  answers = [];
  store.clear();
  setDraftUser(`u${++user}`); // a new one: nothing left from the last test
  openMarginDrafts();
  queryClient.setQueryData(key, []);
});

describe("margin notes not saved yet", () => {
  it("stand on the device until the server has them, then go", async () => {
    keepMarginDraft(row("a"));
    expect(store.size).toBe(1);
    await expect(sendMarginDraft("a")).rejects.toThrow();
    expect(marginDraft("a")).toMatchObject({ text: "Hello", failed: true });
    expect(store.size).toBe(1);
    keepMarginDraft(row("a")); // being tried again: not failed until it does
    expect(marginDraft("a")?.failed).toBeUndefined();
    answers = [saves];
    await sendMarginDraft("a");
    expect(marginDraft("a")).toBeUndefined();
    expect(store.size).toBe(0);
    expect(listed()).toEqual([["a", "Hello"]]);
    expect(sent.map((s) => [s.method, s.body?.id])).toEqual([["POST", "a"], ["POST", "a"]]); // the same id again
  });

  it("a retry that meets the first try's row follows with the newer text", async () => {
    keepMarginDraft(row("a", "Hello there"));
    answers = [() => row("a", "Hello"), saves];
    await sendMarginDraft("a");
    expect(sent.map((s) => [s.method, s.url, s.body?.text])).toEqual([
      ["POST", "/api/annotations", "Hello there"],
      ["PATCH", "/api/annotations/a", "Hello there"],
    ]);
    expect(listed()).toEqual([["a", "Hello there"]]);
    expect(store.size).toBe(0);
  });

  it("written on while it is being sent: that is sent too, one after the other", async () => {
    keepMarginDraft(row("a"));
    answers = [
      (s) => {
        keepMarginDraft(row("a", "Hello again"));
        return saves(s);
      },
      saves,
    ];
    await Promise.all([sendMarginDraft("a"), sendMarginDraft("a")]);
    expect(sent.map((s) => [s.method, s.body?.text])).toEqual([["POST", "Hello"], ["PATCH", "Hello again"]]);
    expect(listed()).toEqual([["a", "Hello again"]]);
  });

  it("removed while it is being sent: removed on the server too", async () => {
    keepMarginDraft(row("a"));
    answers = [
      (s) => {
        dropMarginDraft("a");
        return saves(s);
      },
      () => ({ ok: true }),
    ];
    await sendMarginDraft("a");
    expect(sent[1]).toMatchObject({ method: "DELETE", url: "/api/annotations/a" });
    expect(listed()).toEqual([]);
  });

  it("an edit whose row is gone, or an id that is taken: saved as a new one, asked once", async () => {
    for (const [known, status] of [[true, 404], [false, 409]] as const) {
      sent = [];
      keepMarginDraft(row("a"), known);
      answers = [refuses(status), saves];
      await sendMarginDraft("a");
      expect(sent[1]).toMatchObject({ method: "POST", body: { text: "Hello" } });
      expect(sent[1].body?.id).not.toBe("a");
      expect(store.size).toBe(0);
    }
    keepMarginDraft(row("b"));
    answers = [refuses(409), refuses(409), saves];
    await expect(sendMarginDraft("b")).rejects.toThrow();
    expect(answers).toHaveLength(1); // no endless asking
    expect(store.size).toBe(1); // and still not lost
  });

  it("an older server that makes its own id: its row, no second one", async () => {
    keepMarginDraft(row("a"));
    answers = [(s) => ({ ...(saves(s) as object), id: "srv" })];
    await sendMarginDraft("a");
    expect(listed()).toEqual([["srv", "Hello"]]);
    expect(marginDraft("srv")).toBeUndefined();
  });

  it("are read and sent when the app opens: this user's, not older than 30 days", async () => {
    const at = Date.now();
    store.set("marginDraft:me:a", JSON.stringify({ ...row("a"), at }));
    store.set("marginDraft:me:old", JSON.stringify({ ...row("old"), at: at - 31 * 86_400_000 }));
    store.set("marginDraft:you:b", JSON.stringify({ ...row("b"), at }));
    setDraftUser("me");
    openMarginDrafts();
    expect(marginDraft("a")?.text).toBe("Hello");
    expect(marginDraft("b")).toBeUndefined();
    expect([...store.keys()].sort()).toEqual(["marginDraft:me:a", "marginDraft:you:b"]);
    await vi.waitFor(() => expect(sent.map((s) => s.body?.id)).toEqual(["a"]));
  });

  it("sign-out clears them", () => {
    keepMarginDraft(row("a"));
    clearAllDrafts();
    expect(store.size).toBe(0);
  });

  it("show in their chapter: a new one added, an edit over the saved text", () => {
    const at = 1;
    const place = { translationId: "WEB", book: "JHN", chapter: 3 };
    const rows = [row("a"), row("c")];
    const shown = withMarginDrafts(rows, [{ ...row("a", "Edited"), at, known: true }, { ...row("b", "New"), at }, { ...row("x"), chapter: 4, at }], place);
    expect(shown.map((r) => [r.id, r.text])).toEqual([["a", "Edited"], ["c", "Hello"], ["b", "New"]]);
    expect(withMarginDrafts(rows, [], place)).toBe(rows);
    // In the list of all: from every chapter, with when it was written
    const all = withMarginDrafts(rows, [{ ...row("x"), chapter: 4, at }]);
    expect(all.map((r) => r.id)).toEqual(["a", "c", "x"]);
    expect(all[2].updatedAt).toBe(new Date(at).toISOString());
  });
});

it("newId is a uuid (v4), each its own", () => {
  const ids = Array.from({ length: 50 }, newId);
  for (const id of ids) expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  expect(new Set(ids).size).toBe(50);
});

describe("words being typed", () => {
  /** The page is loaded again: another user's visit between makes it read anew. */
  const reload = () => {
    const me = `u${user}`;
    setDraftUser("someone else");
    openMarginDrafts();
    setDraftUser(me);
    openMarginDrafts();
  };

  it("a new annotation's come back after a reload, and are sent", async () => {
    keepTyped(row("a", null), "Half a tho", true);
    expect(marginDraft("a")).toBeUndefined(); // still only in the field
    reload();
    expect(marginDraft("a")).toMatchObject({ text: "Half a tho", book: "JHN" });
    expect(sent).toMatchObject([{ method: "POST", body: { id: "a", text: "Half a tho" } }]);
    expect([...store.keys()]).toEqual([`marginDraft:u${user}:a`]);
  });

  it("in a saved one: the row is changed, not made again", async () => {
    keepTyped(row("a"), "Hello there", false);
    reload();
    expect(sent).toMatchObject([{ method: "PATCH", url: "/api/annotations/a", body: { text: "Hello there" } }]);
  });

  it("the saved words again, or none: nothing is kept", () => {
    keepTyped(row("a"), "Hello there", false);
    keepTyped(row("a"), "Hello ", false);
    expect(store.size).toBe(0);
    keepTyped(row("a"), " ", false);
    expect(store.size).toBe(0);
  });

  it("nobody else gets them, and signing out throws them away", () => {
    keepTyped(row("a", null), "Mine", true);
    setDraftUser("you");
    openMarginDrafts();
    expect(marginDraft("a")).toBeUndefined();
    clearAllDrafts();
    expect(store.size).toBe(0);
  });
});
