import { Logger } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { describe, expect, it, vi } from 'vitest';
import type { Push, PushOutcome } from './apns.sender';
import { InMemoryPushStore } from './in-memory-store';
import { PushDeviceDto } from './push.dto';
import { PushService } from './push.service';

const START = Date.parse('2026-12-30T10:00:00Z');

function make(answer: (push: Push) => PushOutcome = () => 'accepted') {
  const clock = { now: START };
  const store = new InMemoryPushStore();
  const rounds: Push[][] = [];
  const sender = {
    send: (pushes: readonly Push[]) => {
      rounds.push([...pushes]);
      return Promise.resolve(pushes.map(answer));
    },
  };
  const push = new PushService(store, sender, () => clock.now);
  const phone = (sessionId: string, userId = 'u1', locale = 'da' as const) =>
    push.register({ sessionId, userId, token: `t-${sessionId}`, locale });
  const ask = (id = 'r1', userId = 'u1') =>
    push.notify({
      id,
      userId,
      sessionId: 'computer',
      expiresAt: new Date(START + 1_800_000),
    });
  return { clock, store, rounds, push, phone, ask };
}

describe('PushService', () => {
  it("notifies the user's other sign-ins, each in its language", async () => {
    const { rounds, push, phone, ask } = make();
    await phone('phone');
    await phone('computer');
    await phone('stranger', 'u2');
    await push.register({
      sessionId: 'tablet',
      userId: 'u1',
      token: 't-tablet',
      locale: 'en',
    });

    expect(await ask()).toBe(2);
    expect(rounds[0].map((p) => [p.token, p.title])).toEqual([
      ['t-phone', 'Scan papirnote'],
      ['t-tablet', 'Scan paper note'],
    ]);
    expect(rounds[0][0]).toMatchObject({
      request: 'r1',
      expiresAt: new Date(START + 1_800_000),
    });
  });

  it('skips a phone whose sign-in has expired, and the purge forgets it', async () => {
    const { store, phone, ask } = make();
    await phone('old');
    await phone('good');
    store.sessions.set('old', new Date(START - 1));
    expect(await ask()).toBe(1);
    await store.purge(new Date(START));
    expect(store.devices.map((d) => d.sessionId)).toEqual(['good']);
  });

  it('forgets a phone without the app, and only that one', async () => {
    const { store, phone, ask } = make((p) =>
      p.token === 't-gone'
        ? 'gone'
        : p.token === 't-refused'
          ? 'failed'
          : 'accepted',
    );
    for (const s of ['gone', 'refused', 'good']) await phone(s);
    expect(await ask()).toBe(1);
    expect(store.devices.map((d) => d.sessionId)).toEqual(['refused', 'good']);
  });

  it('moves a phone to its new sign-in', async () => {
    const { store, push } = make();
    const device = { token: 'same', locale: 'da' as const };
    await push.register({ sessionId: 'a', userId: 'u1', ...device });
    await push.register({ sessionId: 'b', userId: 'u2', ...device });
    expect(store.devices).toEqual([
      { sessionId: 'b', userId: 'u2', ...device },
    ]);
    await push.unregister('b');
    expect(store.devices).toEqual([]);
  });

  it('sends a double click once, with the same answer; asking again later sends', async () => {
    const { clock, rounds, phone, ask } = make();
    await phone('phone');
    expect(await Promise.all([ask(), ask()])).toEqual([1, 1]);
    expect(rounds).toHaveLength(1);
    await ask('r2'); // another note: the phone must hear of that one
    clock.now += 5000;
    await ask();
    expect(rounds).toHaveLength(3);
  });

  it('stops at 20 an hour, for that user only', async () => {
    const { clock, phone, ask } = make();
    await phone('phone');
    await phone('other', 'u2');
    for (let i = 0; i < 20; i++) expect(await ask(`r${i}`)).toBe(1);
    expect(await ask('r20')).toBe(0);
    expect(await ask('r20', 'u2')).toBe(1);
    clock.now += 60 * 60_000;
    expect(await ask('r20')).toBe(1);
  });

  it('is off without a key, and a failure is nobody', async () => {
    const store = new InMemoryPushStore();
    const off = new PushService(store, null);
    const request = {
      id: 'r1',
      userId: 'u1',
      sessionId: 'computer',
      expiresAt: new Date(),
    };
    expect(off.enabled).toBe(false);
    expect(await off.notify(request)).toBe(0);

    const error = vi.spyOn(Logger.prototype, 'error').mockReturnValue();
    vi.spyOn(store, 'others').mockRejectedValue(new Error('t-secret'));
    const on = new PushService(store, { send: () => Promise.resolve([]) });
    expect(on.enabled).toBe(true);
    expect(await on.notify(request)).toBe(0);
    expect(String(error.mock.calls)).not.toContain('t-secret');
    vi.restoreAllMocks();
  });
});

describe('PUT /api/push/device', () => {
  const problems = (body: object) =>
    validateSync(plainToInstance(PushDeviceDto, body)).map((e) => e.property);

  it('takes hex only, since it goes into an address', () => {
    expect(problems({ token: 'a1'.repeat(100), locale: 'da' })).toEqual([]);
    for (const token of ['', '../x', 'ab\n', 'g1', 'a'.repeat(201), 5, ['ab']])
      expect(problems({ token, locale: 'en' })).toEqual(['token']);
    expect(problems({ token: 'ab', locale: 'sv' })).toEqual(['locale']);
  });
});
