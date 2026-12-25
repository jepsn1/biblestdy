import { isNativeShell } from "./api-base";
import { authClient } from "./auth-client";
import i18n from "./i18n";
import { nativeAuth, type NativeAuth } from "./native-auth";
import { apiFetch } from "./session-transport";

/**
 * The ways in, for the sign-in page and Settings (docs/login.md). Imported by
 * those two only: the reader's first load doesn't carry it.
 */
export type Provider = "google" | "apple";

/** GET /api/sign-in-options */
export interface SignInOptions {
  google: { web: boolean; webClientId: string | null; iosClientId: string | null } | null;
  apple: { web: boolean } | null;
  passkey: { rpId: string } | null;
}

/** What to show here and now: the server has the keys, and this browser or
 * this version of the app can do it. */
export interface Ways {
  google: boolean;
  apple: boolean;
  passkey: boolean;
}

export const NO_WAYS: Ways = { google: false, apple: false, passkey: false };

/** Pure: which ways work here. */
export function waysHere(
  options: SignInOptions,
  here: {
    /** The app's bridge and system; null on the web. */
    native: { auth: NativeAuth; platform: string } | null;
    hostname: string;
    webauthn: boolean;
  },
): Ways {
  const { google, apple, passkey } = options;
  if (here.native) {
    const { auth, platform } = here.native;
    // Each system asks with its own id (docs/login.md): without it the sheet fails
    const googleId = platform === "ios" ? google?.iosClientId : google?.webClientId;
    return {
      google: !!googleId && !!auth.google,
      apple: !!apple && !!auth.apple,
      passkey: !!passkey && !!auth.passkey,
    };
  }
  const { hostname } = here;
  return {
    google: !!google?.web,
    apple: !!apple?.web,
    // A passkey belongs to one domain: elsewhere the browser refuses it
    passkey: !!passkey && here.webauthn && (hostname === passkey.rpId || hostname.endsWith(`.${passkey.rpId}`)),
  };
}

/** "ios" or "android", from the shell itself. */
const shellPlatform = () =>
  (window as { Capacitor?: { getPlatform?: () => string } }).Capacitor?.getPlatform?.() ?? "";

let options: SignInOptions | null = null;

async function loadOptions(): Promise<SignInOptions> {
  if (options) return options;
  const res = await apiFetch("/api/sign-in-options");
  if (!res.ok) throw new Error(`sign-in options -> ${res.status}`);
  return (options = (await res.json()) as SignInOptions);
}

/** Never fails and never keeps the page waiting for long: e-mail always works. */
export async function loadWays(): Promise<Ways> {
  const late = new Promise<Ways>((done) => setTimeout(() => done(NO_WAYS), 2500));
  const load = async () => {
    const [o, native] = await Promise.all([loadOptions(), isNativeShell() ? nativeAuth() : null]);
    return waysHere(o, {
      native: native && { auth: native, platform: shellPlatform() },
      hostname: window.location.hostname,
      webauthn: typeof window.PublicKeyCredential === "function",
    });
  };
  return Promise.race([load().catch(() => NO_WAYS), late]);
}

/** Which way this device signed in last: it comes first next time. */
export type Way = "code" | "password" | "passkey" | Provider;
const LAST_KEY = "signInWay";
export function lastWay(): Way | null {
  try {
    return localStorage.getItem(LAST_KEY) as Way | null;
  } catch {
    return null;
  }
}
export function rememberWay(way: Way) {
  try {
    localStorage.setItem(LAST_KEY, way);
  } catch {
    // storage blocked: the usual order
  }
}

/** An answer that wasn't yes: Better Auth's code when it gave one. */
export class SignInError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(`${code} (${status})`);
    this.name = "SignInError";
  }
}

type Answer<T> = { data: T; error: null } | { data: null; error: { status: number; code?: string; message?: string } };
export function orThrow<T>({ data, error }: Answer<T>): T {
  if (error) throw new SignInError(error.status, error.code ?? error.message ?? "");
  return data as T;
}

/** The sentence for limits and no answer; else the caller's own. */
export function problem(e: unknown, otherwise: string): string {
  if (e instanceof SignInError) {
    if (e.status === 429) return i18n.t("signin.tooMany");
    if (e.status > 0) return otherwise;
  }
  return e instanceof TypeError || e instanceof SignInError ? i18n.t("signin.offline") : otherwise;
}

/** E-mails a code, in the UI's language. `link`: a link to click as well
 * (the web, when nothing else waits for the code). */
export async function sendCode(email: string, link?: { next: string }) {
  const fetchOptions = { headers: { "Accept-Language": i18n.language } };
  const [otp] = await Promise.all([
    authClient.emailOtp.sendVerificationOtp({ email, type: "sign-in", fetchOptions }),
    link && authClient.signIn.magicLink({ email, callbackURL: link.next, fetchOptions }),
  ]);
  orThrow(otp);
}

/** Signs in with the code; with `newPassword` also sets it (new account,
 * forgotten, or a first one: the server doesn't tell them apart). */
export async function signInWithCode(email: string, otp: string, newPassword?: string) {
  orThrow(await authClient.signIn.emailOtp({ email, otp: otp.replace(/\s/g, ""), ...(newPassword !== undefined && { newPassword }) }));
}

const PASSWORD_MIN = 8;
const PASSWORD_MAX = 256;
/** What's wrong with a new password, or null. Length is all we ask. */
export function passwordProblem(password: string): string | null {
  if (password.length < PASSWORD_MIN) return i18n.t("signin.tooShort");
  if (password.length > PASSWORD_MAX) return i18n.t("signin.tooLong");
  return null;
}

function nonce(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** What the app's own sheet answered, as the server wants it. */
async function nativeToken(provider: Provider) {
  const native = await nativeAuth();
  const raw = nonce();
  if (provider === "google") {
    const { google } = await loadOptions();
    const r = await native.google!({
      webClientId: google?.webClientId ?? null,
      iosClientId: google?.iosClientId ?? null,
      nonce: raw,
    });
    return { idToken: { token: r.idToken, ...(r.nonceUsed && { nonce: raw }) } };
  }
  const r = await native.apple!({ nonce: raw });
  return {
    idToken: {
      token: r.idToken,
      ...(r.nonceUsed && { nonce: raw }),
      // The name comes the first time only
      ...((r.givenName || r.familyName) && {
        user: { name: { firstName: r.givenName ?? "", lastName: r.familyName ?? "" } },
      }),
    },
    ...(r.authorizationCode && { additionalData: { authorizationCode: r.authorizationCode } }),
  };
}

/** Google or Apple. In the app: done when it resolves true. On the web the
 * browser leaves for their page and comes back to `returnTo` (false: this
 * page is going away). `link`: connect it to the signed-in account. */
export async function withProvider(
  provider: Provider,
  { returnTo, link = false }: { returnTo: string; link?: boolean },
): Promise<boolean> {
  const native = isNativeShell();
  const body = native ? await nativeToken(provider) : { callbackURL: returnTo, errorCallbackURL: returnTo };
  if (link) orThrow(await authClient.linkSocial({ provider, ...body }));
  else orThrow(await authClient.signIn.social({ provider, ...body }));
  return native;
}
