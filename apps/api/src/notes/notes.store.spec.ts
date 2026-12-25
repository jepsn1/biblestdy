import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { formatScriptureHref } from '@biblestdy/shared';
import { eq, inArray } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db } from '../db';
import { user } from '../db/auth-schema';
import { annotation, highlight } from '../db/schema';
import { NotesService } from './notes.service';
import { DrizzleNoteStore, insertNoteRows } from './notes.store';

/**
 * DrizzleNoteStore against the DEV database (#216): the note_ref mark
 * columns (2026-11-17-note-ref-mark.sql) and the join that says where a
 * tagged mark lives. A throwaway user, deleted after (its rows cascade).
 * Runs only when DATABASE_URL names a dev/test database; skipped in CI.
 */
const url = process.env.DATABASE_URL ?? '';
const devDb = /\/[\w-]+_(dev|test)(\?|$)/.test(url);

describe.runIf(devDb)('Postgres note store: mark-tagged refs', () => {
  const ids = [randomUUID(), randomUUID()];
  const svc = new NotesService(new DrizzleNoteStore());
  const at = { book: 'JHN', chapter: 3, startWord: 0, endWord: 2 };

  afterAll(async () => {
    await db.delete(user).where(inArray(user.id, ids));
  });

  it('stores mark_kind/mark_id; live marks name their translation, erased or foreign ones null', async () => {
    const [me, other] = ids;
    for (const id of ids)
      await db
        .insert(user)
        .values({ id, name: 't', email: `${id}@test.invalid` });
    const [hl] = await db
      .insert(highlight)
      .values({
        userId: me,
        translationId: 'WEB',
        ...at,
        startVerse: 16,
        endVerse: 16,
      })
      .returning();
    const [pen] = await db
      .insert(annotation)
      .values({
        userId: me,
        translationId: 'BPH',
        ...at,
        startVerse: 3,
        endVerse: 3,
      })
      .returning();
    const [foreign] = await db
      .insert(highlight)
      .values({
        userId: other,
        translationId: 'WEB',
        ...at,
        startVerse: 17,
        endVerse: 17,
      })
      .returning();
    const body = [
      `[a](bible:JHN.3.16 "mark:hl:${hl.id}")`,
      `[b](bible:JHN.3.3 "mark:pen:${pen.id}")`,
      `[c](bible:JHN.3.17 "mark:hl:${foreign.id}")`,
      `[d](bible:JHN.3.18)`,
    ].join(' ');
    const note = await svc.create(me, { body });
    expect(
      note.refs.map((r) => [formatScriptureHref(r), r.mark ?? null]),
    ).toEqual([
      [
        'bible:JHN.3.16',
        { kind: 'highlight', id: hl.id, translationId: 'WEB' },
      ],
      [
        'bible:JHN.3.3',
        { kind: 'annotation', id: pen.id, translationId: 'BPH' },
      ],
      [
        'bible:JHN.3.17',
        { kind: 'highlight', id: foreign.id, translationId: null },
      ],
      ['bible:JHN.3.18', null],
    ]);

    // Erased (soft delete): the ref stays, its mark's home is gone
    await db
      .update(highlight)
      .set({ deletedAt: new Date() })
      .where(eq(highlight.id, hl.id));
    const [listed] = await svc.listForChapter(me, 'WEB', 'JHN', 3);
    expect(listed.refs[0].mark).toEqual({
      kind: 'highlight',
      id: hl.id,
      translationId: null,
    });
    // Undo of the erase brings it back
    await db
      .update(highlight)
      .set({ deletedAt: null })
      .where(eq(highlight.id, hl.id));
    const [back] = await svc.listAll(me);
    expect(back.refs[0].mark?.translationId).toBe('WEB');

    // An old body (no titles) stores no mark
    const plain = await svc.update(me, note.id, {
      body: '[a](bible:JHN.3.16)',
    });
    expect(plain?.refs.map((r) => r.mark ?? null)).toEqual([null]);
  });
});

describe.runIf(devDb)('Postgres note store: About and shared inserts', () => {
  const me = randomUUID();
  const svc = new NotesService(new DrizzleNoteStore());
  const joel4 = { book: 'JOL', chapter: 4, scheme: 'org' } as const;

  beforeAll(async () => {
    await db
      .insert(user)
      .values({ id: me, name: 't', email: `${me}@test.invalid` });
  });
  afterAll(async () => {
    await db.delete(user).where(eq(user.id, me));
  });

  it('stores, keeps, narrows and clears what a note is about', async () => {
    const { id, about } = await svc.create(me, {
      title: 'T',
      body: '[Joh 3,16](bible:JHN.3.16)',
      about: joel4,
    });
    expect(about).toEqual(joel4);
    expect((await svc.update(me, id, { title: 'U' }))?.about).toEqual(joel4);
    const [here] = await svc.listForChapter(me, 'WEB', 'JHN', 3);
    expect(here.about).toEqual(joel4);
    await svc.remove(me, id);
    expect((await svc.listDeleted(me))[0].about).toEqual(joel4);
    expect((await svc.restore(me, id))?.about).toEqual(joel4);
    const book = await svc.update(me, id, { about: { book: 'JOL' } });
    expect(book?.about).toEqual({ book: 'JOL' });
    expect((await svc.update(me, id, { about: null }))?.about).toBeNull();
    expect((await svc.listAll(me)).map((n) => n.about)).toEqual([null]);
  });

  it('saves on top of the version it was given only, once of two at a time', async () => {
    // Made by the database: its clock counts finer than ours
    const { id, updatedAt } = await svc.create(me, { body: 'one' });
    const base = new Date(updatedAt);
    const both = await Promise.allSettled([
      svc.update(me, id, { body: 'two' }, base),
      svc.update(me, id, { body: 'three' }, base),
    ]);
    expect(both.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
    const [note] = (await svc.listAll(me)).filter((n) => n.id === id);
    const won = both.find((r) => r.status === 'fulfilled');
    expect(note.body).toBe(won?.value?.body);
    const lost = both.find((r) => r.status === 'rejected');
    expect(lost?.reason).toMatchObject({ response: { note } });
  });

  it('writes a note under a given id once, with its refs and About', async () => {
    const id = randomUUID();
    const content = {
      id,
      userId: me,
      title: 'From paper',
      body: '[v. 5](bible:LEV.14.5 "written")',
      about: { book: 'LEV' },
    };
    const first = await db.transaction((tx) => insertNoteRows(tx, content));
    expect(first).toMatchObject({ id, title: 'From paper', aboutBook: 'LEV' });
    const again = await db.transaction((tx) =>
      insertNoteRows(tx, { ...content, title: 'Again' }),
    );
    expect(again).toBeNull();
    const [note] = await svc.listForChapter(me, 'WEB', 'LEV', 14);
    expect(note).toMatchObject({ id, title: 'From paper' });
    expect(note.refs.map((r) => formatScriptureHref(r))).toEqual([
      'bible:LEV.14.5',
    ]);
  });
});
