import { beforeEach, describe, expect, it, vi } from "vitest";

const shell = vi.hoisted(() => ({
  platform: "ios",
  installed: true,
  plugin: {
    availability: vi.fn(),
    google: vi.fn(),
    apple: vi.fn(),
    createPasskey: vi.fn(),
    getPasskey: vi.fn(),
  },
}));
vi.mock("@capacitor/core", () => ({
  registerPlugin: () => shell.plugin,
  Capacitor: { isPluginAvailable: () => shell.installed, getPlatform: () => shell.platform },
}));

import { NativeAuthCancelled } from "./native-auth";
import { createNativeAuth } from "./native-auth-impl";

const ids = { webClientId: "web", iosClientId: "ios", nonce: "n" };

beforeEach(() => {
  vi.resetAllMocks();
  shell.platform = "ios";
  shell.installed = true;
  shell.plugin.availability.mockResolvedValue({ apple: true, passkey: true });
});

describe("native sign-in", () => {
  it("offers nothing in an app built before the plugin", async () => {
    shell.installed = false;
    expect(await createNativeAuth()).toEqual({});
  });

  it("leaves out what the phone can't do", async () => {
    shell.plugin.availability.mockResolvedValue({ apple: false, passkey: false });
    expect(Object.keys(await createNativeAuth())).toEqual(["google"]);
  });

  it("asks Google with the platform's client id and the nonce", async () => {
    shell.plugin.google.mockResolvedValue({ idToken: "t" });
    const auth = await createNativeAuth();
    expect(await auth.google!(ids)).toEqual({ idToken: "t", nonceUsed: true });
    expect(shell.plugin.google).toHaveBeenLastCalledWith({ clientId: "ios", nonce: "n" });

    shell.platform = "android";
    await (await createNativeAuth()).google!(ids);
    expect(shell.plugin.google).toHaveBeenLastCalledWith({ clientId: "web", nonce: "n" });
  });

  it("refuses Google without a client id, before any sheet", async () => {
    const auth = await createNativeAuth();
    await expect(auth.google!({ ...ids, iosClientId: null })).rejects.toThrow("client id");
    expect(shell.plugin.google).not.toHaveBeenCalled();
  });

  it("hands on what Apple gives, the code null when missing", async () => {
    shell.plugin.apple.mockResolvedValue({ idToken: "t", givenName: "Ada" });
    expect(await (await createNativeAuth()).apple!({ nonce: "n" })).toEqual({
      idToken: "t",
      authorizationCode: null,
      givenName: "Ada",
      familyName: undefined,
      nonceUsed: true,
    });
  });

  it("passes passkey JSON through untouched", async () => {
    shell.plugin.createPasskey.mockResolvedValue({ id: "a" });
    shell.plugin.getPasskey.mockResolvedValue({ id: "b" });
    const { passkey } = await createNativeAuth();
    expect(await passkey!.create({ challenge: "c" })).toEqual({ id: "a" });
    expect(await passkey!.get({ challenge: "d" })).toEqual({ id: "b" });
    expect(shell.plugin.createPasskey).toHaveBeenCalledWith({ options: { challenge: "c" } });
  });

  it("tells a closed sheet from a failure", async () => {
    const auth = await createNativeAuth();
    shell.plugin.apple.mockRejectedValue(Object.assign(new Error("x"), { code: "CANCELED" }));
    await expect(auth.apple!({ nonce: "n" })).rejects.toBeInstanceOf(NativeAuthCancelled);
    shell.plugin.apple.mockRejectedValue(Object.assign(new Error("boom"), { code: "FAILED" }));
    await expect(auth.apple!({ nonce: "n" })).rejects.toThrow("boom");
  });
});
