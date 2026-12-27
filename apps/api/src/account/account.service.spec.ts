import { describe, expect, it } from 'vitest';
import type { Anchor } from '@biblestdy/shared';
import { InMemoryNoteStore } from '../notes/in-memory-store';
import { NotesService } from '../notes/notes.service';
import { InMemoryPaperStore } from '../paper/in-memory-store';
import { InMemoryPushStore } from '../push/in-memory-store';
import { InMemoryTagStore } from '../tags/in-memory-store';
import { TagsService } from '../tags/tags.service';
import { AccountService } from './account.service';
import { InMemoryAccountStore } from './in-memory-store';

const jhn3: Anchor = {
  translationId: 'WEB',
  book: 'JHN',
  chapter: 3,
  startVerse: 16,
  startWord: 0,
  endVerse: 16,
  endWord: 4,
};
const gen1Passage = { translationId: 'WEB', book: 'GEN', chapter: 1 };

function make() {
  const noteStore = new InMemoryNoteStore();
  const tagStore = new InMemoryTagStore();
  const accountStore = new InMemoryAccountStore();
  const paperStore = new InMemoryPaperStore();
  const pushStore = new InMemoryPushStore();
  return {
    paperStore,
    pushStore,
    noteStore,
    tagStore,
    accountStore,
    notes: new NotesService(noteStore),
    tags: new TagsService(tagStore, noteStore),
    account: new AccountService(
      accountStore,
      noteStore,
      tagStore,
      paperStore,
      pushStore,
    ),
  };
}

type Ctx = ReturnType<typeof make>;

/** A user with one of everything: note (+anchor), note tag, passage tag,
 * highlight, annotation, session. */
async function seedUser(ctx: Ctx, userId: string) {
  ctx.accountStore.addUser(userId);
  const note = await ctx.notes.create(userId, jhn3);
  await ctx.tags.tagNote(userId, note.id, 'grace');
  await ctx.tags.tagPassage(userId, gen1Passage, 'creation');
  ctx.accountStore.addHighlight(userId);
  ctx.accountStore.addAnnotation(userId);
  ctx.accountStore.addPreference(userId);
  ctx.accountStore.addSession(userId);
  return note;
}

