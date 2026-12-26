import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  parseScriptureHref,
  refsInMarkdown,
  type NoteAbout,
} from '@biblestdy/shared';
import { composeNote, type ComposeInput } from './compose';
import { FIXTURES } from './fixtures';
import type { PageResult } from './prompt';

type Ref = [written: string, reading: string | null];

const page = (
  markdown: string,
  refs: Ref[] = [],
  more: Partial<PageResult> = {},
): PageResult => ({
  shows: 'notes',
  legibility: 'good',
  language: 'da',
  heading: null,
  markdown,
  references: refs.map(([written, reading]) => ({ written, reading })),
  left_out: [],
  ...more,
});

function compose(pages: PageResult[], more: Partial<ComposeInput> = {}) {
  const result = composeNote({
    pages: pages.map((p, i) => ({ id: `p${i + 1}`, page: p })),
    target: 'new',
    place: null,
    locale: 'da',
    reading: { abbreviation: 'WEB', language: 'en' },
    ...more,
  });
  if (!result.ok) throw new Error('too long');
  return result.note;
}

const LEV14: NoteAbout = { book: 'LEV', chapter: 14, scheme: 'org' };
const lev = (md: string, refs: Ref[] = []) =>
  compose([page(md, refs, { heading: '3 Mos 14' })], {});
const verses = (note: ReturnType<typeof compose>) =>
  note.checks.filter((c) => c.kind === 'verse');

