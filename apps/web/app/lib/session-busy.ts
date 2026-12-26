import { useEffect } from "react";
import { useRevalidator } from "react-router";

/**
 * The server is asked "who is this?" too often from one address: many people
 * on one wifi. It answers 429 and how long to wait.
 */

/** Its limit's window, where it doesn't say. */
const WAIT_MS = 60_000;
let freeAt = 0;

export function noteBusy(headers: Pick<Headers, "get">, now = Date.now()) {
  const seconds = Number(headers.get("x-retry-after") ?? headers.get("retry-after"));
  freeAt = now + (seconds > 0 ? seconds * 1000 : WAIT_MS);
}

/** Until it can be asked again, and up to `spread` more: a whole room mustn't
 * ask in the same second. */
export function busyFor(spread: number, now = Date.now(), chance = Math.random()): number {
  return Math.max(freeAt - now, 1000) + chance * spread;
}

/** Nobody known here, and the server can't say who it is just now. */
export class SessionBusy extends Error {
  constructor(readonly waitMs: number) {
    super("session check: busy");
    this.name = "SessionBusy";
  }
}

/** On an error page: the page is tried again by itself when the wait is over. */
export function useRetryWhenFree(error: unknown) {
  const { revalidate } = useRevalidator();
  useEffect(() => {
    if (!(error instanceof SessionBusy)) return;
    const timer = setTimeout(() => void revalidate(), error.waitMs);
    return () => clearTimeout(timer);
  }, [error, revalidate]);
}
