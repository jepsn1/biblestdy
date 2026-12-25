import type { NativeAuth } from "./native-auth";

/**
 * The shell's plugins behind `NativeAuth`. None yet: every method is missing,
 * so the app shows only what works without them. The app's own branch fills
 * this in; leave out what the running app version has no plugin for
 * (`Capacitor.isPluginAvailable`), because new web code also reaches older
 * apps over the air.
 */
export function createNativeAuth(): Promise<NativeAuth> {
  return Promise.resolve({});
}
