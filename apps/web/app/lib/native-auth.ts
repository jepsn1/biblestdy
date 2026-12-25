/**
 * What the phone app's shell can do for signing in, and the web can't: ask
 * iOS or Android for a Google account, an Apple ID or a passkey. The whole
 * contract, with what each side sends, is in docs/login.md.
 *
 * The plugins live in `native-auth-impl.ts`, loaded only in the shell and
 * only by the pages that sign in: the web never carries them. A method that
 * is missing here means "this app can't": its button isn't shown.
 */
import { isNativeShell } from "./api-base";

/** The person closed the system's sheet. Not an error: say nothing. */
export class NativeAuthCancelled extends Error {
  constructor() {
    super("cancelled");
    this.name = "NativeAuthCancelled";
  }
}

export interface GoogleRequest {
  /** From the server (`GET /api/sign-in-options`); null = not set up there. */
  webClientId: string | null;
  iosClientId: string | null;
  /** Raw. Google puts it in the ID token as it is. */
  nonce: string;
}

export interface GoogleResult {
  idToken: string;
  /** False when the plugin couldn't pass the nonce on: the ID token has none. */
  nonceUsed: boolean;
}

export interface AppleRequest {
  /** Raw. Give Apple this or its SHA-256 in hex: the server takes both. */
  nonce: string;
}

export interface AppleResult {
  /** `identityToken`, the JWT as text. */
  idToken: string;
  /** Needed to cut the tie with Apple when the account is deleted. */
  authorizationCode: string | null;
  /** Apple gives the name the first time only. */
  givenName?: string | null;
  familyName?: string | null;
  nonceUsed: boolean;
}

/** WebAuthn's own JSON shapes, passed through untouched (base64url strings). */
export type PasskeyJSON = Record<string, unknown>;

export interface NativeAuth {
  google?(request: GoogleRequest): Promise<GoogleResult>;
  apple?(request: AppleRequest): Promise<AppleResult>;
  passkey?: {
    /** PublicKeyCredentialCreationOptionsJSON -> RegistrationResponseJSON */
    create(options: PasskeyJSON): Promise<PasskeyJSON>;
    /** PublicKeyCredentialRequestOptionsJSON -> AuthenticationResponseJSON */
    get(options: PasskeyJSON): Promise<PasskeyJSON>;
  };
}

/** What this app can do. `{}` on the web, in an older app without the
 * plugins, and when they fail to load. */
export async function nativeAuth(): Promise<NativeAuth> {
  if (!isNativeShell()) return {};
  try {
    return await (await import("./native-auth-impl")).createNativeAuth();
  } catch (e) {
    console.error("[native auth]", e);
    return {};
  }
}
