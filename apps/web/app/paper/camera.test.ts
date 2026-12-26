import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { updatesHeld } from "~/lib/ota-hold";
import { choosePhotos, imageFiles, stopChoosing } from "./camera";

/** A browser that opens the camera and says nothing until told. */
class Input extends EventTarget {
  files: File[] = [];
  remove() {}
  attrs: Record<string, string> = {};
  setAttribute(name: string, value: string) {
    this.attrs[name] = value;
  }
  click() {}
}

describe("choosePhotos", () => {
  let inputs: Input[];
  beforeEach(() => {
    inputs = [];
    const body = { append: () => {}, appendChild: () => {} };
    vi.stubGlobal("window", { matchMedia: () => ({ matches: true }) });
    vi.stubGlobal("document", { body, createElement: () => (inputs.push(new Input()), inputs.at(-1)) });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("holds app updates until there is an answer", async () => {
    const photos = choosePhotos();
    expect(updatesHeld()).toBe(true);
    const file = new File(["x"], "a.jpg", { type: "image/jpeg" });
    inputs[0]!.files = [file];
    inputs[0]!.dispatchEvent(new Event("change"));
    expect(await photos).toEqual([file]);
    expect(updatesHeld()).toBe(false);
  });

  it("a phone gets its camera, a computer its files", () => {
    void choosePhotos();
    expect(inputs[0]!.attrs.capture).toBe("environment");
    vi.stubGlobal("window", { matchMedia: () => ({ matches: false }) });
    void choosePhotos();
    expect(inputs[1]!.attrs.capture).toBeUndefined();
    stopChoosing();
  });

  it("a camera that never said it was closed ends with the next one, or with the sheet", async () => {
    const first = choosePhotos();
    const second = choosePhotos();
    expect(await first).toEqual([]);
    expect(updatesHeld()).toBe(true);
    stopChoosing();
    expect(await second).toEqual([]);
    expect(updatesHeld()).toBe(false);
  });
});

describe("imageFiles", () => {
  it("knows a photo by its name when the system gives no type", () => {
    const files = [new File(["x"], "IMG_1.HEIC"), new File(["x"], "notes.pdf", { type: "application/pdf" })];
    expect(imageFiles({ files } as unknown as DataTransfer).map((f) => f.name)).toEqual(["IMG_1.HEIC"]);
  });
});
