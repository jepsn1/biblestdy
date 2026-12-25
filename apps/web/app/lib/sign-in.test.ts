import { describe, expect, it } from "vitest";
import type { NativeAuth } from "./native-auth";
import { passwordProblem, waysHere, type SignInOptions } from "./sign-in";

const ALL: SignInOptions = {
  google: { web: true, webClientId: "web", iosClientId: "ios" },
  apple: { web: true },
  passkey: { rpId: "wellwornbible.com" },
};
const plugins = { google: () => {}, apple: () => {}, passkey: {} } as unknown as NativeAuth;
const web = (hostname: string, webauthn = true) => ({ native: null, hostname, webauthn });
const app = (platform: string, auth: NativeAuth = plugins) => ({ native: { auth, platform }, hostname: "localhost", webauthn: true });

describe("which ways in are shown", () => {
  it("nothing extra without keys", () => {
    expect(waysHere({ google: null, apple: null, passkey: null }, web("wellwornbible.com"))).toEqual({
      google: false,
      apple: false,
      passkey: false,
    });
  });

  it("web: passkeys only on the domain they belong to", () => {
    expect(waysHere(ALL, web("wellwornbible.com")).passkey).toBe(true);
    expect(waysHere(ALL, web("www.wellwornbible.com")).passkey).toBe(true);
    expect(waysHere(ALL, web("biblestdy.com"))).toEqual({ google: true, apple: true, passkey: false });
    expect(waysHere(ALL, web("notwellwornbible.com")).passkey).toBe(false);
    expect(waysHere(ALL, web("wellwornbible.com", false)).passkey).toBe(false);
  });

  it("web: not with the app's keys alone", () => {
    const o = { ...ALL, google: { web: false, webClientId: null, iosClientId: "ios" }, apple: { web: false } };
    expect(waysHere(o, web("wellwornbible.com"))).toMatchObject({ google: false, apple: false });
    expect(waysHere(o, app("ios"))).toMatchObject({ google: true, apple: true });
  });

  it("app: Google needs the running system's own id", () => {
    const only = (ids: { webClientId: string | null; iosClientId: string | null }) => ({ ...ALL, google: { web: false, ...ids } });
    const ios = only({ webClientId: null, iosClientId: "ios" });
    const android = only({ webClientId: "web", iosClientId: null });
    expect(waysHere(ios, app("ios")).google).toBe(true);
    expect(waysHere(ios, app("android")).google).toBe(false);
    expect(waysHere(android, app("android")).google).toBe(true);
    expect(waysHere(android, app("ios")).google).toBe(false);
  });

  it("app: only what this version has a plugin for", () => {
    expect(waysHere(ALL, app("ios", {}))).toEqual({ google: false, apple: false, passkey: false });
  });
});

it("a new password: length is all we ask", () => {
  expect(passwordProblem("1234567")).toBeTruthy();
  expect(passwordProblem("        ")).toBeNull();
  expect(passwordProblem("en lang sætning med mellemrum og æøå 🙂")).toBeNull();
  expect(passwordProblem("x".repeat(257))).toBeTruthy();
});