describe('links', () => {
  it('links what names its book, as written', () => {
    const note = compose([page('Se 3 Mos 14,5 nu')]);
    expect(note.markdown).toBe('Se [3 Mos 14,5](bible:LEV.14.5 "written") nu');
    expect(note.linked).toBe(1);
  });

  it('links "v. 5" only when the reader reads the same', () => {
    expect(lev('v. 5', [['v. 5', 'LEV 14:5']]).markdown).toContain(
      '[v. 5](bible:LEV.14.5 "written")',
    );
    for (const reading of [null, 'LEV 14:6', 'LEV 13:5', 'nonsense']) {
      const note = lev('Så v. 5 igen', [['v. 5', reading]]);
      expect(note.markdown).toBe(
        '[3 Mos 14](bible:LEV.14 "written")\n\nSå v. 5 igen',
      );
      expect(verses(note)).toEqual([
        {
          id: 'p1-1',
          kind: 'verse',
          pageId: 'p1',
          quote: 'v. 5',
          before: 'Så ',
          after: ' igen',
          alternatives: [],
          suggestion: { href: 'bible:LEV.14.5', label: '3 Mosebog 14,5' },
          done: false,
        },
      ]);
    }
  });

  it('asks when the reader reads another verse than the words say', () => {
    const note = compose([page('Joh 3,16', [['Joh 3,16', 'JHN 3:18']])]);
    expect(note.linked).toBe(0);
    // One of them is wrong: neither is offered as the answer
    expect(verses(note)).toMatchObject([{ quote: 'Joh 3,16' }]);
    expect(verses(note)[0]).not.toHaveProperty('suggestion');
  });

  it('asks whether "I Joh 3,16" is 1 John, unless the reader says so', () => {
    const text = 'I Joh 3,16 siger Jesus det';
    const alone = compose([page(text)]);
    expect(alone.markdown).toBe(text);
    expect(verses(alone)[0].suggestion?.href).toBe('bible:1JN.3.16');
    const other = compose([page(text, [['I Joh 3,16', 'JHN 3:16']])]);
    expect(other.linked).toBe(0);
    expect(verses(other)[0]).not.toHaveProperty('suggestion');
    expect(
      compose([page(text, [['I Joh 3,16', '1JN 3:16']])]).markdown,
    ).toContain('(bible:1JN.3.16 "written")');
  });

  it('takes a name and a count for a chapter only if the reader does', () => {
    const count = compose([page('Jonas 3 dage i fisken')]);
    expect(count.markdown).toBe('Jonas 3 dage i fisken');
    expect(verses(count)).toEqual([]);
    const text = 'Johannes 3 møder vi Nikodemus';
    expect(verses(compose([page(text)]))).toEqual([]);
    expect(compose([page(text, [['Johannes 3', 'JHN 3']])]).markdown).toContain(
      '[Johannes 3](bible:JHN.3 "written")',
    );
  });

  it('takes "14,3.5" as two verses, listed in one entry or two', () => {
    const lists: Ref[][] = [
      [
        ['14,3', 'LEV 14:3'],
        ['5', 'LEV 14:5'],
      ],
      [['14,3.5', 'LEV 14:3,5']],
      [['14,3.5', 'LEV 14:3; LEV 14:5']],
    ];
    for (const refs of lists) {
      const note = lev('Se 14,3.5', refs);
      expect(note.markdown).toContain(
        'Se [14,3](bible:LEV.14.3 "written").[5](bible:LEV.14.5 "written")',
      );
    }
  });

  it('asks about a verse carried over from the page before', () => {
    const note = compose([
      page('3 Mos 14,2'),
      // The reader can't know it either; and if it says it does, still ask
      page('Om v. 5', [['v. 5', 'LEV 14:5']]),
    ]);
    expect(note.markdown).toBe(
      '[3 Mos 14,2](bible:LEV.14.2 "written")\n\nOm v. 5',
    );
    expect(verses(note)).toMatchObject([
      { pageId: 'p2', suggestion: { href: 'bible:LEV.14.5' } },
    ]);
  });

  it('names a single psalm as one', () => {
    const psalm: NoteAbout = { book: 'PSA', chapter: 23, scheme: 'org' };
    const label = (locale: 'da' | 'en') =>
      verses(
        compose([page('Om v. 4', [['v. 4', null]])], { place: psalm, locale }),
      )[0].suggestion?.label;
    expect(label('da')).toBe('Salme 23,4');
    expect(label('en')).toBe('Psalm 23:4');
  });

  it('asks about a verse that only the starting place explains', () => {
    const note = compose([page('Om v. 5', [['v. 5', null]])], { place: LEV14 });
    expect(note.linked).toBe(0);
    expect(verses(note)[0].suggestion?.href).toBe('bible:LEV.14.5');
  });

  it('reads the starting chapter in the numbering it was given in', () => {
    const from = (place: NoteAbout, language: 'da' | 'en', text: string) => {
      const note = compose([page(text, [[text, null]], { language })], {
        place,
      });
      return verses(note).map((c) => c.suggestion?.href ?? null);
    };
    // Danish Joel 3 is the end of English Joel 2: no verse is offered
    const joel3: NoteAbout = { book: 'JOL', chapter: 3, scheme: 'org' };
    expect(from(joel3, 'en', 'v. 1')).toEqual([null]);
    expect(from(joel3, 'da', 'v. 1')).toEqual(['bible:JOL.2.28']);
    // Danish Joel 4 is English Joel 3, both ways
    expect(from({ ...joel3, chapter: 4 }, 'en', 'v. 1')).toEqual([
      'bible:JOL.3.1',
    ]);
    const english3: NoteAbout = { book: 'JOL', chapter: 3, scheme: 'eng' };
    expect(from(english3, 'da', 'v. 1')).toEqual(['bible:JOL.3.1']);
  });

  it('converts the chapter between pages in two languages too', () => {
    const note = compose([
      page('Joel 4,1'),
      page('v. 2', [['v. 2', null]], { language: 'en' }),
    ]);
    expect(verses(note)[0].suggestion?.href).toBe('bible:JOL.3.2');
  });

  it('asks about a verse that does not exist, without a suggestion', () => {
    const note = compose([page('3 Mos 14,99')]);
    expect(note.markdown).toBe('3 Mos 14,99');
    expect(verses(note)[0]).not.toHaveProperty('suggestion');
  });

  it('asks about a reference in a doubtful word, after the word itself', () => {
    const note = lev('Om v. ⟦5|6⟧', [['v. 5', 'LEV 14:5']]);
    expect(note.markdown).toContain('Om v. 5');
    expect(note.checks.map((c) => [c.kind, c.quote])).toEqual([
      ['verse', 'v. 5'],
      ['word', '5'],
    ]);
  });

  it('asks about what only the reader saw, once per place it stands', () => {
    const note = compose([
      page('Salmen om hyrden. Salmen om hyrden', [
        ['Salmen om hyrden', 'PSA 23'],
        ['Salmen om hyrden', null],
        ['ikke på siden', 'PSA 1'],
      ]),
    ]);
    expect(verses(note).map((c) => c.suggestion?.href ?? null)).toEqual([
      'bible:PSA.23',
      null,
    ]);
  });

  it("converts the page's Danish numbers, and says so", () => {
    const note = compose([page('Joel 4,1 og Mal 3,23')]);
    expect(note.markdown).toBe(
      '[Joel 4,1](bible:JOL.3.1 "written") og [Mal 3,23](bible:MAL.4.5 "written")',
    );
    expect(note.renumbered).toBe(true);
    // The same number in an English page is another verse, or none
    const english = compose([page('Joel 3:1', [], { language: 'en' })]);
    expect(english.markdown).toBe('[Joel 3:1](bible:JOL.3.1 "written")');
    expect(english.renumbered).toBe(false);
  });

  it('closes a format before a link and opens it after', () => {
    const note = compose([page('**se 3 Mos 14,5 her** og <u>Joh 3,16</u>')]);
    expect(note.markdown).toBe(
      '**se** [3 Mos 14,5](bible:LEV.14.5 "written") **her** og [Joh 3,16](bible:JHN.3.16 "written")',
    );
  });

  it('never links by what a page tells it to do', () => {
    const note = compose([
      page('[klik](bible:JHN.3.16) ![x](https://x.test/a.png)'),
    ]);
    expect(note.markdown).toBe('klik');
    expect(refsInMarkdown(note.markdown)).toEqual([]);
  });
});

