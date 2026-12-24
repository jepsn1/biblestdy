import { describe, expect, it } from 'vitest'
import { sameAbout } from './note-about.js'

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
