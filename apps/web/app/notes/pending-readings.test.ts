import type { PaperReading } from "@biblestdy/shared";
import { describe, expect, it } from "vitest";
import { daysUntil, leftList, pendingState } from "./pending-readings";

const page = { id: "p", position: 0, state: "uploaded", width: 1, height: 1, errorCode: null } as const;
const reading = (over: Partial<PaperReading>): PaperReading => ({
  id: "r1",
  target: "new",
  noteId: null,
  noteDeleted: false,
  status: "reading",
  sample: true,
  place: null,
  pages: [page],
  result: null,
  createdAt: "2026-12-25T10:00:00Z",
  updatedAt: "2026-12-25T10:00:00Z",
  expiresAt: "2027-01-01T10:00:00Z",
  ...over,
});

describe("pendingState", () => {
  it.each([
    [{ status: "collecting" }, "waiting"],
    [{ status: "collecting", pages: [] }, null],
    [{ status: "reading" }, "reading"],
    [{ status: "attention" }, "attention"],
    [{ status: "ready", target: "insert" }, "ready"],
    [{ status: "ready", target: "insert", noteDeleted: true }, "deleted"],
    [{ status: "done" }, null],
  ] as [Partial<PaperReading>, string | null][])("%o → %s", (over, want) => {
    expect(pendingState(reading(over))).toBe(want);
  });
});

describe("daysUntil", () => {
  it("rounds up, never 0", () => {
    const now = Date.parse("2026-12-25T10:00:00Z");
    expect(daysUntil("2027-01-01T10:00:00Z", now)).toBe(7);
    expect(daysUntil("2026-12-26T09:00:00Z", now)).toBe(1);
    expect(daysUntil("2026-12-25T09:00:00Z", now)).toBe(1);
  });
});

describe("leftList", () => {
  it("a new note's reading that is gone; not an insertion, nor photos thrown away before reading", () => {
    const before = [reading({}), reading({ id: "r2", target: "insert" }), reading({ id: "r3", status: "collecting" }), reading({ id: "r4" })];
    expect(leftList(before, [reading({ id: "r4" })])).toEqual(["r1"]);
  });
});
