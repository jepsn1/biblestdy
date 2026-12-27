import type { BookLocale } from '@biblestdy/shared';
import { Logger } from '@nestjs/common';
import { describeError } from '../http/describe-error';
import type { ScanNotifier, ScanToNotify } from '../paper/scan-notifier';
import type { PushSender } from './apns.sender';
import type { PushDevice, PushStore } from './push.store';

/** On the lock screen, so nothing about the note. The privacy page says it is
 * this text and no other (web: locales/trust.ts). */
const TEXT: Record<BookLocale, { title: string; body: string }> = {
  en: {
    title: 'Scan paper note',
    body: 'Tap to scan it into the note on your computer.',
  },
  da: {
    title: 'Scan papirnote',
    body: 'Tryk for at scanne den til noten på din computer.',
  },
};

const AGAIN_MS = 5000;
const HOUR_MS = 60 * 60_000;
const PER_HOUR = 20;

interface Sent {
  id: string;
  at: number;
  answer: Promise<number>;
}

/** Tells a user's phones that their computer waits for pages. */
export class PushService implements ScanNotifier {
  readonly enabled: boolean;
  private readonly logger = new Logger('Push');
  /** What went out in the last hour, per user. In memory: a restart forgives. */
  private readonly sent = new Map<string, Sent[]>();

  constructor(
    private readonly store: PushStore,
    /** Null: no key here, so nobody is notified. */
    private readonly sender: PushSender | null,
    private readonly now: () => number = Date.now,
  ) {
    this.enabled = sender !== null;
  }

  register(device: PushDevice): Promise<void> {
    return this.store.save(device);
  }

  unregister(sessionId: string): Promise<void> {
    return this.store.remove(sessionId);
  }

  notify(request: ScanToNotify): Promise<number> {
    if (!this.sender) return Promise.resolve(0);
    const at = this.now();
    const recent = (this.sent.get(request.userId) ?? []).filter(
      (s) => at - s.at < HOUR_MS,
    );
    this.sent.set(request.userId, recent);
    // A double click: the phone has it already
    const same = recent.findLast((s) => s.id === request.id);
    if (same && at - same.at < AGAIN_MS) return same.answer;
    if (recent.length >= PER_HOUR) return Promise.resolve(0);
    const answer = this.deliver(this.sender, request).catch((e: unknown) => {
      this.logger.error(`No notification sent: ${describeError(e)}`);
      return 0;
    });
    recent.push({ id: request.id, at, answer });
    return answer;
  }

  private async deliver(
    sender: PushSender,
    { id, userId, sessionId, expiresAt }: ScanToNotify,
  ): Promise<number> {
    const now = new Date(this.now());
    const devices = await this.store.others(userId, sessionId, now);
    const outcomes = await sender.send(
      devices.map(({ token, locale }) => ({
        token,
        ...TEXT[locale],
        request: id,
        expiresAt,
      })),
    );
    const gone = devices.filter((_, i) => outcomes[i] === 'gone');
    await Promise.all(gone.map((d) => this.store.dropToken(d.token)));
    return outcomes.filter((o) => o === 'accepted').length;
  }
}