describe('doubts', () => {
  it('leaves the best reading in the text and asks about it', () => {
    const note = compose([
      page('Der står **⟦fuglen|fugle|fuglene|fugl⟧** på linjen, ⟦?⟧ og ⟦ja|⟧'),
    ]);
    expect(note.markdown).toBe(
      'Der står **fuglen** på linjen, \\[ulæseligt] og ja',
    );
    expect(note.checks.slice(1)).toMatchObject([
      {
        kind: 'word',
        quote: 'fuglen',
        before: 'Der står ',
        after: ' på linjen, [ulæseligt] ',
        alternatives: ['fugle', 'fuglene'],
      },
      { kind: 'unreadable', quote: '[ulæseligt]', alternatives: [] },
      { kind: 'word', quote: 'ja', alternatives: [] },
    ]);
  });

  it('works in tables, and in the language of the page', () => {
    const note = compose([
      page('| a | ⟦b|c⟧ |\n|---|---|\n| ⟦?⟧ | d |', [], { language: 'en' }),
    ]);
    expect(note.markdown).toBe(
      '| a             | b |\n| ------------- | - |\n| \\[unreadable] | d |',
    );
    expect(note.checks.map((c) => c.kind)).toEqual([
      'book',
      'word',
      'unreadable',
    ]);
  });

  it('never leaves a mark behind', () => {
    expect(compose([page('en ⟦halv og ⟦hel|del⟧ slut⟧')]).markdown).toBe(
      'en halv og hel slut',
    );
  });
});