describe('AccountService (cascade account deletion, issue #17)', () => {
  it('wipes every owned entity class: notes, anchors, tags, highlights, annotations, sessions, user', async () => {
    const ctx = make();
    const note = await seedUser(ctx, 'u1');

    expect(await ctx.account.deleteAccount('u1')).toBe(true);

    expect(await ctx.notes.listAll('u1')).toEqual([]);
    expect(await ctx.noteStore.anchorsFor([note.id])).toEqual([]);
    expect(await ctx.tags.listTags('u1')).toEqual([]);
    expect(ctx.accountStore.highlightCount('u1')).toBe(0);
    expect(ctx.accountStore.annotationCount('u1')).toBe(0);
    expect(ctx.accountStore.hasPreference('u1')).toBe(false);
    expect(ctx.accountStore.sessionCount('u1')).toBe(0);
    expect(ctx.accountStore.hasUser('u1')).toBe(false);
  });

  it('also wipes notes still in their undo window (soft-deleted, #64)', async () => {
    const ctx = make();
    const note = await seedUser(ctx, 'u1');
    await ctx.notes.remove('u1', note.id);

    await ctx.account.deleteAccount('u1');
    expect(await ctx.noteStore.allNoteIds('u1')).toEqual([]);
    expect(await ctx.noteStore.anchorsFor([note.id])).toEqual([]);
    expect(await ctx.tags.listTags('u1')).toEqual([]);
  });

  it('wipes paper photos, readings and consent, but not what they cost', async () => {
    const ctx = make();
    const at = new Date();
    const reading = '0b7c1d2e-3f40-4a5b-8c6d-7e8f9a0b1c2d';
    const upload = async (userId: string, id: string) => {
      await seedUser(ctx, userId);
      await ctx.paperStore.forUser(userId, async (paper) => {
        await paper.setConsent(1, at);
        await paper.insertReading(
          {
            id,
            noteId: null,
            target: 'new',
            readerKind: 'claude',
            place: null,
            translationId: 'WEB',
            locale: 'da',
          },
          at,
        );
        await paper.putPage(
          {
            id: `${id}-page`,
            readingId: id,
            position: 0,
            width: 1,
            height: 1,
            data: Buffer.from('x'),
          },
          at,
        );
      });
    };
    await upload('u1', reading);
    await upload('u2', 'other');
    const budget = {
      dayStart: new Date(0),
      monthStart: new Date(0),
      dayMicros: 100,
      monthMicros: 100,
    };
    await ctx.paperStore.reserve('u1', 60, budget, at);

    await ctx.account.deleteAccount('u1');

    const left = (userId: string) =>
      ctx.paperStore.view(userId, async (paper) => ({
        consent: await paper.consent(),
        readings: (await paper.openReadings()).length,
        photos: (await paper.storage()).photos,
      }));
    expect(await left('u1')).toEqual({ consent: null, readings: 0, photos: 0 });
    expect(await left('u2')).toEqual({ consent: 1, readings: 1, photos: 1 });
    expect(ctx.paperStore.usage.map((u) => u.userId)).toEqual([null]);
    expect(await ctx.paperStore.fits(60, budget)).toBe(false);
  });

  it('removes note-tag and passage-tag links, not just the tag rows', async () => {
    const ctx = make();
    const note = await seedUser(ctx, 'u1');
    const [grace] = (await ctx.tags.listTags('u1')).filter(
      (t) => t.name === 'grace',
    );
    const [creation] = (await ctx.tags.listTags('u1')).filter(
      (t) => t.name === 'creation',
    );

    await ctx.account.deleteAccount('u1');

    expect(await ctx.tagStore.noteIdsWithTag(grace.id)).toEqual([]);
    expect(await ctx.tagStore.passagesWithTag(creation.id)).toEqual([]);
    expect(await ctx.tagStore.tagsForNotes([note.id])).toEqual([]);
  });

  it("leaves another user's data completely untouched", async () => {
    const ctx = make();
    await seedUser(ctx, 'u1');
    const otherNote = await seedUser(ctx, 'u2');

    await ctx.account.deleteAccount('u1');

    expect(await ctx.notes.listAll('u2')).toHaveLength(1);
    expect(await ctx.noteStore.anchorsFor([otherNote.id])).toHaveLength(1);
    expect((await ctx.tags.listTags('u2')).map((t) => t.name).sort()).toEqual([
      'creation',
      'grace',
    ]);
    expect(await ctx.tags.tagsForPassage('u2', gen1Passage)).toHaveLength(1);
    expect(ctx.accountStore.highlightCount('u2')).toBe(1);
    expect(ctx.accountStore.annotationCount('u2')).toBe(1);
    expect(ctx.accountStore.hasPreference('u2')).toBe(true);
    expect(ctx.accountStore.sessionCount('u2')).toBe(1);
    expect(ctx.accountStore.hasUser('u2')).toBe(true);
  });

  it("a tag shared onto the deleted user's note survives while its owner still uses it", async () => {
    const ctx = make();
    const doomed = await seedUser(ctx, 'u1');
    ctx.accountStore.addUser('u2');
    const keeperNote = await ctx.notes.create('u2', jhn3);
    await ctx.tags.tagNote('u2', keeperNote.id, 'shared');
    const [shared] = await ctx.tags.listTags('u2');
    // Store-level cross-link: u2's tag also points at u1's note
    await ctx.tagStore.tagNote(doomed.id, shared.id);

    await ctx.account.deleteAccount('u1');

    expect(await ctx.tags.listTags('u2')).toEqual([
      expect.objectContaining({ name: 'shared' }),
    ]);
    expect(await ctx.tagStore.noteIdsWithTag(shared.id)).toEqual([
      keeperNote.id,
    ]);
  });

  it("another user's tag used ONLY on the deleted user's notes is cleaned up as an orphan", async () => {
    const ctx = make();
    const doomed = await seedUser(ctx, 'u1');
    ctx.accountStore.addUser('u2');
    const orphan = await ctx.tagStore.insertTag('u2', 'only-there');
    await ctx.tagStore.tagNote(doomed.id, orphan.id);

    await ctx.account.deleteAccount('u1');

    expect(await ctx.tags.listTags('u2')).toEqual([]);
  });

  it('cuts the tie with Apple while the user still exists', async () => {
    const ctx = make();
    await seedUser(ctx, 'u1');
    const cut: [string, boolean][] = [];
    const account = new AccountService(
      ctx.accountStore,
      ctx.noteStore,
      ctx.tagStore,
      ctx.paperStore,
      ctx.pushStore,
      (id) => {
        cut.push([id, ctx.accountStore.hasUser(id)]);
        return Promise.resolve();
      },
    );
    await account.deleteAccount('ghost');
    await account.deleteAccount('u1');
    expect(cut).toEqual([['u1', true]]);
  });

  it("forgets the user's phones, not another's", async () => {
    const ctx = make();
    await seedUser(ctx, 'u1');
    for (const userId of ['u1', 'u2'])
      await ctx.pushStore.save({
        sessionId: `phone-${userId}`,
        userId,
        token: userId,
        locale: 'da',
      });

    await ctx.account.deleteAccount('u1');
    expect(ctx.pushStore.devices.map((d) => d.userId)).toEqual(['u2']);
  });

  it('second delete and unknown user return false without touching anything', async () => {
    const ctx = make();
    await seedUser(ctx, 'u1');
    await seedUser(ctx, 'u2');

    expect(await ctx.account.deleteAccount('ghost')).toBe(false);
    expect(await ctx.notes.listAll('u1')).toHaveLength(1);

    expect(await ctx.account.deleteAccount('u1')).toBe(true);
    expect(await ctx.account.deleteAccount('u1')).toBe(false);
    expect(await ctx.notes.listAll('u2')).toHaveLength(1);
    expect(ctx.accountStore.hasUser('u2')).toBe(true);
  });
});
