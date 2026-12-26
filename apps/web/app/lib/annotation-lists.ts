import type { Annotation } from "@biblestdy/shared";
import type { QueryKey } from "@tanstack/react-query";
import { queryClient, updateList } from "./query";

/** The lists an annotation is in: its own chapter's, all of the user's
 * (Notes, search), and the chapters of other translations it shows in. */
const ALL = ["annotations", "all"];
const chapterOf = (a: Annotation) => ["annotations", a.translationId, a.book, a.chapter];

const inEach = (update: (list: Annotation[]) => Annotation[]) =>
  queryClient.setQueriesData<Annotation[]>({ queryKey: ["annotations"] }, (list) => list && update(list));

/** A new or changed row, wherever it is shown; `also`: a list it goes back
 * into (Undo in another translation's chapter). */
export function putAnnotation(a: Annotation, also?: QueryKey) {
  inEach((list) => (list.some((x) => x.id === a.id) ? list.map((x) => (x.id === a.id ? a : x)) : list));
  for (const key of [chapterOf(a), ALL, ...(also ? [also] : [])])
    updateList<Annotation>(queryClient, key, (list) => (list.some((x) => x.id === a.id) ? list : [...list, a]));
}

export function changeAnnotation(id: string, patch: Partial<Annotation>) {
  inEach((list) => list.map((x) => (x.id === id ? { ...x, ...patch } : x)));
}

export function dropAnnotation(id: string) {
  inEach((list) => list.filter((x) => x.id !== id));
}

/** The lists it stands in now: for Undo, to put it back in each. */
export const listsWith = (id: string): QueryKey[] =>
  queryClient.getQueriesData<Annotation[]>({ queryKey: ["annotations"] }).flatMap(([key, list]) => (list?.some((x) => x.id === id) ? [key] : []));
