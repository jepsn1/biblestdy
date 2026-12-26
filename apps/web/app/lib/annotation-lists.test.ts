import type { Annotation } from "@biblestdy/shared";
import { beforeEach, expect, it } from "vitest";
import { changeAnnotation, dropAnnotation, putAnnotation } from "./annotation-lists";
import { queryClient } from "./query";

const row = (id: string, text = "Hello"): Annotation => ({
  id, text, translationId: "WEB", book: "JHN", chapter: 3, startVerse: 2, startWord: 0, endVerse: 3, endWord: 5, mark: null,
});
const own = ["annotations", "WEB", "JHN", 3];
const all = ["annotations", "all"];
/** Another translation's chapter that shows it too. */
const other = ["annotations", "NIV", "JHN", 3];
const listed = (key: unknown[]) => queryClient.getQueryData<Annotation[]>(key)?.map((a) => `${a.id}:${a.text}`);

beforeEach(() => {
  queryClient.clear();
  queryClient.setQueryData(own, [row("a"), row("b")]);
  queryClient.setQueryData(all, [row("a"), row("b")]);
  queryClient.setQueryData(other, [row("a")]);
});

it("a new row comes into its chapter and the list of all, and no other", () => {
  putAnnotation(row("c"));
  expect(listed(own)).toEqual(["a:Hello", "b:Hello", "c:Hello"]);
  expect(listed(all)).toEqual(["a:Hello", "b:Hello", "c:Hello"]);
  expect(listed(other)).toEqual(["a:Hello"]);
});

it("a change shows wherever the row is, in its place", () => {
  putAnnotation(row("a", "Edited"));
  for (const key of [own, all]) expect(listed(key)).toEqual(["a:Edited", "b:Hello"]);
  expect(listed(other)).toEqual(["a:Edited"]);
  changeAnnotation("a", { text: "Again" });
  expect(listed(other)).toEqual(["a:Again"]);
});

it("removed everywhere; Undo puts it back where it was removed too", () => {
  dropAnnotation("a");
  for (const key of [own, all]) expect(listed(key)).toEqual(["b:Hello"]);
  expect(listed(other)).toEqual([]);
  putAnnotation(row("a"), other);
  expect(listed(own)).toEqual(["b:Hello", "a:Hello"]);
  expect(listed(other)).toEqual(["a:Hello"]);
});

it("a list that isn't loaded isn't made up of one row", () => {
  queryClient.removeQueries({ queryKey: all });
  putAnnotation(row("c"));
  expect(listed(all)).toBeUndefined();
});
