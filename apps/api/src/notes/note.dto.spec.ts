import 'reflect-metadata';
import { ValidationPipe, type Type } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { CreateNoteDto, UpdateNoteDto } from './note.dto';

/** As main.ts configures it. */
const pipe = new ValidationPipe({ whitelist: true, transform: true });
const parse = (metatype: Type, body: unknown) =>
  pipe.transform(body, { type: 'body', metatype });

describe.each([
  ['create', CreateNoteDto],
  ['update', UpdateNoteDto],
])('About in a %s body', (_, Dto) => {
  it.each([
    [{ book: 'LEV' }],
    [{ book: 'LEV', chapter: 27, scheme: 'eng' }],
    // Danish Bibles have a Joel 4
    [{ book: 'JOL', chapter: 4, scheme: 'org' }],
    [null],
  ])('accepts %j', async (about) => {
    expect(await parse(Dto, { about })).toMatchObject({ about });
  });

  it('may be left out', async () => {
    expect(
      ((await parse(Dto, { title: 'x' })) as CreateNoteDto).about,
    ).toBeUndefined();
  });

  it.each([
    ['LEV'],
    [[]],
    [{}],
    [{ book: 'Leviticus' }],
    [{ book: 3 }],
    [{ chapter: 3, scheme: 'eng' }],
    [{ book: 'LEV', chapter: 14 }],
    [{ book: 'LEV', scheme: 'eng' }],
    [{ book: 'LEV', chapter: 14, scheme: 'dan' }],
    [{ book: 'LEV', chapter: 28, scheme: 'eng' }],
    [{ book: 'LEV', chapter: 0, scheme: 'eng' }],
    [{ book: 'LEV', chapter: 1.5, scheme: 'eng' }],
    [{ book: 'LEV', chapter: '14', scheme: 'eng' }],
    [{ book: 'JOL', chapter: 4, scheme: 'eng' }],
  ])('refuses %j', async (about) => {
    await expect(parse(Dto, { about })).rejects.toMatchObject({ status: 400 });
  });
});
