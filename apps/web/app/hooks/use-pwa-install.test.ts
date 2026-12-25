import { afterEach, describe, expect, it, vi } from "vitest";

/** A browser the module wakes up in; `fire` = an event on its window. */
async function wake({ ua = "Android Chrome", standalone = false, native = false } = {}) {
  vi.resetModules();
  const win = Object.assign(new EventTarget(), { matchMedia: () => ({ matches: standalone }) });
  vi.stubGlobal("window", win);
  vi.stubGlobal("document", {});
  vi.stubGlobal("navigator", { userAgent: ua });
  vi.doMock("~/lib/api-base", () => ({ isNativeShell: () => native }));
  // The hook is its store's snapshot
  vi.doMock("react", () => ({ useSyncExternalStore: (_: unknown, read: () => unknown) => read() }));
  const { usePwaInstall } = await import("./use-pwa-install");
  const offer = (outcome: string) =>
    win.dispatchEvent(Object.assign(new Event("beforeinstallprompt"), { prompt: async () => {}, userChoice: Promise.resolve({ outcome }) }));
  return { now: usePwaInstall, offer };
}

afterEach(() => vi.unstubAllGlobals());

describe("installing the app", () => {
  it("keeps an offer made before any page asked, and gives it once", async () => {
    const { now, offer } = await wake();
    expect(now().kind).toBe("unavailable");
    offer("dismissed");
    const pwa = now();
    if (pwa.kind !== "prompt") throw new Error(pwa.kind);
    expect(await pwa.install()).toBe(false);
    expect(now().kind).toBe("unavailable");
  });

  const iPhone = "iPhone Safari";
  it("Safari on an iPhone: how to do it by hand", async () => {
    expect((await wake({ ua: iPhone })).now().kind).toBe("ios-instructions");
  });

  it.each([{ standalone: true }, { native: true }])("installed already (%o): nothing", async (how) => {
    expect((await wake({ ua: iPhone, ...how })).now().kind).toBe("unavailable");
  });
});
