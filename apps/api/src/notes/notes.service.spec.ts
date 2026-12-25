import { describe, expect, it } from 'vitest';
import { formatScriptureHref, type Anchor, type Note } from '@biblestdy/shared';
import { NotesService } from './notes.service';
import { InMemoryNoteStore } from './in-memory-store';
import { InMemoryTagStore } from '../tags/in-memory-store';
import { TagsService } from '../tags/tags.service';
import type { PaperSummaries } from './paper-summaries';

const jhn3: Anchor = {
  translationId: 'WEB',
  book: 'JHN',
  chapter: 3,
  startVerse: 16,
  startWord: 0,
  endVerse: 16,
  endWord: 4,
};
const gen1: Anchor = {
  ...jhn3,
  book: 'GEN',
  chapter: 1,
  startVerse: 1,
  endVerse: 1,
};
const psa23: Anchor = {
  ...jhn3,
  book: 'PSA',
  chapter: 23,
  startVerse: 1,
  endVerse: 2,
};

function make() {
  return new NotesService(new InMemoryNoteStore());
}

describe('a save on top of an older version', () => {
  it('changes nothing and answers with the note as it is', async () => {
    const svc = make();
    const first = await svc.create('u1', { body: 'one' });
    const base = new Date(first.updatedAt);
    const elsewhere = await svc.update('u1', first.id, { body: 'two' }, base);
    await expect(
      svc.update('u1', first.id, { body: 'mine' }, base),
    ).rejects.toMatchObject({
      status: 409,
      response: { reason: 'changed', note: elsewhere },
    });
    expect((await svc.listAll('u1'))[0].body).toBe('two');
    // On top of the newest, or by an app that doesn't say
    const newest = new Date(elsewhere!.updatedAt);
    await svc.update('u1', first.id, { body: 'three' }, newest);
    const last = await svc.update('u1', first.id, { body: 'four' });
    expect(last?.body).toBe('four');
    expect(await svc.update('u2', first.id, { body: 'x' }, base)).toBeNull();
  });
});

