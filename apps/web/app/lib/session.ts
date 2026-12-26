import { authClient } from "./auth-client";
import { forgetKnownUser, keepKnownUser } from "./known-user";

export type SessionData = NonNullable<Awaited<ReturnType<typeof authClient.getSession>>["data"]>;

interface Answer {
  data: SessionData | null;
  error: { status?: number } | null;
  isPending: boolean;
  isRefetching: boolean;
  refetch: () => Promise<void>;
}
interface Store {
  get(): Answer;
  set(next: Answer): void;
  listen(l: (a: Answer) => void): () => void;
}
/** The auth client's own answer, which useSession reads too: asked through it,
 * a page load asks once, not once for the page and once for its parts. */
const store = () => authClient.$store.atoms.session as unknown as Store;

let held = false;
let asking: Promise<Answer> | null = null;

/** Asks the server who this is. */
function ask(): Promise<Answer> {
  return (asking ??= answer().finally(() => (asking = null)));
}
async function answer(): Promise<Answer> {
  const session = store();
  const first = !held;
  // Listened to from now on: the first listener makes it ask, and a second
  // "first" would make it ask again
  if (first) session.listen(() => {});
  held = true;
  const settled = () => !session.get().isPending && !session.get().isRefetching;
  if (!first || settled()) await session.get().refetch();
  if (!settled())
    await new Promise<void>((done) => {
      const stop = session.listen(() => {
        if (!settled()) return;
        stop();
        done();
      });
    });
  return session.get();
}

/** The session held here already, without asking. */
export function sessionHeld(): SessionData | null {
  if (!held) return null;
  const { data, isPending } = store().get();
  return !isPending && data?.session ? data : null;
}

/** null: nobody is signed in. Throws when that can't be known (SessionBusy; the
 * server down; no network). Too busy to say, and someone was signed in here:
 * they still are, and it is asked again later. */
export async function currentSession(): Promise<SessionData | null> {
  const { data, error } = await ask();
  if (error && error.status !== 401) {
    if (error.status !== 429) throw error.status ? new Error(`session check: ${error.status}`) : new TypeError("Failed to fetch");
    return (await import("./session-when-busy")).stillSignedIn();
  }
  if (!data?.session) {
    forgetKnownUser();
    return null;
  }
  keepKnownUser(data);
  return data;
}

/** What useSession reads, until the server answers. */
export const holdSession = (data: SessionData | null) => store().set({ ...store().get(), data, error: null });

/** Signed out: also where the server is too busy to confirm it. */
export function forgetSession() {
  forgetKnownUser();
  if (held) holdSession(null);
}
