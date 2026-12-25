import { describe, expect, it } from "vitest";
import { chosenIn } from "./about-chosen";

const about = (book: string, chapter: number, scheme: "eng" | "org") => ({ book, chapter, scheme });

describe("chosenIn", () => {
  it("marks the saved chapter when read in a translation with other numbering", () => {
    expect(chosenIn(about("LEV", 14, "eng"), "LEV", "BPH")).toBe(14);
    expect(chosenIn(about("LEV", 14, "org"), "LEV", "NIV")).toBe(14);
  });
  it("where the chapter has another number there, marks that one", () => {
    expect(chosenIn(about("JOL", 3, "eng"), "JOL", "BPH")).toBe(4);
    expect(chosenIn(about("MAL", 4, "eng"), "MAL", "BPH")).toBe(3);
    expect(chosenIn(about("JOL", 4, "org"), "JOL", "WEB")).toBe(3);
  });
  it("the whole book, and nothing in another book", () => {
    expect(chosenIn({ book: "LEV" }, "LEV", "BPH")).toBe("whole");
    expect(chosenIn(about("LEV", 14, "eng"), "NUM", "BPH")).toBeNull();
    expect(chosenIn(null, "LEV", "BPH")).toBeNull();
  });
});
