import 'dotenv/config';
import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { ConflictException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { eq, inArray } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db } from '../db';
import { user } from '../db/auth-schema';
import { annotation } from '../db/schema';
import { CreateAnnotationDto } from './annotation.dto';
import { AnnotationsService } from './annotations.service';

const words = {
  translationId: 'WEB',
  book: 'JHN',
  chapter: 3,
  startVerse: 2,
  startWord: 0,
  endVerse: 3,
  endWord: 5,
};

describe('CreateAnnotationDto: id', () => {
  const errorsOf = (id?: unknown) =>
    validate(plainToInstance(CreateAnnotationDto, { ...words, id }));
  it('takes a uuid or none, nothing else', async () => {
    expect(await errorsOf(randomUUID())).toEqual([]);
    expect(await errorsOf()).toEqual([]);
    expect((await errorsOf('f12'))[0]?.property).toBe('id');
  });
});

/** Against the DEV database, like notes.store.spec: throwaway users, deleted
 * after; skipped where DATABASE_URL isn't a dev/test one (CI). */
const url = process.env.DATABASE_URL ?? '';
const devDb = /\/[\w-]+_(dev|test)(\?|$)/.test(url);

describe.runIf(devDb)('AnnotationsService.create, sent again', () => {
  const [me, other] = [randomUUID(), randomUUID()];
  const svc = new AnnotationsService();
  const rowsOf = (id: string) =>
    db.select().from(annotation).where(eq(annotation.id, id));

  beforeAll(async () => {
    for (const id of [me, other])
      await db
        .insert(user)
        .values({ id, name: 't', email: `${id}@test.invalid` });
  });
  afterAll(async () => {
    await db.delete(user).where(inArray(user.id, [me, other]));
  });

  it('keeps the id it is given, and makes one when there is none', async () => {
    const id = randomUUID();
    expect((await svc.create(me, { ...words, id, text: 'Hello' })).id).toBe(id);
    const made = await svc.create(me, { ...words, text: 'Hello' });
    expect(made.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(made.id).not.toBe(id);
  });

  it('the same id twice is one row, answered as it is: nothing is written', async () => {
    const id = randomUUID();
    await svc.create(me, { ...words, id, text: 'Hello' });
    // Edited on the phone before the retry: the app follows with a PATCH
    const again = await svc.create(me, { ...words, id, text: 'Hello there' });
    expect(again.text).toBe('Hello');
    expect(await rowsOf(id)).toHaveLength(1);
    const patched = await svc.update(me, id, { text: 'Hello there' });
    expect(patched?.text).toBe('Hello there');
  });

  it('two at once are one row', async () => {
    const id = randomUUID();
    const send = () => svc.create(me, { ...words, id, text: 'Hello' });
    const got = await Promise.all([send(), send(), send()]);
    expect(got.map((a) => a.id)).toEqual([id, id, id]);
    expect(await rowsOf(id)).toHaveLength(1);
  });

  it("another user's id is refused, and their row stays theirs", async () => {
    const id = randomUUID();
    await svc.create(other, { ...words, id, text: 'Theirs' });
    await expect(
      svc.create(me, { ...words, id, text: 'Mine' }),
    ).rejects.toThrow(ConflictException);
    const [row] = await rowsOf(id);
    expect([row.userId, row.text]).toEqual([other, 'Theirs']);
  });

  it('a row deleted since is refused: a retry never brings it back', async () => {
    const id = randomUUID();
    await svc.create(me, { ...words, id, text: 'Hello' });
    await svc.remove(me, id);
    await expect(
      svc.create(me, { ...words, id, text: 'Hello' }),
    ).rejects.toThrow(ConflictException);
  });
});