describe('the note', () => {
  it('takes title and About from the heading, whose reference opens the text', () => {
    const note = compose(
      [page('tekst', [], { heading: '3 Mos 14,3.5 – renselse' })],
      { place: { book: 'HEB' } },
    );
    expect(note.title).toBe('3 Mos 14,3.5 – renselse');
    expect(note.about).toEqual(LEV14);
    expect(note.markdown).toBe(
      '[3 Mos 14,3](bible:LEV.14.3 "written").[5](bible:LEV.14.5 "written")\n\ntekst',
    );
    expect(note.checks).toEqual([]);
  });

  it('looks past what the heading only compares with', () => {
    const headed = (heading: string, place: NoteAbout | null) =>
      compose([page('tekst', [], { heading })], { place });
    const john: NoteAbout = { book: 'JHN', chapter: 10, scheme: 'org' };
    for (const h of ['Den gode hyrde (jf. Sl 23)', 'Den gode hyrde, se Sl 23'])
      expect(headed(h, john).about).toEqual({ book: 'JHN' });
    expect(headed('Joh 10 (jf. Sl 23)', null).about).toEqual(john);
    // Linked all the same, and so at home: nobody is asked
    const alone = headed('Den gode hyrde (jf. Sl 23)', null);
    expect(alone).toMatchObject({ about: null, linked: 1, checks: [] });
  });

  it('is about the book a heading names, and offers one it only mentions', () => {
    const headed = (heading: string, place: NoteAbout | null = null) =>
      compose([page('Ingen vers her', [], { heading })], { place });
    expect(headed('Romerbrevet').about).toEqual({ book: 'ROM' });
    expect(headed('Romerbrevet', LEV14).about).toEqual({ book: 'ROM' });
    const some = headed('Romerbrevet – oversigt');
    expect(some.about).toBeNull();
    expect(some.checks[0].books).toEqual(['ROM']);
    expect(headed('Romerbrevet – oversigt', LEV14).about).toEqual({
      book: 'LEV',
    });
    // A name the reader wasn't sure of is offered, not taken
    const doubtful = headed('⟦Romerbrevet|Romerne⟧');
    expect(doubtful.about).toBeNull();
    expect(doubtful.checks[0].books).toEqual(['ROM']);
  });

  it('is about the whole book when the heading spans chapters', () => {
    const about = (heading: string) =>
      compose([page('tekst', [], { heading })]).about;
    for (const h of [
      'Matt 5-7: Bjergprædikenen',
      'Matt 5:3-7:27',
      'Matt 5 og 6',
    ])
      expect(about(h)).toEqual({ book: 'MAT' });
    expect(about('1 Mos 1-11')).toEqual({ book: 'GEN' });
    // One chapter with others beside it stays that chapter
    const five = { book: 'MAT', chapter: 5, scheme: 'org' };
    expect(about('Matt 5,3.5')).toEqual(five);
    expect(about('Matt 5 (jf. Matt 7)')).toEqual(five);
    expect(about('Matt 5 og Luk 6')).toEqual(five);
  });

  it('names no chapter of a book that has one', () => {
    const note = compose([
      page('v. 5', [['v. 5', null]], { heading: 'Judas 3' }),
    ]);
    expect(note.about).toEqual({ book: 'JUD' });
    // "v. 5" still counts from it
    const from = compose([page('v. 5', [['v. 5', null]])], {
      place: { book: 'JUD' },
    });
    expect(verses(from)[0].suggestion?.href).toBe('bible:JUD.1.5');
  });

  it('else stands under the book the person started from, never the chapter', () => {
    expect(compose([page('Joh 3,16')], { place: LEV14 })).toMatchObject({
      about: { book: 'LEV' },
      checks: [],
    });
  });

  it('asks for the book only when nothing on the page says where it belongs', () => {
    const asked = (md: string, refs: Ref[] = []) =>
      compose([page(md, refs)]).checks.map((c) => c.kind);
    expect(asked('Joh 3,16')).toEqual([]);
    // A verse it asks about has a book too
    expect(asked('I Joh 3,16 siger Jesus det')).toEqual(['verse']);
    // One without: "v. 5" of what?
    expect(asked('Om v. 5', [['v. 5', null]])[0]).toBe('book');
  });

  it('asks for the book first, and never sets it from a guess', () => {
    const note = compose([page('⟦a|b⟧ og c')]);
    expect(note.about).toBeNull();
    expect(note.checks[0]).toEqual({
      id: 'p1-book',
      kind: 'book',
      pageId: 'p1',
      quote: '',
      before: '',
      after: '',
      alternatives: [],
      books: [],
      done: false,
    });
  });

  it('makes headings of the headings on later pages, and of every one it inserts', () => {
    const pages = [
      page('a', [], { heading: 'Et' }),
      page('b', [], { heading: 'To' }),
    ];
    expect(compose(pages).markdown).toBe('a\n\n## To\n\nb');
    const inserted = compose(pages, { target: 'insert', place: LEV14 });
    expect(inserted).toMatchObject({
      title: 'Et',
      markdown: '## Et\n\na\n\n## To\n\nb',
      about: null,
      checks: [],
    });
  });

  it('does not repeat a heading the reader repeated', () => {
    expect(
      compose([page('# Søndag\n\na', [], { heading: 'Søndag' })]).markdown,
    ).toBe('a');
  });

  it('cuts a very long title', () => {
    expect(
      compose([page('a', [], { heading: 'x'.repeat(300) })]).title,
    ).toHaveLength(200);
  });

  it('says which page made it too long', () => {
    const long = page('a'.repeat(60_000));
    expect(
      composeNote({
        pages: [
          { id: 'p1', page: long },
          { id: 'p2', page: long },
        ],
        target: 'new',
        place: null,
        locale: 'da',
        reading: null,
      }),
    ).toEqual({ ok: false, tooLongAt: 'p2' });
  });

  it('collects what was left out', () => {
    const a = page('a', [], { left_out: ['drawing'] });
    const b = page('b', [], { left_out: ['drawing', 'printed_text'] });
    expect(compose([a, b]).leftOut).toEqual(['drawing', 'printed_text']);
  });
});

describe('the samples', () => {
  /** What each sample becomes, kept in a file so that the text can be opened in
   * the editor, which should change nothing in it. */
  it('become these notes', async () => {
    const notes = Object.fromEntries(
      Object.entries(FIXTURES).flatMap(([name, fixture]) =>
        fixture &&
        'pages' in fixture &&
        !['blank', 'unreadable', 'not-notes', 'slow'].includes(name)
          ? [[name, compose(fixture.pages)]]
          : [],
      ),
    );
    for (const { markdown, checks, linked } of Object.values(notes)) {
      expect(refsInMarkdown(markdown).length).toBeLessThanOrEqual(linked);
      for (const c of checks) {
        if (c.suggestion)
          expect(parseScriptureHref(c.suggestion.href)).not.toBeNull();
      }
    }
    await expect(`${JSON.stringify(notes, null, 2)}\n`).toMatchFileSnapshot(
      join(__dirname, 'fixtures/composed.json'),
    );
  });
});
