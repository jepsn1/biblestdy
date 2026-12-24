import { useSyncExternalStore } from "react";

/**
 * The signed-in user's id, as require-auth last saw it; null = nobody, or not
 * known yet. For what sits at the app root and must not ask the API before a
 * protected page has: a 401 would send visitors on the public pages to
 * sign-in. Its own module, so root doesn't carry the auth client.
 */
let userId: string | null = null;
const listeners = new Set<() => void>();

export function setSignedInUser(id: string | null) {
  if (id === userId) return;
  userId = id;
  listeners.forEach((l) => l());
}

export function signedInUser(): string | null {
  return userId;
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useSignedInUser(): string | null {
  return useSyncExternalStore(subscribe, signedInUser, () => null);
}
