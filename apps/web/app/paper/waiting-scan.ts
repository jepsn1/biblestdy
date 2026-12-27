/**
 * "The computer asks this phone for pages", from anywhere: kept apart from
 * the view (behind the lazy paper host), so what calls it stays small.
 */
type Listener = { open: (requestId: string) => void; check: () => void };

let host: Listener | null = null;
/** Asked before the host was there. */
let pending: { open?: string; check?: boolean } = {};

/** A notification was tapped: its view, however old the request. Repeated for
 * the open view it does nothing. `requestId`: a validated uuid. */
export function openPhoneScan(requestId: string): void {
  if (host) host.open(requestId);
  else pending.open = requestId;
}

/** Ask the server now whether a computer is waiting. */
export function checkScanRequests(): void {
  if (host) host.check();
  else pending.check = true;
}

/** The host that shows the view; returns its leaving. */
export function onWaitingScan(next: Listener): () => void {
  host = next;
  const { open, check } = pending;
  pending = {};
  if (open) next.open(open);
  else if (check) next.check();
  return () => {
    if (host === next) host = null;
  };
}
