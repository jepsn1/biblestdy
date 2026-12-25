import 'dotenv/config';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

/** `run.mjs --check`, which `make deploy` stops on, in a throwaway schema of
 * the DEV database. Skipped where DATABASE_URL names no dev/test database. */
const url = process.env.DATABASE_URL ?? '';
const devDb = /\/[\w-]+_(dev|test)(\?|$)/.test(url);
const dir = join(__dirname, '../../migrations');

describe.runIf(devDb)('migrations --check', () => {
  const schema = `check_${randomUUID().replaceAll('-', '')}`;
  let client: pg.Client;

  const check = () => {
    const there = new URL(url);
    there.searchParams.set('options', `-csearch_path=${schema}`);
    return spawnSync('node', [join(dir, 'run.mjs'), '--check'], {
      env: { ...process.env, DATABASE_URL: there.toString() },
      encoding: 'utf8',
    });
  };

  beforeAll(async () => {
    client = new pg.Client({ connectionString: url });
    await client.connect();
    await client.query(`CREATE SCHEMA ${schema}`);
  });
  afterAll(async () => {
    await client.query(`DROP SCHEMA ${schema} CASCADE`);
    await client.end();
  });

  it('fails while one is pending, passes when none is, and changes nothing', async () => {
    const files = readdirSync(dir).filter((f) => f.endsWith('.sql'));
    const last = files.sort().at(-1)!;
    expect(check().status).toBe(1);
    const { rows } = await client.query<{ t: string | null }>(
      `SELECT to_regclass('${schema}.schema_migration')::text AS t`,
    );
    expect(rows[0].t).toBeNull();

    await client.query(
      `CREATE TABLE ${schema}.schema_migration (name text PRIMARY KEY)`,
    );
    const add = (name: string) =>
      client.query(`INSERT INTO ${schema}.schema_migration VALUES ($1)`, [
        name,
      ]);
    for (const f of files) if (f !== last) await add(f);
    const one = check();
    expect(one.status).toBe(1);
    expect(one.stderr).toContain(last);
    await add(last);
    expect(check().status).toBe(0);
  });
});
