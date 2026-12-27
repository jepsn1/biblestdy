import { beforeEach, describe, expect, it, vi } from "vitest";

const shell = vi.hoisted(() => ({
  installed: true,
  platform: "ios",
  heard: {} as Record<string, (told: { request?: unknown }) => void>,
  plugin: { checkPermissions: vi.fn(), requestPermissions: vi.fn(), register: vi.fn(), addListener: vi.fn() },
  api: vi.fn(),
}));
vi.mock("@capacitor/core", () => ({
  registerPlugin: () => shell.plugin,
  Capacitor: { isPluginAvailable: () => shell.installed, getPlatform: () => shell.platform },
}));
vi.mock("./query", () => ({ api: shell.api }));

import { askOnce, listenToPush, pushState, registerPhone, turnOnPush } from "./phone-push";

const ID = "0b7c1d2e-3f40-4a5b-8c6d-7e8f9a0b1c2d";
const allow = (receive: string) => shell.plugin.checkPermissions.mockResolvedValue({ receive });

beforeEach(() => {
  vi.resetAllMocks();
  shell.installed = true;
  shell.heard = {};
  shell.plugin.register.mockResolvedValue({ token: "a1b2" });
  shell.plugin.addListener.mockImplementation((event: string, l: (typeof shell.heard)[string]) => {
    shell.heard[event] = l;
    return Promise.resolve({ remove: () => Promise.resolve(void delete shell.heard[event]) });
  });
});

describe("notifications in the phone app", () => {
  it("never touches the plugin in an app built without it", async () => {
    shell.installed = false;
    listenToPush({ tap: vi.fn(), arrived: vi.fn() })();
    expect(await registerPhone("da")).toBe(false);
    expect(await askOnce("da")).toBe(false);
    await turnOnPush("da");
    for (const f of [...Object.values(shell.plugin), shell.api]) expect(f).not.toHaveBeenCalled();
  });

  it("says how it stands, also in an app built without it", async () => {
    allow("denied");
    expect(await pushState()).toBe("denied");
    shell.installed = false;
    expect(await pushState()).toBe("old");
    shell.platform = "android";
    expect(await pushState()).toBeNull();
    shell.platform = "ios";
  });

  it("gives the server this phone's number only when allowed", async () => {
    for (const no of ["prompt", "denied"]) {
      allow(no);
      expect(await registerPhone("da")).toBe(false);
    }
    expect(shell.plugin.register).not.toHaveBeenCalled();
    allow("granted");
    expect(await registerPhone("da")).toBe(true);
    expect(shell.api).toHaveBeenCalledWith("/api/push/device", { method: "PUT", body: '{"token":"a1b2","locale":"da"}' });
  });

  it("asks by itself once: while iOS hasn't, never after an answer", async () => {
    shell.plugin.checkPermissions.mockResolvedValueOnce({ receive: "prompt" }).mockResolvedValue({ receive: "granted" });
    expect(await askOnce("da")).toBe(true);
    expect(await askOnce("da")).toBe(true);
    allow("denied");
    expect(await askOnce("da")).toBe(false);
    expect(shell.plugin.requestPermissions).toHaveBeenCalledOnce();
    expect(shell.api).toHaveBeenCalledTimes(2);
  });

  it("turning on registers after a yes to Apple, and not after a no", async () => {
    shell.plugin.requestPermissions.mockResolvedValue({ receive: "denied" });
    await turnOnPush("en");
    expect(shell.api).not.toHaveBeenCalled();
    shell.plugin.requestPermissions.mockResolvedValue({ receive: "granted" });
    allow("granted");
    await turnOnPush("en");
    expect(shell.api).toHaveBeenCalledOnce();
  });

  it("opens only what looks like a request, and stops listening", async () => {
    const tap = vi.fn();
    const arrived = vi.fn();
    const stop = listenToPush({ tap, arrived });
    for (const request of [undefined, 5, "", "../notes", `${ID}x`]) shell.heard.tap({ request });
    expect(tap).not.toHaveBeenCalled();
    shell.heard.tap({ request: ID });
    shell.heard.arrived({});
    expect(tap).toHaveBeenCalledExactlyOnceWith(ID);
    expect(arrived).toHaveBeenCalledOnce();
    stop();
    await vi.waitFor(() => expect(shell.heard).toEqual({}));
  });
});