describe('NotesService (note↔anchor graph)', () => {
  it('creates a note on its first anchor', async () => {
    const svc = make();
    const note = await svc.create('u1', { ...jhn3, title: 'Grace' });
    expect(note.title).toBe('Grace');
    expect(note.anchors).toHaveLength(1);
    expect(note.anchors[0]).toMatchObject(jhn3);
  });

  it('anchors an existing note to a second passage; both chapters list it with ALL anchors', async () => {
    const svc = make();
    const note = await svc.create('u1', jhn3);
    await svc.addAnchor('u1', note.id, gen1);

    for (const [book, chapter] of [
      ['JHN', 3],
      ['GEN', 1],
    ] as const) {
      const listed = await svc.listForChapter('u1', 'WEB', book, chapter);
      expect(listed).toHaveLength(1);
      expect(listed[0].id).toBe(note.id);
      expect(listed[0].anchors).toHaveLength(2);
    }
  });

  it('re-anchoring the exact same span is a no-op', async () => {
    const svc = make();
    const note = await svc.create('u1', jhn3);
    const updated = await svc.addAnchor('u1', note.id, jhn3);
    expect(updated?.anchors).toHaveLength(1);
  });

  it('removes one anchor; the note stays in its other chapter', async () => {
    const svc = make();
    const note = await svc.create('u1', jhn3);
    const updated = await svc.addAnchor('u1', note.id, gen1);
    const genAnchor = updated!.anchors.find((a) => a.book === 'GEN')!;

    const after = await svc.removeAnchor('u1', note.id, genAnchor.id);
    expect(after).toMatchObject({ id: note.id });
    expect((after as { anchors: unknown[] }).anchors).toHaveLength(1);
    expect(await svc.listForChapter('u1', 'WEB', 'GEN', 1)).toHaveLength(0);
    expect(await svc.listForChapter('u1', 'WEB', 'JHN', 3)).toHaveLength(1);
  });

  it('removes the last anchor too; the note lives on without passages', async () => {
    const svc = make();
    const note = await svc.create('u1', jhn3);
    const after = await svc.removeAnchor('u1', note.id, note.anchors[0].id);
    expect(after && after.anchors).toEqual([]);
    expect(await svc.listForChapter('u1', 'WEB', 'JHN', 3)).toHaveLength(0);
    expect((await svc.listAll('u1')).map((n) => n.id)).toEqual([note.id]);
  });

  it('creates a draft with no passage: on the Notes list, in no chapter', async () => {
    const svc = make();
    const note = await svc.create('u1', { title: 'Sermon', body: '# Outline' });
    expect(note.anchors).toEqual([]);
    expect(note.title).toBe('Sermon');
    expect(await svc.listForChapter('u1', 'WEB', 'JHN', 3)).toHaveLength(0);
    const later = await svc.addAnchor('u1', note.id, jhn3);
    expect(later?.anchors).toHaveLength(1);
    expect(await svc.listForChapter('u1', 'WEB', 'JHN', 3)).toHaveLength(1);
  });

  it('adding or removing a reference counts as an edit (list order)', async () => {
    const svc = make();
    const a = await svc.create('u1', jhn3);
    const b = await svc.create('u1', gen1);
    expect((await svc.listAll('u1')).map((n) => n.id)).toEqual([b.id, a.id]);
    await svc.addAnchor('u1', a.id, psa23);
    expect((await svc.listAll('u1')).map((n) => n.id)).toEqual([a.id, b.id]);
    // The same span again changes nothing
    await svc.addAnchor('u1', b.id, gen1);
    expect((await svc.listAll('u1'))[0].id).toBe(a.id);
  });

  it('a note carries its last-edit time', async () => {
    const svc = make();
    const note = await svc.create('u1', jhn3);
    expect(Date.parse(note.updatedAt)).not.toBeNaN();
  });

  it('anchor ops are scoped to the owner', async () => {
    const svc = make();
    const note = await svc.create('u1', jhn3);
    expect(await svc.addAnchor('u2', note.id, gen1)).toBeNull();
    expect(
      await svc.removeAnchor('u2', note.id, note.anchors[0].id),
    ).toBeNull();
  });

  it('removing an unknown anchor id is not-found', async () => {
    const svc = make();
    const note = await svc.create('u1', jhn3);
    await svc.addAnchor('u1', note.id, gen1);
    expect(await svc.removeAnchor('u1', note.id, 'nope')).toBeNull();
  });

  it('deleting a note removes it from every chapter', async () => {
    const svc = make();
    const note = await svc.create('u1', jhn3);
    await svc.addAnchor('u1', note.id, gen1);
    await svc.remove('u1', note.id);
    expect(await svc.listForChapter('u1', 'WEB', 'JHN', 3)).toHaveLength(0);
    expect(await svc.listForChapter('u1', 'WEB', 'GEN', 1)).toHaveLength(0);
  });

  it('a deleted note is invisible everywhere until restored, anchors intact (#64)', async () => {
    const svc = make();
    const web2 = { ...jhn3, translationId: 'WEB2' };
    const note = await svc.create('u1', { ...jhn3, title: 'Grace' });
    await svc.addAnchor('u1', note.id, gen1);
    await svc.addAnchor('u1', note.id, web2);
    expect(await svc.remove('u1', note.id)).toBe(true);

    expect(await svc.listAll('u1')).toEqual([]);
    expect(await svc.listForChapter('u1', 'WEB', 'GEN', 1)).toEqual([]);
    expect(await svc.listForChapter('u1', 'WEB', 'JHN', 3)).toEqual([]);
    expect(await svc.update('u1', note.id, { title: 'x' })).toBeNull();
    expect(await svc.addAnchor('u1', note.id, psa23)).toBeNull();
    expect(await svc.remove('u1', note.id)).toBe(false);

    const restored = await svc.restore('u1', note.id);
    expect(restored?.title).toBe('Grace');
    expect(restored?.anchors).toHaveLength(3);
    expect(await svc.listForChapter('u1', 'WEB', 'GEN', 1)).toHaveLength(1);
  });

  it('restore only brings back a deleted note of the same user', async () => {
    const svc = make();
    const note = await svc.create('u1', jhn3);
    expect(await svc.restore('u1', note.id)).toBeNull(); // not deleted
    await svc.remove('u1', note.id);
    expect(await svc.restore('u2', note.id)).toBeNull();
    expect(await svc.restore('u1', 'nope')).toBeNull();
    expect(await svc.restore('u1', note.id)).not.toBeNull();
  });

  it('Recently deleted lists deleted notes with content, newest first, per user (#261)', async () => {
    const svc = make();
    const sermon = await svc.create('u1', {
      ...jhn3,
      title: 'Sermon Eric',
      body: 'Grace',
    });
    await svc.addAnchor('u1', sermon.id, gen1);
    const other = await svc.create('u1', { title: '', body: 'words' });
    const blank = await svc.create('u1', jhn3); // abandoned "New note"
    const theirs = await svc.create('u2', { title: 'Theirs' });
    await svc.create('u1', { title: 'Live' });
    await svc.remove('u1', sermon.id);
    await svc.remove('u1', blank.id);
    await svc.remove('u1', other.id);
    await svc.remove('u2', theirs.id);

    const trash = await svc.listDeleted('u1');
    expect(trash.map((n) => n.id)).toEqual([other.id, sermon.id]);
    expect(trash[1].anchors).toHaveLength(2);
    expect(trash[1].body).toBe('Grace');
    expect(Number.isNaN(Date.parse(trash[1].deletedAt))).toBe(false);

    await svc.restore('u1', sermon.id);
    expect((await svc.listDeleted('u1')).map((n) => n.id)).toEqual([other.id]);
  });

  it('a chapter with two anchors of the same note lists it once', async () => {
    const svc = make();
    const note = await svc.create('u1', jhn3);
    await svc.addAnchor('u1', note.id, {
      ...jhn3,
      startVerse: 18,
      endVerse: 18,
    });
    const listed = await svc.listForChapter('u1', 'WEB', 'JHN', 3);
    expect(listed).toHaveLength(1);
    expect(listed[0].anchors).toHaveLength(2);
  });

  it('listAll returns every note with anchors, only for that user', async () => {
    const svc = make();
    await svc.create('u1', jhn3);
    await svc.create('u1', psa23);
    await svc.create('u2', gen1);
    const all = await svc.listAll('u1');
    expect(all).toHaveLength(2);
    expect(all.every((n) => n.anchors.length === 1)).toBe(true);
  });

  it("listAll carries each note's topics when a tag store is given", async () => {
    const notes = new InMemoryNoteStore();
    const tagStore = new InMemoryTagStore();
    const svc = new NotesService(notes, tagStore);
    const tags = new TagsService(tagStore, notes);
    const a = await svc.create('u1', jhn3);
    const b = await svc.create('u1', gen1);
    await tags.tagNote('u1', a.id, 'Grace');
    await tags.tagNote('u1', a.id, 'preaching');
    const all = await svc.listAll('u1');
    expect(all.find((n) => n.id === a.id)?.tags?.map((t) => t.name)).toEqual([
      'grace',
      'preaching',
    ]);
    expect(all.find((n) => n.id === b.id)?.tags).toEqual([]);
  });
});

