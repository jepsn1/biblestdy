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

describe.runIf(devDb)('AnnotationsService.listElsewhere', () => {
  const me = randomUUID();
  const svc = new AnnotationsService();
  const at = (
    translationId: string,
    book: string,
    chapter: number,
    verse: number,
  ) => ({
    ...words,
    translationId,
    book,
    chapter,
    startVerse: verse,
    endVerse: verse,
  });
  const texts = async (t: string, b: string, c: number) =>
    (await svc.listElsewhere(me, t, b, c)).map((a) => a.text).sort();

  beforeAll(async () => {
    await db
      .insert(user)
      .values({ id: me, name: 't', email: `${me}@test.invalid` });
  });
  afterAll(async () => {
    await db.delete(user).where(eq(user.id, me));
  });

  it('has the text of other translations, not marks, nor its own', async () => {
    await svc.create(me, { ...at('WEB', 'JHN', 3, 3), text: 'In WEB' });
    await svc.create(me, { ...at('KJV', 'JHN', 3, 3), text: 'In KJV' });
    await svc.create(me, { ...at('WEB', 'JHN', 3, 4), mark: 'underline' });
    await svc.create(me, { ...at('WEB', 'JHN', 4, 3), text: 'Next chapter' });
    expect(await texts('KJV', 'JHN', 3)).toEqual(['In WEB']);
    expect(await texts('NIV', 'JHN', 3)).toEqual(['In KJV', 'In WEB']);
    const [row] = await svc.listElsewhere(me, 'KJV', 'JHN', 3);
    expect(row).toMatchObject({ translationId: 'WEB', startVerse: 3 });
  });

  it('finds the chapter by the verse-number map: Mal 4:5 is Danish 3,23', async () => {
    await svc.create(me, { ...at('WEB', 'MAL', 4, 5), text: 'Elijah' });
    expect(await texts('BPH', 'MAL', 3)).toEqual(['Elijah']);
    expect(await texts('KJV', 'MAL', 3)).toEqual([]);
    expect(await texts('KJV', 'MAL', 4)).toEqual(['Elijah']);
  });
});
