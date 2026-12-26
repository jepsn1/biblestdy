/**
 * Who is signed in here, as the server last said it: so a page can open when it
 * is too busy to be asked (lib/session). Not a key to anything: the session
 * itself stays in its cookie (in the app: the Keychain), and the API still
 * refuses one that has ended. Gone on sign-out and when the server says so.
 */
const KEY = "knownUser";

interface Known {
  user: { id: string; name: string; email: string; image?: string | null; defaultHighlightColor?: string | null };
  /** When the session ends. */
  until: number;
}

export function keepKnownUser({ user, session }: { user: Known["user"]; session: { expiresAt: Date | string } }) {
  const { id, name, email, image, defaultHighlightColor } = user;
  try {
    localStorage.setItem(KEY, JSON.stringify({ user: { id, name, email, image, defaultHighlightColor }, until: new Date(session.expiresAt).getTime() } satisfies Known));
  } catch {
    // storage blocked: a busy server is waited for instead
  }
}

export function knownUser(now = Date.now()): Known | null {
  try {
    const known = JSON.parse(localStorage.getItem(KEY) ?? "null") as Known | null;
    return known?.user?.id && known.until > now ? known : null;
  } catch {
    return null;
  }
}

export function forgetKnownUser() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // nothing was kept
  }
}
