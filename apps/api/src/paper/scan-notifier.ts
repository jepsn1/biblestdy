/** What a phone is told about: a request for pages, without the note. */
export interface ScanToNotify {
  id: string;
  userId: string;
  /** The asking computer's sign-in: it is not notified itself. */
  sessionId: string;
  expiresAt: Date;
}

/** Tells the user's phones that a computer waits for pages. */
export interface ScanNotifier {
  /** Whether phones can be notified at all here. */
  readonly enabled: boolean;
  /** On how many devices it was accepted. Never throws: a failure is 0. */
  notify(request: ScanToNotify): Promise<number>;
}

export const SCAN_NOTIFIER = Symbol('SCAN_NOTIFIER');

/** Nobody is notified: opening the app on the phone finds the request. */
export const noNotifier: ScanNotifier = {
  enabled: false,
  notify: () => Promise.resolve(0),
};
