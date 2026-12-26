import { beforeEach, expect, it, vi } from "vitest";
import { DRAFT_MAX_AGE_MS } from "./note-drafts";

const store = new Map<string, string>();
/** The app, opened again on the same device. */
async function open(user: string | null = "me") {
  vi.resetModules();
  const drafts = await import("./note-drafts");
  drafts.setDraftUser(user);
  return { ...(await import("./box-drafts")), ...drafts };
}
const page = "/notes?book=ROM&chapter=8&verse=28";
const box = (text: string) => ({ page, label: "Romans 8:28", text, margin: true });

beforeEach(() => {
  store.clear();
  vi.stubGlobal(
    "localStorage",
    new Proxy({} as Storage, {
      get: (_, k) =>
        ({ getItem: (i: string) => store.get(i) ?? null, setItem: (i: string, v: string) => void store.set(i, v), removeItem: (i: string) => void store.delete(i) })[k as string],
      ownKeys: () => [...store.keys()],
      getOwnPropertyDescriptor: (_, k) => ({ value: store.get(k as string), enumerable: true, configurable: true }),
    }),
  );
});

it("a page reloaded has its words again; another page has none", async () => {
  (await open()).keepBox(box("Half a thou"));
  const again = await open();
  expect(again.boxText(page)).toBe("Half a thou");
  expect(again.boxText("/notes?book=ROM&chapter=8")).toBe("");
  expect(again.boxDrafts()).toMatchObject([{ label: "Romans 8:28", text: "Half a thou" }]);
});

it("taken out again, nothing stays", async () => {
  const app = await open();
  app.keepBox(box("Half"));
  app.keepBox(box("  "));
  expect(app.boxDrafts()).toEqual([]);
  expect(store.size).toBe(0);
});

it("left: out of sight while it is sent, gone when saved, back when not", async () => {
  const app = await open();
  app.keepBox(box("Hello"));
  let done = (_: boolean) => {};
  const sent = app.leaveBox(page, "Hello", () => new Promise((r) => (done = r)));
  expect(app.boxText(page)).toBe("");
  expect(app.boxDrafts()).toEqual([]);
  app.keepBox(box("")); // come back to: an empty box
  expect(store.size).toBe(1); // still on the device, should the app close now
  done(false);
  expect(await sent).toBe(false);
  expect(app.boxText(page)).toBe("Hello");
  expect(await app.leaveBox(page, "Hello", async () => true)).toBe(true);
  expect(store.size).toBe(0);
});

it("what was written in it meanwhile isn't taken by the save before it", async () => {
  const app = await open();
  app.keepBox(box("First"));
  await app.leaveBox(page, "First", async () => (app.keepBox(box("Second")), true));
  expect(app.boxText(page)).toBe("Second");
});

it("somebody else doesn't see it; old ones and those of who signs out go", async () => {
  (await open()).keepBox(box("Mine"));
  expect((await open("you")).boxDrafts()).toEqual([]);
  store.set(`boxDraft:me:/notes?book=GEN&chapter=1`, JSON.stringify({ ...box("Old"), page: "/notes?book=GEN&chapter=1", at: Date.now() - DRAFT_MAX_AGE_MS - 1 }));
  const app = await open();
  expect(app.boxDrafts().map((d) => d.text)).toEqual(["Mine"]);
  app.clearAllDrafts();
  expect(app.boxDrafts()).toEqual([]);
  expect(store.size).toBe(0);
});
