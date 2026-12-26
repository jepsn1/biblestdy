import "../locales/busy";
import { knownUser } from "./known-user";
import { currentSession, holdSession, type SessionData } from "./session";
import { busyFor, SessionBusy } from "./session-busy";

/** The server is too busy to say who this is (its own file: rarely needed).
 * Someone who was signed in here still is, and is asked about again later;
 * nobody known waits (SessionBusy). */
export function stillSignedIn(): SessionData {
  const known = knownUser();
  if (!known) throw new SessionBusy(busyFor(10_000));
  const { user, until } = known;
  const session = { user, session: { userId: user.id, expiresAt: new Date(until) } } as SessionData;
  holdSession(session);
  // They are reading meanwhile: no hurry. A session that has ended is found
  // out by the next call to the API, as ever
  clearTimeout(later);
  later = setTimeout(() => void currentSession().catch(() => {}), busyFor(30_000));
  return session;
}
let later: ReturnType<typeof setTimeout> | undefined;
