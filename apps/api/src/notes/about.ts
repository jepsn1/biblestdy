import { ValidateBy, type ValidationOptions } from 'class-validator';
import { getBook, type NoteAbout } from '@biblestdy/shared';
import { chapterLimit, type Scheme } from '@biblestdy/shared/versification';

/** A note's About as stored; all null = not chosen. */
export interface AboutColumns {
  aboutBook: string | null;
  aboutChapter: number | null;
  aboutScheme: Scheme | null;
}

export function aboutColumns(about: NoteAbout | null): AboutColumns {
  return {
    aboutBook: about?.book ?? null,
    aboutChapter: about?.chapter ?? null,
    aboutScheme: about?.scheme ?? null,
  };
}

export function aboutOf(row: AboutColumns): NoteAbout | null {
  const { aboutBook: book, aboutChapter: chapter, aboutScheme: scheme } = row;
  if (book === null) return null;
  return chapter !== null && scheme !== null
    ? { book, chapter, scheme }
    : { book };
}

/** Whether a value from the wire is an About: a known book, or one with a
 * chapter it has in the numbering named beside it. */
export function isNoteAbout(value: unknown): value is NoteAbout {
  if (typeof value !== 'object' || value === null) return false;
  const { book, chapter, scheme } = value as Record<string, unknown>;
  if (typeof book !== 'string' || !getBook(book)) return false;
  if (chapter === undefined && scheme === undefined) return true;
  return (
    (scheme === 'eng' || scheme === 'org') &&
    typeof chapter === 'number' &&
    Number.isInteger(chapter) &&
    chapter >= 1 &&
    chapter <= chapterLimit(book, scheme)
  );
}

/** DTO rule for a NoteAbout field; put IsOptional beside it to accept null. */
export function IsNoteAbout(options?: ValidationOptions): PropertyDecorator {
  return ValidateBy(
    {
      name: 'isNoteAbout',
      validator: {
        validate: isNoteAbout,
        defaultMessage: (args) =>
          `${args?.property ?? 'about'} must be a book, or a book with a chapter it has and that chapter's scheme`,
      },
    },
    options,
  );
}
