import { describe, expect, it } from "vitest";
import { HELD_DAYS, heldPages, memoryStore, type HeldPage } from "./held-pages";

const DAY = 24 * 60 * 60 * 1000;
const page = (id: string, over: Partial<HeldPage> = {}): Omit<HeldPage, "at"> => ({
  id,
  userId: "anna",
  reading: { id: "r1", target: "new", translationId: "WEB", locale: "da" },
  position: 0,
  width: 3,
  height: 4,
  jpeg: new ArrayBuffer(2),
  ...over,
});

describe("held pages", () => {
  it("gives a user their own, in page order", async () => {
    const held = heldPages(memoryStore());
    await held.hold(page("b", { position: 1 }));
    await held.hold(page("a"));
    await held.hold(page("c", { userId: "bo" }));
    expect((await held.of("anna")).map((p) => p.id)).toEqual(["a", "b"]);
    expect((await held.of("bo")).map((p) => p.id)).toEqual(["c"]);
  });
  it("lets go of a page, and of a whole reading", async () => {
    const held = heldPages(memoryStore());
    for (const id of ["a", "b", "c"]) await held.hold(page(id));
    await held.hold(page("d", { reading: { ...page("d").reading, id: "r2" } }));
    await held.release("a");
    expect((await held.of("anna")).map((p) => p.id)).toEqual(["b", "c", "d"]);
    await held.releaseReading("r1");
    expect((await held.of("anna")).map((p) => p.id)).toEqual(["d"]);
  });
  it("drops the old ones, another user's too", async () => {
    let now = 0;
    const store = memoryStore();
    const held = heldPages(store, () => now);
    await held.hold(page("a"));
    await held.hold(page("b", { userId: "bo" }));
    now = HELD_DAYS * DAY;
    expect(await held.of("anna")).toHaveLength(1);
    await held.hold(page("c"));
    now += 1;
    expect((await held.of("anna")).map((p) => p.id)).toEqual(["c"]);
    expect((await store.all()).map((p) => p.id)).toEqual(["c"]);
  });
});
