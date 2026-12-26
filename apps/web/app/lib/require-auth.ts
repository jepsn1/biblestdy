import { redirect } from "react-router";
import { openMarginDrafts } from "./margin-drafts";
import { signinHref } from "./next-path";
import { pruneDrafts, setDraftUser } from "./note-drafts";
import { currentSession, sessionHeld, type SessionData } from "./session";
import { setSignedInUser } from "./signed-in";

/** A loader request's app path (path + query): where sign-in returns to. */
export function pathOf(url: string): string {
  const { pathname, search } = new URL(url);
  return pathname + search;
}

/** Call at the top of a protected route's clientLoader. Redirects to
 * /signin when unauthed — with `next` (the page being opened), so sign-in
 * comes back to it.
 * `cached`: a session the client already holds (lib/session; sign-out clears
 * it) skips the round trip, so a chapter
 * turn renders at once — an expired one still ends at /signin through the
 * API's 401 (scripture-fetch, api()), which other pages don't have. */
export async function requireAuth({
  cached = false,
  next,
}: { cached?: boolean; next?: string } = {}): Promise<SessionData> {
  const session = await sessionIfAny({ cached });
  if (!session) throw redirect(next ? signinHref(next) : "/signin");
  return session;
}

/** For a page that also works signed out (Settings): null = nobody. */
export async function sessionIfAny({ cached = false }: { cached?: boolean } = {}): Promise<SessionData | null> {
  // No answer (too busy, the server down, no network) isn't "signed out": it
  // throws, for the error page and its retry, not sign-in
  const session = (cached && sessionHeld()) || (await currentSession());
  if (session) return signedIn(session);
  setSignedInUser(null);
  return null;
}

/** Unsaved note drafts (lib/note-drafts) are this user's; old ones go. */
function signedIn(data: SessionData): SessionData {
  setDraftUser(data.user.id);
  setSignedInUser(data.user.id);
  pruneDrafts();
  openMarginDrafts();
  return data;
}

/** For /signin: bounce already-authed users on — to `next` (sanitised by
 * the caller) or the reader. */
export async function redirectIfAuthed(next = "/") {
  const session = await sessionIfAny().catch(() => null);
  if (session) throw redirect(next);
  setSignedInUser(null); // signed out: sign-out lands here
}
