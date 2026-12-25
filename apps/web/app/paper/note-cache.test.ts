import type { Note, PaperDetails } from "@biblestdy/shared";
import { QueryClient } from "@tanstack/react-query";
import { expect, it } from "vitest";
import { checkDone, detailsKey, photoRemoved } from "./note-cache";

const photo = (id: string) => ({ id, width: 3, height: 4 });
const check = (id: string) => ({ id, kind: "word" as const, pageId: "p1", quote: "x", before: "", after: "", alternatives: [], done: false });

function cached() {
  const qc = new QueryClient();
  const note = { id: "n", paper: { photos: [photo("p1"), photo("p2")], openChecks: 2 } } as Note;
  const other = { id: "m" } as Note;
  qc.setQueryData(["notes", "all"], [note, other]);
  qc.setQueryData(["notes", "WEB", "LEV", 14], [note]);
  const details: PaperDetails = { photos: [photo("p1"), photo("p2")], checks: [check("a"), check("b")], leftOut: [], linked: 0, renumbered: false };
  qc.setQueryData(detailsKey("n"), details);
  const papers = () => [["notes", "all"], ["notes", "WEB", "LEV", 14]].map((k) => qc.getQueryData<Note[]>(k)![0]!.paper!);
  return { qc, papers };
}

it("counts an answered check once, in every list", () => {
  const { qc, papers } = cached();
  checkDone(qc, "n", "a");
  checkDone(qc, "n", "a");
  expect(papers().map((p) => p.openChecks)).toEqual([1, 1]);
  expect(qc.getQueryData<PaperDetails>(detailsKey("n"))!.checks.map((c) => c.done)).toEqual([true, false]);
  expect(qc.getQueryData<Note[]>(["notes", "all"])![1]).toEqual({ id: "m" });
});

it("takes a removed photo away everywhere", () => {
  const { qc, papers } = cached();
  photoRemoved(qc, "n", "p1");
  expect(papers().map((p) => p.photos.map((x) => x.id))).toEqual([["p2"], ["p2"]]);
  expect(qc.getQueryData<PaperDetails>(detailsKey("n"))!.photos).toHaveLength(1);
});
