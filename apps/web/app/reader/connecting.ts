/**
 * Connecting Google or Apple from Settings on the web leaves the page and
 * comes back to it; the settings then open again where they were, with the
 * answer. Tiny and on its own: the reader's header asks it on every load.
 */
const KEY = "connecting";

/** Leaving: remember what for. Returns the address to come back to. */
export function connecting(provider: "google" | "apple"): string {
  try {
    sessionStorage.setItem(KEY, provider);
  } catch {
    // storage blocked: the settings stay closed afterwards
  }
  return window.location.pathname;
}

/** Just back? Doesn't forget it: the settings, once open, do. */
export function backFromConnecting(): boolean {
  try {
    return sessionStorage.getItem(KEY) !== null;
  } catch {
    return false;
  }
}

/** The answer, once: `error` is Better Auth's word for it, null when it went well. */
export function returnedFromConnecting(): { provider: "google" | "apple"; error: string | null } | null {
  try {
    const provider = sessionStorage.getItem(KEY) as "google" | "apple" | null;
    if (!provider) return null;
    sessionStorage.removeItem(KEY);
    const error = new URLSearchParams(window.location.search).get("error");
    // Said once: a reload or a shared link shouldn't carry it
    if (error) window.history.replaceState(window.history.state, "", window.location.pathname);
    return { provider, error: error && /denied|cancel/.test(error) ? null : error };
  } catch {
    return null;
  }
}
