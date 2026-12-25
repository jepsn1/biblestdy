import { describe, expect, it, vi } from 'vitest';
import { FakeReader } from './fake-reader';
import { FIXTURES } from './fixtures';
import {
  costMicros,
  dayStart,
  monthStart,
  paperLimits,
  RESERVE_MICROS,
} from './limits';
import { selectReader, type PaperReader } from './reader';

const jpeg = Buffer.from('x');
const live = () => new AbortController().signal;

describe('selectReader', () => {
  const select = (env: Record<string, string>) => {
    const log = { warn: vi.fn(), error: vi.fn() };
    const make = {
      claude: (key: string) =>
        ({ kind: 'claude', key }) as unknown as PaperReader,
      fake: (fixture?: string) =>
        ({ kind: 'fake', fixture }) as unknown as PaperReader,
    };
    return { reader: selectReader(env, make, log), log };
  };
  const key = { ANTHROPIC_API_KEY: 'k' };

  it('never picks Claude because a key is there', () => {
    expect(select(key).reader?.kind).toBe('fake');
    expect(select({ ...key, NODE_ENV: 'production' }).reader).toBeNull();
    expect(
      select({ ...key, PAPER_READER: ' ', NODE_ENV: 'production' }).reader,
    ).toBeNull();
  });

  it('picks what it is told', () => {
    expect(select({ ...key, PAPER_READER: 'claude' }).reader).toEqual({
      kind: 'claude',
      key: 'k',
    });
    expect(
      select({
        PAPER_READER: 'fake',
        NODE_ENV: 'production',
        PAPER_FAKE: 'english',
      }).reader,
    ).toEqual({
      kind: 'fake',
      fixture: 'english',
    });
    expect(select({ PAPER_READER: 'off' }).reader).toBeNull();
  });

  it('is off, and says why, when it cannot do what it is told', () => {
    for (const PAPER_READER of ['claude', 'Claude 5']) {
      const { reader, log } = select({ PAPER_READER });
      expect(reader).toBeNull();
      expect(log.error).toHaveBeenCalledTimes(1);
    }
  });
});

describe('FakeReader', () => {
  it('answers with the sample asked for, else its own, else leviticus', async () => {
    const reader = new FakeReader('english', 0);
    const heading = async (fixture?: string, index?: number) => {
      const r = await reader.read({ jpeg, fixture, index }, live());
      return r.ok ? r.page.heading : r.code;
    };
    expect(await heading()).toContain('Romans 8');
    expect(await heading('nope')).toContain('Romans 8');
    expect(await heading('two-pages', 0)).toBe('Johannes 15');
    expect(await heading('two-pages', 1)).toBe('Fortsat');
    expect(await heading('blank')).toBe('blank');
    expect(await heading('unreadable')).toBe('unreadable');
    expect(await heading('refused')).toBe('refused');
    expect(await heading('not-notes')).toBe('not_notes');
    expect(await heading('too-long')).toBe('too_long');
    expect(await heading('service')).toBe('service');
  });

  it('stops when told to', async () => {
    const stop = new AbortController();
    const reading = new FakeReader('slow', 1000).read({ jpeg }, stop.signal);
    stop.abort();
    expect((await reading).ok).toBe(false);
    expect(Object.keys(FIXTURES)).toHaveLength(14);
  });
});

describe('limits', () => {
  it('reads them from the environment, ignoring nonsense', () => {
    expect(paperLimits({})).toMatchObject({
      pagesPerDay: 30,
      storageBytes: 1024 ** 3,
      dayMicros: 5e6,
      monthMicros: 50e6,
    });
    expect(
      paperLimits({
        PAPER_DAILY_BUDGET_USD: '0.5',
        PAPER_MONTHLY_BUDGET_USD: 'lots',
        PAPER_STORAGE_MAX_GB: '0',
        PAPER_PAGES_PER_DAY: '500',
      }),
    ).toMatchObject({
      pagesPerDay: 500,
      storageBytes: 0,
      dayMicros: 5e5,
      monthMicros: 50e6,
    });
  });

  it('reserves at least what the longest answer can cost', () => {
    expect(RESERVE_MICROS).toBeGreaterThanOrEqual(
      costMicros({ tokensIn: 9000, tokensOut: 16_000 }),
    );
  });

  it('begins days and months at Copenhagen midnight, clock changes included', () => {
    const iso = (ms: number) => new Date(ms).toISOString();
    expect(iso(dayStart(Date.UTC(2026, 11, 25, 12)))).toBe(
      '2026-12-24T23:00:00.000Z',
    );
    expect(iso(dayStart(Date.UTC(2026, 11, 24, 23)))).toBe(
      '2026-12-24T23:00:00.000Z',
    );
    // The 25-hour day, at its last half hour
    expect(iso(dayStart(Date.UTC(2026, 9, 25, 22, 30)))).toBe(
      '2026-10-24T22:00:00.000Z',
    );
    // The 23-hour day
    expect(iso(dayStart(Date.UTC(2026, 2, 29, 21, 30)))).toBe(
      '2026-03-28T23:00:00.000Z',
    );
    expect(iso(monthStart(Date.UTC(2026, 6, 31, 22, 30)))).toBe(
      '2026-07-31T22:00:00.000Z',
    );
  });
});
