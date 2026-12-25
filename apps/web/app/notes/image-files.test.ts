import { describe, expect, it } from "vitest";
import { carriesFiles, isImage, pastedImages } from "./image-files";

const file = (name: string, type: string) => new File(["x"], name, { type });

describe("isImage", () => {
  it.each([
    ["page.jpg", "image/jpeg", true],
    ["IMG_1.HEIC", "", true],
    ["page.pdf", "application/pdf", false],
    ["unknown", "", false],
  ])("%s %s", (name, type, want) => expect(isImage(file(name, type))).toBe(want));
});

describe("carriesFiles", () => {
  it("files, not dragged words or a link", () => {
    expect(carriesFiles({ types: ["Files"] })).toBe(true);
    expect(carriesFiles({ types: ["text/uri-list", "text/plain"] })).toBe(false);
    expect(carriesFiles(null)).toBe(false);
  });
});

describe("pastedImages", () => {
  const photo = file("image.png", "image/png");
  it("a picture alone, also one copied from a web page", () => {
    expect(pastedImages({ types: ["Files"], files: [photo] })).toEqual([photo]);
    expect(pastedImages({ types: ["text/html", "Files"], files: [photo] })).toEqual([photo]);
  });
  it("never when there are words: those are what's pasted", () => {
    expect(pastedImages({ types: ["text/plain", "text/html", "Files"], files: [photo] })).toEqual([]);
  });
  it("nothing for other files, or an empty paste", () => {
    expect(pastedImages({ types: ["Files"], files: [file("a.pdf", "application/pdf")] })).toEqual([]);
    expect(pastedImages(null)).toEqual([]);
  });
});
