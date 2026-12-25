import { Capacitor, registerPlugin } from "@capacitor/core";
import {
  NativeAuthCancelled,
  type AppleResult,
  type GoogleResult,
  type NativeAuth,
  type PasskeyJSON,
} from "./native-auth";

/**
 * `NativeAuth` on the app's own plugin (packages/native-sign-in, Swift and
 * Java). Loaded only in the shell and only by the pages that sign in.
 *
 * Its failures carry a code: CANCELED (the sheet was closed), EXISTS (this
 * phone already has a passkey for the account), NONE (no Google account or
 * passkey on the phone), UNAVAILABLE, FAILED.
 */
interface NativeSignInPlugin {
  availability(): Promise<{ apple: boolean; passkey: boolean }>;
  google(options: { clientId: string; nonce: string }): Promise<{ idToken: string }>;
  apple(options: { nonce: string }): Promise<{
    idToken: string;
    authorizationCode?: string;
    givenName?: string;
    familyName?: string;
  }>;
  createPasskey(options: { options: PasskeyJSON }): Promise<PasskeyJSON>;
  getPasskey(options: { options: PasskeyJSON }): Promise<PasskeyJSON>;
}

const NAME = "NativeSignIn";
const plugin = registerPlugin<NativeSignInPlugin>(NAME);

async function run<T>(call: Promise<T>): Promise<T> {
  try {
    return await call;
  } catch (e) {
    if ((e as { code?: string }).code === "CANCELED") throw new NativeAuthCancelled();
    throw e;
  }
}

export async function createNativeAuth(): Promise<NativeAuth> {
  // Web code also reaches apps built before the plugin
  if (!Capacitor.isPluginAvailable(NAME)) return {};
  const can = await plugin.availability();
  const ios = Capacitor.getPlatform() === "ios";

  const auth: NativeAuth = {
    async google({ webClientId, iosClientId, nonce }): Promise<GoogleResult> {
      const clientId = ios ? iosClientId : webClientId;
      if (!clientId) throw new Error("no Google client id for this platform");
      const { idToken } = await run(plugin.google({ clientId, nonce }));
      return { idToken, nonceUsed: true };
    },
  };
  if (can.apple) {
    auth.apple = async ({ nonce }): Promise<AppleResult> => {
      const { idToken, authorizationCode, givenName, familyName } = await run(plugin.apple({ nonce }));
      return { idToken, authorizationCode: authorizationCode ?? null, givenName, familyName, nonceUsed: true };
    };
  }
  if (can.passkey) {
    auth.passkey = {
      create: (options) => run(plugin.createPasskey({ options })),
      get: (options) => run(plugin.getPasskey({ options })),
    };
  }
  return auth;
}