describe('inline references (note_ref, #158)', () => {
  const hrefs = (n: { refs: { book: string; chapter: number }[] } | null) =>
    n?.refs.map((r) => formatScriptureHref(r));

  it('a body save with 2 refs stores 2 rows in text order; removing one leaves 1', async () => {
    const svc = make();
    const note = await svc.create('u1', { title: 'Serpent' });
    expect(note.refs).toEqual([]);

    const two = await svc.update('u1', note.id, {
      body: 'Look up: [Joh 3,14–15](bible:JHN.3.14-15), cf. [4 Mos 21,9](bible:NUM.21.9) and [Joh 3,14–15](bible:JHN.3.14-15) again.',
    });
    expect(hrefs(two)).toEqual(['bible:JHN.3.14-15', 'bible:NUM.21.9']);
    expect(two?.refs.map((r) => [r.origin, r.position])).toEqual([
      ['inline', 0],
      ['inline', 1],
    ]);

    const one = await svc.update('u1', note.id, {
      body: 'Only [4 Mos 21,9](bible:NUM.21.9) now.',
    });
    expect(hrefs(one)).toEqual(['bible:NUM.21.9']);
    expect(hrefs((await svc.listAll('u1'))[0])).toEqual(['bible:NUM.21.9']);
  });

  it('a title-only save leaves the refs alone; an empty body clears them', async () => {
    const svc = make();
    const note = await svc.create('u1', {
      body: '[Sl 23](bible:PSA.23)',
    });
    expect(hrefs(note)).toEqual(['bible:PSA.23']);
    expect(hrefs(await svc.update('u1', note.id, { title: 'x' }))).toEqual([
      'bible:PSA.23',
    ]);
    expect(hrefs(await svc.update('u1', note.id, { body: '' }))).toEqual([]);
  });

  it('malformed links store nothing', async () => {
    const svc = make();
    const note = await svc.create('u1', {});
    const saved = await svc.update('u1', note.id, {
      body: '[x](bible:XYZ.1.1) [y](bible:JHN.3.18-16) [z](https://x.y)',
    });
    expect(saved?.refs).toEqual([]);
  });

  it('soft delete + restore keeps the refs', async () => {
    const svc = make();
    const note = await svc.create('u1', {
      body: '[Rom 8,28](bible:ROM.8.28)',
    });
    await svc.remove('u1', note.id);
    expect(await svc.listForChapter('u1', 'WEB', 'ROM', 8)).toEqual([]);
    const restored = await svc.restore('u1', note.id);
    expect(hrefs(restored)).toEqual(['bible:ROM.8.28']);
    expect(await svc.listForChapter('u1', 'WEB', 'ROM', 8)).toHaveLength(1);
  });

  it('anchor edits keep the refs on the returned note', async () => {
    const svc = make();
    const note = await svc.create('u1', {
      ...jhn3,
      body: '[Sl 23](bible:PSA.23)',
    });
    const added = await svc.addAnchor('u1', note.id, gen1);
    expect(hrefs(added)).toEqual(['bible:PSA.23']);
    const removed = await svc.removeAnchor('u1', note.id, added!.anchors[1].id);
    expect(hrefs(removed)).toEqual(['bible:PSA.23']);
  });
});

