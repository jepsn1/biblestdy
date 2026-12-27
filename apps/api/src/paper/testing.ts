import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { afterAll, beforeAll, vi } from 'vitest';
import type { NoteAbout } from '@biblestdy/shared';
import { schema } from '../db';
import { aboutColumns, aboutOf } from '../notes/about';
import { DrizzlePaperStore } from './drizzle.store';
import { InMemoryPaperStore } from './in-memory-store';
import type { PaperStore } from './paper.store';

/** A small JPEG as our cleaner sees one: right structure, no real picture.
 * `extra` = segments put before the frame. */
export function jpegOf(
  width = 1200,
  height = 1600,
  extra: Buffer[] = [],
): Buffer {
  const frame = Buffer.from([8, 0, 0, 0, 0, 1, 1, 0x11, 0]);
  frame.writeUInt16BE(height, 1);
  frame.writeUInt16BE(width, 3);
  return Buffer.concat([
    Buffer.from([0xff, 0xd8]),
    segment(0xe0, 'JFIF\0\x01\x01\0\0\x01\0\x01\0\0'),
    ...extra,
    segment(0xdb, Buffer.alloc(65, 1)),
    segment(0xc0, frame),
    segment(0xc4, Buffer.alloc(20, 2)),
    segment(0xda, Buffer.from([1, 1, 0, 0, 0x3f, 0])),
    // Scan data: a stuffed FF and a restart marker, neither ends it
    Buffer.from([1, 2, 0xff, 0x00, 3, 0xff, 0xd0, 4]),
    Buffer.from([0xff, 0xd9]),
  ]);
}

export function segment(marker: number, body: Buffer | string): Buffer {
  const data = typeof body === 'string' ? Buffer.from(body, 'latin1') : body;
  const head = Buffer.from([0xff, marker, 0, 0]);
  head.writeUInt16BE(data.length + 2, 2);
  return Buffer.concat([head, data]);
}

/** A store and what the tests look at beside it. */
export interface StoreHarness {
  store: PaperStore;
  addUser(id: string): Promise<void>;
  addNote(
    id: string,
    userId: string,
    deleted?: boolean,
    about?: NoteAbout,
  ): Promise<void>;
  addSession(id: string, userId: string): Promise<void>;
  signOut(sessionId: string): Promise<void>;
  note(id: string): Promise<{
    userId: string;
    title: string;
    body: string;
    about: NoteAbout | null;
  } | null>;
  usage(): Promise<
    { outcome: string; reservedMicros: number; costMicros: number | null }[]
  >;
  deleteUser(id: string): Promise<void>;
  /** Postgres only: nobody else can write what is in this table now, until
   * `release`. */
  hold?(table: 'paper_page' | 'paper_usage'): Promise<{
    /** Resolves once someone waits to. */
    waitedFor(): Promise<void>;
    release(): Promise<void>;
  }>;
}

export function inMemory(): StoreHarness {
  const store = new InMemoryPaperStore();
  return {
    store,
    addUser: () => Promise.resolve(),
    addNote: (id, userId, deleted, about) =>
      Promise.resolve(store.addNote(id, userId, deleted, about)),
    addSession: () => Promise.resolve(),
    signOut: (id) => Promise.resolve(store.signOut(id)),
    note: (id) => Promise.resolve(store.notes.get(id) ?? null),
    usage: () =>
      Promise.resolve(
        store.usage.map(({ outcome, reservedMicros, costMicros }) => ({
          outcome,
          reservedMicros,
          costMicros: costMicros ?? null,
        })),
      ),
    deleteUser: (id) => store.deleteAllFor(id),
  };
}

const url = process.env.DATABASE_URL ?? '';
/** Only a dev or test database, never production; none in CI. */
export const hasTestDb = /\/[\w-]+_(dev|test)(\?|$)/.test(url);

/** The Postgres store in a throwaway schema of the dev database: the real
 * migration, beside copies of the tables it refers to. Call in a describe. */
export function postgres(): () => Promise<StoreHarness> {
  const name = `paper_test_${randomUUID().slice(0, 8)}`;
  const admin = new Pool({ connectionString: url, max: 1 });
  const pool = new Pool({
    connectionString: url,
    max: 8,
    options: `-c search_path=${name}`,
  });
  const db = drizzle(pool, { schema });
  beforeAll(async () => {
    await admin.query(`CREATE SCHEMA ${name}`);
    for (const table of ['"user"', 'session', 'note', 'note_ref']) {
      await pool.query(
        `CREATE TABLE ${table} (LIKE public.${table} INCLUDING ALL)`,
      );
    }
    for (const file of [
      '2026-12-26-paper',
      '2026-12-27-paper-thumb',
      '2026-12-29-paper-request',
    ]) {
      const sql = await readFile(
        join(__dirname, `../../migrations/${file}.sql`),
        'utf8',
      );
      await pool.query(sql);
      await pool.query(sql); // idempotent
    }
  });
  afterAll(async () => {
    await pool.end();
    await admin.query(`DROP SCHEMA ${name} CASCADE`);
    await admin.end();
  });
  const { user, session, note, paperUsage } = schema;
  return async () => {
    await pool.query(
      'TRUNCATE "user", session, note, note_ref, paper_usage CASCADE',
    );
    return {
      store: new DrizzlePaperStore(db),
      addUser: async (id) => {
        await db.insert(user).values({ id, name: 't', email: `${id}@x.test` });
      },
      addNote: async (id, userId, deleted, about) => {
        await db.insert(note).values({
          id,
          userId,
          ...(deleted && { deletedAt: new Date() }),
          ...aboutColumns(about ?? null),
        });
      },
      addSession: async (id, userId) => {
        const expiresAt = new Date(Date.now() + 86_400_000);
        await db.insert(session).values({ id, userId, token: id, expiresAt });
      },
      signOut: async (id) => {
        await db.delete(session).where(eq(session.id, id));
      },
      note: async (id) => {
        const [row] = await db.select().from(note).where(eq(note.id, id));
        return row ? { ...row, about: aboutOf(row) } : null;
      },
      usage: () => db.select().from(paperUsage).orderBy(paperUsage.at),
      deleteUser: async (id) => {
        await db.delete(user).where(eq(user.id, id));
      },
      hold: async (table) => {
        const client = await pool.connect();
        await client.query('BEGIN');
        await client.query(`SELECT 1 FROM ${table} FOR UPDATE`);
        const { rows } = await client.query<{ pid: number }>(
          'SELECT pg_backend_pid() AS pid',
        );
        return {
          waitedFor: () =>
            vi.waitFor(async () => {
              const waiting = await admin.query(
                'SELECT 1 FROM pg_stat_activity WHERE $1 = ANY(pg_blocking_pids(pid))',
                [rows[0].pid],
              );
              if (waiting.rowCount === 0) throw new Error('nobody waits');
            }),
          release: async () => {
            await client.query('COMMIT');
            client.release();
          },
        };
      },
    };
  };
}
