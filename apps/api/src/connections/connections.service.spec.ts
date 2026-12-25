import { describe, expect, it } from 'vitest';
import type { Anchor } from '@biblestdy/shared';
import { InMemoryNoteStore } from '../notes/in-memory-store';
import { NotesService } from '../notes/notes.service';
import { InMemoryTagStore } from '../tags/in-memory-store';
import { TagsService } from '../tags/tags.service';
import { ConnectionsService } from './connections.service';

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

/** Notes are written through the real NotesService — the panel assembles
 * whatever the graph rules actually persisted. */
function make() {
  const store = new InMemoryNoteStore();
  const tagStore = new InMemoryTagStore();
  return {
    notes: new NotesService(store),
    tags: new TagsService(tagStore, store),
    connections: new ConnectionsService(store, tagStore),
  };
}

describe('ConnectionsService (panel assembly)', () => {
  it('a note here carries ALL its anchors (rows name its other passages)', async () => {
    const { notes, connections } = make();
    const note = await notes.create('u1', { ...jhn3, title: 'Grace' });
    await notes.addAnchor('u1', note.id, gen1);
    const panel = await connections.forChapter('u1', 'WEB', 'JHN', 3);
    expect(panel.notesHere[0].anchors.map((a) => a.book)).toEqual([
      'JHN',
      'GEN',
    ]);
  });

  it('a chapter with no notes has none, whatever else exists', async () => {
    const { notes, connections } = make();
    await notes.create('u1', { ...psa23, title: 'Shepherd' });
    const panel = await connections.forChapter('u1', 'WEB', 'JHN', 3);
    expect(panel.notesHere).toEqual([]);
  });

  it('shows every note anchored in the chapter, in text order', async () => {
    const { notes, connections } = make();
    const later = await notes.create('u1', {
      ...jhn3,
      startVerse: 18,
      endVerse: 18,
      title: 'Later',
    });
    const earlier = await notes.create('u1', { ...jhn3, title: 'Earlier' });
    await notes.create('u1', { ...psa23, title: 'Elsewhere' });

    const panel = await connections.forChapter('u1', 'WEB', 'JHN', 3);
    expect(panel.notesHere.map((n) => n.id)).toEqual([earlier.id, later.id]);
  });

  it('lists notes from other translations and inline-only notes, in text order (#158)', async () => {
    const { notes, connections } = make();
    const inBph = await notes.create('u1', {
      ...jhn3,
      translationId: 'BPH',
      startVerse: 14,
      endVerse: 14,
      title: 'Written in BPH',
    });
    const inline = await notes.create('u1', {
      body: 'See [Joh 3,2](bible:JHN.3.2)',
    });
    const fromEarlier = await notes.create('u1', {
      body: '[Joh 2,23–3,3](bible:JHN.2.23-3.3)',
    });
    const web = await notes.create('u1', { ...jhn3, title: 'WEB' });
    await notes.create('u1', { body: '[Joh 4,1](bible:JHN.4.1)' });

    const panel = await connections.forChapter('u1', 'WEB', 'JHN', 3);
    expect(panel.notesHere.map((n) => n.id)).toEqual([
      fromEarlier.id,
      inline.id,
      inBph.id,
      web.id,
    ]);
    expect(panel.notesHere[1].refs).toMatchObject([
      { book: 'JHN', chapter: 3, verse: 2, origin: 'inline', position: 0 },
    ]);
  });

  it('topics union the chapter tags and the tags of notes anchored here', async () => {
    const { notes, tags, connections } = make();
    const note = await notes.create('u1', { ...jhn3, title: 'Grace' });
    await tags.tagNote('u1', note.id, 'Love');
    await tags.tagPassage(
      'u1',
      { translationId: 'WEB', book: 'JHN', chapter: 3 },
      'gospel',
    );
    // Another user's tag on the same passage stays invisible
    await tags.tagPassage(
      'u2',
      { translationId: 'WEB', book: 'JHN', chapter: 3 },
      'other',
    );

    const panel = await connections.forChapter('u1', 'WEB', 'JHN', 3);
    expect(panel.topics.map((t) => `${t.name}:${t.onPassage}`)).toEqual([
      'gospel:true',
      'love:false',
    ]);
  });

  it('a deleted note leaves the panel; restoring brings it back (#64)', async () => {
    const { notes, connections } = make();
    const note = await notes.create('u1', { ...jhn3, title: 'Gone' });
    await notes.addAnchor('u1', note.id, gen1);
    await notes.remove('u1', note.id);

    const panel = await connections.forChapter('u1', 'WEB', 'JHN', 3);
    expect(panel.notesHere).toEqual([]);

    await notes.restore('u1', note.id);
    const back = await connections.forChapter('u1', 'WEB', 'JHN', 3);
    expect(back.notesHere.map((n) => n.id)).toEqual([note.id]);
    expect(back.notesHere[0].anchors).toHaveLength(2); // all its anchors
  });

  it('assembles only the requesting user own graph', async () => {
    const { notes, connections } = make();
    await notes.create('u1', { ...jhn3, title: 'mine' });
    const theirs = await notes.create('u2', { ...jhn3, title: 'theirs' });
    await notes.addAnchor('u2', theirs.id, gen1);

    const panel = await connections.forChapter('u1', 'WEB', 'JHN', 3);
    expect(panel.notesHere.map((n) => n.title)).toEqual(['mine']);
  });
});

describe('ConnectionsService maps versification (#163)', () => {
  it('BPH Mal 3 lists a ref to Mal 4:5, ordered at its BPH verse (3,23)', async () => {
    const { notes, connections } = make();
    const late = await notes.create('u1', { body: '[x](bible:MAL.4.5)' });
    const early = await notes.create('u1', { body: '[y](bible:MAL.3.1)' });
    const panel = await connections.forChapter('u1', 'BPH', 'MAL', 3);
    expect(panel.notesHere.map((n) => n.id)).toEqual([early.id, late.id]);
    expect(
      (await connections.forChapter('u1', 'BPH', 'MAL', 4)).notesHere,
    ).toEqual([]);
  });
});

describe('ConnectionsService passes on About and photos', () => {
  it('each note says what it is about and which photos it has', async () => {
    const store = new InMemoryNoteStore();
    const notes = new NotesService(store);
    const photographed = await notes.create('u1', {
      ...jhn3,
      about: { book: 'JHN' },
    });
    await notes.create('u1', { ...jhn3, startVerse: 17, endVerse: 17 });
    const paper = {
      photos: [{ id: 'p1', width: 1659, height: 2212 }],
      openChecks: 1,
    };
    const connections = new ConnectionsService(
      store,
      new InMemoryTagStore(),
      undefined,
      {
        forNotes: () => Promise.resolve(new Map([[photographed.id, paper]])),
      },
    );
    const { notesHere } = await connections.forChapter('u1', 'WEB', 'JHN', 3);
    expect(notesHere.map((n) => [n.about, n.paper])).toEqual([
      [{ book: 'JHN' }, paper],
      [null, { photos: [], openChecks: 0 }],
    ]);
  });
});