describe('listForChapter across translations (#158)', () => {
  it('finds a WEB-anchored note when the reader is in BPH — the translation no longer filters', async () => {
    const svc = make();
    const note = await svc.create('u1', { ...jhn3, title: 'In WEB' });
    const listed = await svc.listForChapter('u1', 'BPH', 'JHN', 3);
    expect(listed.map((n) => n.id)).toEqual([note.id]);
    expect(listed[0].anchors[0].translationId).toBe('WEB');
  });

  it('finds a note citing JHN.3.16 only inline', async () => {
    const svc = make();
    const note = await svc.create('u1', {
      body: 'God so loved: [Joh 3,16](bible:JHN.3.16)',
    });
    expect(
      (await svc.listForChapter('u1', 'WEB', 'JHN', 3)).map((n) => n.id),
    ).toEqual([note.id]);
    expect(await svc.listForChapter('u1', 'WEB', 'JHN', 4)).toEqual([]);
  });

  it('a cross-chapter ref (ROM.8.28-9.5) is found in every chapter it spans', async () => {
    const svc = make();
    const note = await svc.create('u1', {
      body: '[Rom 8,28–9,5](bible:ROM.8.28-9.5)',
    });
    for (const [chapter, found] of [
      [7, false],
      [8, true],
      [9, true],
      [10, false],
    ] as const) {
      const ids = (await svc.listForChapter('u1', 'WEB', 'ROM', chapter)).map(
        (n) => n.id,
      );
      expect(ids, `ROM ${chapter}`).toEqual(found ? [note.id] : []);
    }
  });

  it('a note both anchored and citing the chapter is listed once; other users never', async () => {
    const svc = make();
    await svc.create('u1', { ...jhn3, body: '[Joh 3,17](bible:JHN.3.17)' });
    await svc.create('u2', { body: '[Joh 3,17](bible:JHN.3.17)' });
    expect(await svc.listForChapter('u1', 'WEB', 'JHN', 3)).toHaveLength(1);
  });
});

