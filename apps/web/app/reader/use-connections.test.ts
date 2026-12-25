import type { ChapterConnections } from "@biblestdy/shared";
import { describe, expect, it } from "vitest";
import { chapterTopics } from "./use-connections";

const tag = (name: string) => ({ id: `t-${name}`, name });
const graph = (...topics: ChapterConnections["topics"]): ChapterConnections => ({ notesHere: [], topics });

describe("chapterTopics", () => {
  it("joins the listed notes' topics with the chapter's own, by name, each once", () => {
    const notes = [{ tags: [tag("pagt"), tag("bøn")] }, { tags: [tag("bøn")] }, {}];
    const own = graph({ ...tag("nåde"), onPassage: true }, { ...tag("pagt"), onPassage: true });
    expect(chapterTopics(notes, own)).toEqual([tag("bøn"), tag("nåde"), tag("pagt")]);
  });

  it("leaves out a topic only the graph's notes carry: the list decides which notes are here", () => {
    expect(chapterTopics([], graph({ ...tag("gammel"), onPassage: false }))).toEqual([]);
  });

  it("shows the notes' topics before the graph is in", () => {
    expect(chapterTopics([{ tags: [tag("bøn")] }], null)).toEqual([tag("bøn")]);
  });
});
