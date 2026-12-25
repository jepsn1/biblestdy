import { describe, expect, it } from 'vitest'
import { aboutChapterOf, sameAbout } from './note-about.js'

describe('aboutChapterOf', () => {
  it('leaves the chapter out of a book that has one', () => {
    expect(aboutChapterOf('LEV', 14, 'org')).toEqual({ book: 'LEV', chapter: 14, scheme: 'org' })
    for (const book of ['OBA', 'PHM', '2JN', '3JN', 'JUD']) expect(aboutChapterOf(book, 1, 'org')).toEqual({ book })
  })
})

describe('sameAbout', () => {
  it('compares book, chapter and numbering', () => {
    expect(sameAbout({ book: 'LEV' }, { book: 'LEV' })).toBe(true)
    expect(sameAbout({ book: 'LEV' }, { book: 'LEV', chapter: 14, scheme: 'eng' })).toBe(false)
    expect(sameAbout({ book: 'JOL', chapter: 3, scheme: 'eng' }, { book: 'JOL', chapter: 3, scheme: 'org' })).toBe(false)
  })
  it('not chosen equals only not chosen', () => {
    expect(sameAbout(null, null)).toBe(true)
    expect(sameAbout(null, { book: 'LEV' })).toBe(false)
  })
})