describe('listForChapter maps versification (#163)', () => {
  const cite = (svc: NotesService, href: string) =>
    svc.create('u1', { body: `[x](${href})` });
  const ids = async (
    svc: NotesService,
    translation: string,
    book: string,
    chapter: number,
  ) =>
    (await svc.listForChapter('u1', translation, book, chapter)).map(
      (n) => n.id,
    );

  it('BPH Mal 3 lists a ref stored as Mal 4:5 (BPH 3,23); WEB keeps it in Mal 4', async () => {
    const svc = make();
    const note = await cite(svc, 'bible:MAL.4.5');
    expect(await ids(svc, 'BPH', 'MAL', 3)).toEqual([note.id]);
    expect(await ids(svc, 'WEB', 'MAL', 4)).toEqual([note.id]);
    expect(await ids(svc, 'WEB', 'MAL', 3)).toEqual([]);
  });

  it('Joel: English 2:30 is BPH 3,3, English 2:1 stays in BPH 2, English 3 is BPH 4', async () => {
    const svc = make();
    const late = await cite(svc, 'bible:JOL.2.30');
    const early = await cite(svc, 'bible:JOL.2.1');
    const three = await cite(svc, 'bible:JOL.3.1');
    expect(await ids(svc, 'BPH', 'JOL', 2)).toEqual([early.id]);
    expect(await ids(svc, 'BPH', 'JOL', 3)).toEqual([late.id]);
    expect(await ids(svc, 'BPH', 'JOL', 4)).toEqual([three.id]);
    expect((await ids(svc, 'WEB', 'JOL', 2)).sort()).toEqual(
      [late.id, early.id].sort(),
    );
  });

  it('an anchor made in WEB Mal 4 shows in BPH Mal 3; one made in BPH Mal 3,23 in WEB Mal 4', async () => {
    const svc = make();
    const inWeb = await svc.create('u1', {
      ...jhn3,
      book: 'MAL',
      chapter: 4,
      startVerse: 5,
      endVerse: 5,
    });
    const inBph = await svc.create('u1', {
      ...jhn3,
      translationId: 'BPH',
      book: 'MAL',
      chapter: 3,
      startVerse: 23,
      endVerse: 23,
    });
    expect((await ids(svc, 'BPH', 'MAL', 3)).sort()).toEqual(
      [inWeb.id, inBph.id].sort(),
    );
    expect((await ids(svc, 'WEB', 'MAL', 4)).sort()).toEqual(
      [inWeb.id, inBph.id].sort(),
    );
    expect(await ids(svc, 'WEB', 'MAL', 3)).toEqual([]);
  });

  it('an unknown translation numbers the English way', async () => {
    const svc = make();
    const note = await cite(svc, 'bible:MAL.4.5');
    expect(await ids(svc, 'XYZ', 'MAL', 4)).toEqual([note.id]);
  });
});

describe('mark-tagged refs (note_ref.mark_kind/mark_id, #216)', () => {
  const hl = '0b7c1d2e-3f40-4a5b-8c6d-7e8f9a0b1c2d';
  const pen = '1b7c1d2e-3f40-4a5b-8c6d-7e8f9a0b1c2d';
  const body = `[Joh 3,16](bible:JHN.3.16 "mark:hl:${hl}") [Joh 3,3](bible:JHN.3.3 "mark:pen:${pen}") [Sl 23](bible:PSA.23)`;

  it('stores the mark from the title; the server says where it lives', async () => {
    const store = new InMemoryNoteStore();
    const svc = new NotesService(store);
    store.setMark(hl, 'u1', 'WEB');
    store.setMark(pen, 'u1', 'BPH');
    const note = await svc.create('u1', { body });
    expect(note.refs.map((r) => [formatScriptureHref(r), r.mark])).toEqual([
      ['bible:JHN.3.16', { kind: 'highlight', id: hl, translationId: 'WEB' }],
      ['bible:JHN.3.3', { kind: 'annotation', id: pen, translationId: 'BPH' }],
      ['bible:PSA.23', undefined],
    ]);
    // Listed for the chapter in another translation: the ref is still there
    const [listed] = await svc.listForChapter('u1', 'BPH', 'JHN', 3);
    expect(listed.refs[0].mark?.translationId).toBe('WEB');
  });

  it("an erased mark, or another user's, keeps the ref with translationId null", async () => {
    const store = new InMemoryNoteStore();
    const svc = new NotesService(store);
    store.setMark(hl, 'u2', 'WEB');
    const note = await svc.create('u1', { body });
    expect(note.refs[0].mark).toEqual({
      kind: 'highlight',
      id: hl,
      translationId: null,
    });
    store.setMark(hl, 'u1', 'WEB');
    const [again] = await svc.listAll('u1');
    expect(again.refs[0].mark?.translationId).toBe('WEB');
    store.setMark(hl, 'u1', null);
    const [gone] = await svc.listAll('u1');
    expect(gone.refs[0].mark?.translationId).toBeNull();
    expect(formatScriptureHref(gone.refs[0])).toBe('bible:JHN.3.16');
  });

  it('removing the title on the next save drops the mark', async () => {
    const svc = make();
    const note = await svc.create('u1', { body });
    const saved = await svc.update('u1', note.id, {
      body: '[Joh 3,16](bible:JHN.3.16)',
    });
    expect(saved?.refs).toHaveLength(1);
    expect(saved?.refs[0].mark).toBeUndefined();
  });
});

