import type { PushDevice, PushStore } from './push.store';

/** Test double: `sessions` = until when each sign-in is good. */
export class InMemoryPushStore implements PushStore {
  readonly sessions = new Map<string, Date>();
  devices: PushDevice[] = [];

  save(device: PushDevice): Promise<void> {
    void this.keep(
      (d) => d.token !== device.token && d.sessionId !== device.sessionId,
    );
    this.devices.push(device);
    return Promise.resolve();
  }

  remove(sessionId: string): Promise<void> {
    return this.keep((d) => d.sessionId !== sessionId);
  }

  others(userId: string, sessionId: string, now: Date): Promise<PushDevice[]> {
    return Promise.resolve(
      this.devices.filter(
        (d) =>
          d.userId === userId &&
          d.sessionId !== sessionId &&
          this.good(d.sessionId, now),
      ),
    );
  }

  dropToken(token: string): Promise<void> {
    return this.keep((d) => d.token !== token);
  }

  purge(now: Date): Promise<void> {
    return this.keep((d) => this.good(d.sessionId, now));
  }

  deleteAllFor(userId: string): Promise<void> {
    return this.keep((d) => d.userId !== userId);
  }

  private good(sessionId: string, now: Date): boolean {
    return (this.sessions.get(sessionId) ?? new Date(8.64e15)) > now;
  }

  private keep(which: (d: PushDevice) => boolean): Promise<void> {
    this.devices = this.devices.filter(which);
    return Promise.resolve();
  }
}
