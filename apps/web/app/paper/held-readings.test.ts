import type { NewPaperReading } from "@biblestdy/shared";
import { describe, expect, it, vi } from "vitest";
import { ApiError } from "~/lib/query";
import { heldPages, memoryStore } from "./held-pages";
import { continueHeld, heldReadings } from "./held-readings";
import type { PaperApi } from "./paper-api";

const insert: NewPaperReading = { id: "r1", target: "insert", noteId: "n1", translationId: "WEB", locale: "da" };
const page = (id: string, reading = insert) => ({ id, userId: "anna", reading, position: 0, width: 3, height: 4, jpeg: new ArrayBuffer(2) });

describe("heldReadings", () => {
  it("one row a reading, with the day the first photo goes", () => {
    const rows = heldReadings([
      { ...page("a"), at: 2000 },
      { ...page("b"), at: 1000 },
      { ...page("c", { ...insert, id: "r2" }), at: 3000 },
    ]);
    expect(rows.map((r) => [r.reading.id, r.pages, r.expiresAt])).toEqual([
      ["r1", 2, "1970-01-08T00:00:01.000Z"],
      ["r2", 1, "1970-01-08T00:00:03.000Z"],
    ]);
  });
});

it("pages for a computer that asked are no row", () => {
  expect(heldReadings([{ ...page("a", { ...insert, asked: true }), at: 1 }])).toEqual([]);
});

describe("continueHeld", () => {
  const make = async (api: Partial<PaperApi>) => {
    const held = heldPages(memoryStore());
    await held.hold(page("a"));
    const next = await continueHeld(api as PaperApi, held, insert, () => "new-id");
    return { next, kept: (await held.of("anna"))[0]!.reading };
  };
  const create = vi.fn(async () => {});
  const status = (s: string) => async () => ({ status: s }) as never;

  it("goes on with the same reading while it takes pages", async () => {
    const { next } = await make({ create, reading: status("collecting") });
    expect(next).toBe(insert);
  });
  it("a new note, when the note they were for is gone", async () => {
    const gone = async () => {
      throw new ApiError(404, null, "gone");
    };
    const { next, kept } = await make({ create: gone });
    expect(next).toEqual({ id: "new-id", target: "new", translationId: "WEB", locale: "da" });
    expect(kept).toEqual(next);
  });
  it("a new note, when the reading was finished without them", async () => {
    expect((await make({ create, reading: status("done") })).next.id).toBe("new-id");
  });
  it("the same one offline: the sheet says so", async () => {
    const down = async () => {
      throw new TypeError("fetch failed");
    };
    expect((await make({ create: down })).next).toBe(insert);
  });
});
