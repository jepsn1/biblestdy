import { startAuthentication, startRegistration, WebAuthnError } from "@simplewebauthn/browser";
import { isNativeShell } from "./api-base";
import { authClient } from "./auth-client";
import { nativeAuth, NativeAuthCancelled, type PasskeyJSON } from "./native-auth";
import { apiFetch, saveSessionToken } from "./session-transport";
import { SignInError } from "./sign-in";

/**
 * Passkeys (Better Auth's passkey plugin), spoken to directly: its own client
 * would load with the reader, and it can't carry the app's challenge header
 * (docs/login.md, "The challenge without cookies").
 */
export interface Passkey {
  id: string;
  name: string | null;
  createdAt: string | null;
}

async function call<T>(path: string, init?: { body: unknown; challenge?: string | null }): Promise<{ data: T; res: Response }> {
  const res = await apiFetch(`/api/auth/passkey/${path}`, init && {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(init.challenge && { "x-auth-challenge": init.challenge }),
    },
    body: JSON.stringify(init.body),
  });
  const data = (await res.json().catch(() => null)) as T & { code?: string };
  if (!res.ok) throw new SignInError(res.status, data?.code ?? "");
  return { data, res };
}

/** The browser's or the system's sheet; closing it is not an error. */
async function ask(kind: "create" | "get", options: PasskeyJSON): Promise<PasskeyJSON> {
  if (isNativeShell()) return (await nativeAuth()).passkey![kind](options);
  try {
    const run = (kind === "create" ? startRegistration : startAuthentication) as unknown as (o: {
      optionsJSON: PasskeyJSON;
    }) => Promise<PasskeyJSON>;
    return await run({ optionsJSON: options });
  } catch (e) {
    if (e instanceof WebAuthnError && e.code === "ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED")
      throw new SignInError(409, "PASSKEY_EXISTS");
    // NotAllowedError: closed, timed out, or nothing to choose: the browser
    // has said so itself and doesn't tell us which
    if (e instanceof Error && ["NotAllowedError", "AbortError"].includes(e.name)) throw new NativeAuthCancelled();
    throw e;
  }
}

export async function signInWithPasskey() {
  const { data: options, res } = await call<PasskeyJSON>("generate-authenticate-options");
  const response = await ask("get", options);
  const done = await call("verify-authentication", {
    body: { response },
    challenge: res.headers.get("set-auth-challenge"),
  });
  const token = done.res.headers.get("set-auth-token");
  if (token) await saveSessionToken(token);
  authClient.$store.notify("$sessionSignal");
}

export async function addPasskey(name: string) {
  const { data: options, res } = await call<PasskeyJSON>("generate-register-options");
  const response = await ask("create", options);
  await call("verify-registration", {
    body: { response, name },
    challenge: res.headers.get("set-auth-challenge"),
  });
}

export const listPasskeys = async () => (await call<Passkey[]>("list-user-passkeys")).data;
export const removePasskey = (id: string) => call("delete-passkey", { body: { id } });

/** What to call a new one: the device it was made on. */
export function deviceName(ua = navigator.userAgent): string {
  const known = [
    [/iPhone/, "iPhone"],
    [/iPad/, "iPad"],
    [/Android/, "Android"],
    [/Macintosh/, "Mac"],
    [/Windows/, "Windows"],
    [/CrOS/, "Chromebook"],
    [/Linux/, "Linux"],
  ] as const;
  return known.find(([re]) => re.test(ua))?.[1] ?? "";
}