describe('What a note is about', () => {
  const lev14 = { book: 'LEV', chapter: 14, scheme: 'org' } as const;

  it('is not chosen unless given', async () => {
    const svc = make();
    expect((await svc.create('u1', jhn3)).about).toBeNull();
    expect((await svc.create('u1', { about: null })).about).toBeNull();
  });

  it('is kept beside the anchor and shown wherever the note is listed', async () => {
    const svc = make();
    const note = await svc.create('u1', {
      ...jhn3,
      title: 'T',
      about: lev14,
    });
    expect(note.about).toEqual(lev14);
    expect((await svc.listAll('u1'))[0].about).toEqual(lev14);
    const [here] = await svc.listForChapter('u1', 'WEB', 'JHN', 3);
    expect(here.about).toEqual(lev14);
    // It draws no mark in the text: Leviticus 14 doesn't list the note
    expect(await svc.listForChapter('u1', 'WEB', 'LEV', 14)).toEqual([]);
    await svc.remove('u1', note.id);
    expect((await svc.listDeleted('u1')).map((n) => n.about)).toEqual([lev14]);
    expect((await svc.restore('u1', note.id))?.about).toEqual(lev14);
  });

  it('changes on its own; leaving it out changes nothing; null clears it', async () => {
    const svc = make();
    const link = '[Joh 3,16](bible:JHN.3.16)';
    const { id } = await svc.create('u1', { title: 'T', body: link });
    const set = await svc.update('u1', id, { about: lev14 });
    expect(set).toMatchObject({ title: 'T', body: link, about: lev14 });
    expect(set?.refs).toHaveLength(1);
    expect((await svc.update('u1', id, { title: 'U' }))?.about).toEqual(lev14);
    const book = await svc.update('u1', id, { about: { book: 'LEV' } });
    expect(book?.about).toEqual({ book: 'LEV' });
    expect((await svc.update('u1', id, { about: null }))?.about).toBeNull();
    expect(await svc.update('u2', id, { about: lev14 })).toBeNull();
  });
});

describe("A note's photos and open checks", () => {
  const paper = {
    photos: [{ id: 'p1', width: 1659, height: 2212 }],
    openChecks: 2,
  };

  /** Every note in `withPaper` has the same photo. */
  function makePaper() {
    const withPaper = new Set<string>();
    const summaries: PaperSummaries = {
      forNotes: (ids) =>
        Promise.resolve(
          new Map(
            ids.filter((id) => withPaper.has(id)).map((id) => [id, paper]),
          ),
        ),
    };
    const svc = new NotesService(
      new InMemoryNoteStore(),
      undefined,
      undefined,
      summaries,
    );
    return { svc, withPaper };
  }

  it('come with every live note the service returns', async () => {
    const { svc, withPaper } = makePaper();
    const { id, anchors } = await svc.create('u1', jhn3);
    withPaper.add(id);
    const returned: Record<string, Note | null> = {
      list: (await svc.listAll('u1'))[0],
      chapter: (await svc.listForChapter('u1', 'WEB', 'JHN', 3))[0],
      update: await svc.update('u1', id, { title: 'T' }),
      anchorAgain: await svc.addAnchor('u1', id, jhn3),
      addAnchor: await svc.addAnchor('u1', id, gen1),
      removeAnchor: await svc.removeAnchor('u1', id, anchors[0].id),
    };
    await svc.remove('u1', id);
    returned.restore = await svc.restore('u1', id);
    for (const [name, note] of Object.entries(returned))
      expect(note?.paper, name).toEqual(paper);
  });

  it('are said to be none for a note without any, not left out', async () => {
    const none = { photos: [], openChecks: 0 };
    const { svc } = makePaper();
    expect((await svc.create('u1', jhn3)).paper).toEqual(none);
    expect((await make().create('u1', jhn3)).paper).toEqual(none);
  });

  it('are left out for deleted notes', async () => {
    const { svc, withPaper } = makePaper();
    const { id } = await svc.create('u1', { title: 'T' });
    withPaper.add(id);
    await svc.remove('u1', id);
    expect((await svc.listDeleted('u1'))[0]).not.toHaveProperty('paper');
  });
});
