import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { updatesHeld } from "~/lib/ota-hold";
import { choosePhotos, imageFiles, stopChoosing, waysToMore } from "./camera";

/** A browser that opens the camera and says nothing until told. */
class Input extends EventTarget {
  files: File[] = [];
  remove() {}
  setAttribute() {}
  click() {}
}

describe("choosePhotos", () => {
  let inputs: Input[];
  beforeEach(() => {
    inputs = [];
    const body = { append: () => {}, appendChild: () => {} };
    vi.stubGlobal("window", {});
    vi.stubGlobal("document", { body, createElement: () => (inputs.push(new Input()), inputs.at(-1)) });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("holds app updates until there is an answer", async () => {
    const photos = choosePhotos("camera");
    expect(updatesHeld()).toBe(true);
    const file = new File(["x"], "a.jpg", { type: "image/jpeg" });
    inputs[0]!.files = [file];
    inputs[0]!.dispatchEvent(new Event("change"));
    expect(await photos).toEqual([file]);
    expect(updatesHeld()).toBe(false);
  });

  it("a camera that never said it was closed ends with the next one, or with the sheet", async () => {
    const first = choosePhotos("camera");
    const second = choosePhotos("camera");
    expect(await first).toEqual([]);
    expect(updatesHeld()).toBe(true);
    stopChoosing();
    expect(await second).toEqual([]);
    expect(updatesHeld()).toBe(false);
  });
});

it("the next photo comes as the last one did, and the other way is one tap away", () => {
  expect(waysToMore(null, true)).toEqual(["camera", "library"]);
  expect(waysToMore("camera", true)).toEqual(["camera", "library"]);
  expect(waysToMore("library", true)).toEqual(["library", "camera"]);
  expect(waysToMore("camera", false)).toEqual(["library"]);
});

describe("imageFiles", () => {
  it("knows a photo by its name when the system gives no type", () => {
    const files = [new File(["x"], "IMG_1.HEIC"), new File(["x"], "notes.pdf", { type: "application/pdf" })];
    expect(imageFiles({ files } as unknown as DataTransfer).map((f) => f.name)).toEqual(["IMG_1.HEIC"]);
  });
});
