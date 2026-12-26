import { describe, expect, it } from 'vitest'
import type { NoteAnchor, NoteRef } from './anchor.js'
import type { NoteAbout } from './note-about.js'
import { countUnder, groupForBook, groupForChapter, homeChapter, sectionFor, shelvesOf, spansIn, type PlacedNote } from './note-place.js'
import { parseScriptureHref } from './scripture-href.js'

const abbrOf = (id: string) => id.toUpperCase()

interface TestNote extends PlacedNote {
  id: string
}
/** A note citing `refs` (stored, English numbers: "LEV.14.5") with anchors in
 * a translation's own ("bph MAL 3 23"). */
function note(id: string, about: NoteAbout | null, refs: string[] = [], anchors: string[] = []): TestNote {
  return {
    id,
    about,
    refs: refs.map((r, i): NoteRef => ({ ...parseScriptureHref(`bible:${r}`)!, id: `r${i}`, origin: 'inline', position: i })),
    anchors: anchors.map((a, i): NoteAnchor => {
      const [translationId, book, chapter, verse] = a.split(' ')
      const v = Number(verse)
      return { id: `a${i}`, translationId, book, chapter: Number(chapter), startVerse: v, startWord: 0, endVerse: v, endWord: 1 }
    }),
  }
}
const eng = (book: string, chapter: number): NoteAbout => ({ book, chapter, scheme: 'eng' })
const org = (book: string, chapter: number): NoteAbout => ({ book, chapter, scheme: 'org' })
const at = (book: string, chapter: number, abbr = 'NIV') => ({ book, chapter, abbr })
const ids = (notes: TestNote[]) => notes.map((n) => n.id)

describe('shelvesOf', () => {
  it('every book it cites and the one it was put under', () => {
    expect(shelvesOf(note('n', { book: 'HEB' }, ['LEV.14.5']))).toEqual(['LEV', 'HEB'])
    // “On love”, begun at John 3:16 and citing Romans 5:8
    expect(shelvesOf(note('n', null, ['JHN.3.16', 'ROM.5.8']))).toEqual(['JHN', 'ROM'])
    expect(shelvesOf(note('n', { book: 'ROM' }, ['ROM.5.8']))).toEqual(['ROM'])
  })
  it('each once, in Bible order', () => {
    expect(shelvesOf(note('n', null, ['HEB.9.7', 'LEV.14.5', 'LEV.16'], ['web GEN 1 1']))).toEqual(['GEN', 'LEV', 'HEB'])
  })
  it('none', () => expect(shelvesOf(note('n', null))).toEqual([]))
})

describe('spansIn', () => {
  const spans = (n: PlacedNote, place: ReturnType<typeof at>) => spansIn(n, place, abbrOf).map((x) => [x.start, x.end])
  const ALL = [0, 0]
  it('the verses it cites in the chapter, first first', () => {
    expect(spans(note('n', null, ['ROM.8.28', 'ROM.8.1-4', 'ROM.5.8']), at('ROM', 8))).toEqual([[1, 4], [28, 28]])
    expect(spans(note('n', null, ['ROM.5.8']), at('ROM', 8))).toEqual([])
  })
  it('the whole chapter: cited as one, or stored with the note', () => {
    expect(spans(note('n', null, ['ROM.8', 'ROM.8.3']), at('ROM', 8))).toEqual([ALL, [3, 3]])
    expect(spans(note('n', eng('ROM', 8)), at('ROM', 8))).toEqual([ALL])
    expect(spans(note('n', { book: 'ROM' }), at('ROM', 8))).toEqual([])
  })
  it('a passage across chapters has its part in each', () => {
    const n = note('n', null, ['ROM.8.28-9.5'])
    expect(spans(n, at('ROM', 8))).toEqual([[28, Infinity]])
    expect(spans(n, at('ROM', 9))).toEqual([[1, 5]])
  })
  it("in the reading translation's numbers: English Mal 4:5 is Danish 3,23, and back", () => {
    expect(spans(note('n', null, ['MAL.4.5']), at('MAL', 3, 'BPH'))).toEqual([[23, 23]])
    expect(spans(note('n', null, [], ['bph MAL 3 23']), at('MAL', 4, 'WEB'))).toEqual([[5, 5]])
  })
  it('put under a book of one chapter: on that chapter', () => {
    expect(spans(note('n', { book: 'JUD' }), at('JUD', 1))).toEqual([ALL])
  })
})

describe('sectionFor', () => {
  const section = (n: PlacedNote, place: ReturnType<typeof at>) => sectionFor(n, place, abbrOf)

  it('no About: by what it cites', () => {
    const n = note('n', null, ['LEV.14.5', 'HEB.9.7'])
    expect(section(n, at('LEV', 14))).toBe('chapter')
    expect(section(n, at('LEV', 15))).toBe('rest')
    expect(section(n, at('HEB', 9))).toBe('chapter')
    expect(section(n, at('GEN', 1))).toBeNull()
  })

  it('put under Hebrews, citing Leviticus: at home in both', () => {
    const n = note('n', eng('HEB', 9), ['LEV.14.5'])
    expect(section(n, at('LEV', 14))).toBe('chapter')
    expect(section(n, at('LEV', 1))).toBe('rest')
    expect(section(n, at('HEB', 9))).toBe('chapter')
    expect(section(n, at('HEB', 1))).toBe('rest')
  })

  it('put under a book: where it cites it, else the book itself', () => {
    const n = note('n', { book: 'LEV' }, ['LEV.14.5'])
    expect(section(n, at('LEV', 14))).toBe('chapter')
    expect(section(n, at('LEV', 15))).toBe('rest')
    expect(section(note('n', { book: 'LEV' }, ['HEB.9.7']), at('LEV', 15))).toBe('book')
  })

  it('Malachi 3 and 4', () => {
    const danish = note('n', org('MAL', 3))
    expect(section(danish, at('MAL', 3, 'BPH'))).toBe('chapter')
    // Hebrew Malachi 3 is English 3 and 4
    expect(section(danish, at('MAL', 3))).toBe('chapter')
    expect(section(danish, at('MAL', 4))).toBe('chapter')
    expect(section(danish, at('MAL', 2))).toBe('rest')
    expect(section(note('n', eng('MAL', 4)), at('MAL', 3, 'BPH'))).toBe('chapter')
    expect(section(note('n', null, ['MAL.4.5']), at('MAL', 3, 'BPH'))).toBe('chapter')
    expect(section(note('n', null, [], ['bph MAL 3 23']), at('MAL', 4))).toBe('chapter')
    expect(section(note('n', null, [], ['bph MAL 3 23']), at('MAL', 3))).toBe('rest')
  })

  it('Joel', () => {
    expect(section(note('n', org('JOL', 3)), at('JOL', 2))).toBe('chapter')
    expect(section(note('n', org('JOL', 3)), at('JOL', 3))).toBe('rest')
    expect(section(note('n', org('JOL', 4)), at('JOL', 3))).toBe('chapter')
    expect(section(note('n', eng('JOL', 3)), at('JOL', 4, 'BPH'))).toBe('chapter')
    expect(section(note('n', eng('JOL', 3)), at('JOL', 3, 'BPH'))).toBe('rest')
  })

  it('Leviticus 5–6: English 6,1–7 is Hebrew 5,20–26', () => {
    expect(section(note('n', null, ['LEV.6.2']), at('LEV', 5, 'BPH'))).toBe('chapter')
    expect(section(note('n', null, ['LEV.6.2']), at('LEV', 6, 'BPH'))).toBe('rest')
    expect(section(note('n', eng('LEV', 6)), at('LEV', 5, 'BPH'))).toBe('chapter')
    expect(section(note('n', eng('LEV', 6)), at('LEV', 6, 'BPH'))).toBe('chapter')
  })

  it('a psalm title without an English verse stays with its psalm', () => {
    const n = note('n', null, [], ['bph PSA 51 1'])
    expect(section(n, at('PSA', 51))).toBe('chapter')
    expect(section(n, at('PSA', 52))).toBe('rest')
    expect(section(note('n', org('PSA', 51)), at('PSA', 51))).toBe('chapter')
  })

  it('one moved verse doesn’t pull a chapter along (WEB prints Rom 16,25–27 in 14)', () => {
    expect(section(note('n', eng('ROM', 16)), at('ROM', 14, 'WEB'))).toBe('rest')
    expect(section(note('n', null, ['ROM.16.25']), at('ROM', 14, 'WEB'))).toBe('chapter')
  })
})

describe('homeChapter', () => {
  const home = (n: PlacedNote, book: string, abbr = 'NIV') => homeChapter(n, book, abbr, abbrOf)
  it('the stored chapter, else the earliest cited', () => {
    expect(home(note('n', eng('LEV', 16), ['LEV.14.5']), 'LEV')).toBe(16)
    expect(home(note('n', null, ['LEV.16.1', 'LEV.14.5']), 'LEV')).toBe(14)
    expect(home(note('n', { book: 'LEV' }, ['LEV.14.5']), 'LEV')).toBe(14)
    expect(home(note('n', { book: 'LEV' }, ['HEB.9.7']), 'LEV')).toBeNull()
  })
  it('in the reading translation’s numbers', () => {
    expect(home(note('n', eng('MAL', 4)), 'MAL', 'BPH')).toBe(3)
    expect(home(note('n', org('JOL', 4)), 'JOL')).toBe(3)
    expect(home(note('n', org('JOL', 3)), 'JOL')).toBe(2)
    expect(home(note('n', null, ['MAL.4.5']), 'MAL', 'BPH')).toBe(3)
    expect(home(note('n', eng('LEV', 6)), 'LEV', 'BPH')).toBe(6)
  })
})

describe('groups and counts', () => {
  const notes = [
    note('late', null, ['LEV.19.18']),
    note('heb', eng('HEB', 9), ['LEV.16.1']),
    note('whole', { book: 'LEV' }),
    note('verse9', null, ['LEV.4.9']),
    note('about4', eng('LEV', 4), ['LEV.27.1']),
    note('here', null, ['LEV.14.5', 'GEN.1.1']),
    note('heb-here', { book: 'HEB' }, ['LEV.14.4']),
    note('other', null, ['GEN.1.1']),
    note('loose', null),
  ]

  it('beside the reader: each once, the rest by first place', () => {
    const g = groupForChapter(notes, at('LEV', 14), abbrOf)
    expect(ids(g.chapter)).toEqual(['here', 'heb-here'])
    expect(ids(g.book)).toEqual(['whole'])
    expect(ids(g.rest)).toEqual(['about4', 'verse9', 'heb', 'late'])
  })

  it('on the book’s page: the book, its chapters, and nothing twice', () => {
    const g = groupForBook(notes, 'LEV', 'NIV', abbrOf)
    expect(ids(g.book)).toEqual(['whole'])
    expect(g.chapters.map((c) => [c.chapter, ids(c.notes)])).toEqual([
      [4, ['verse9', 'about4']],
      [14, ['here', 'heb-here']],
      [16, ['heb']],
      [19, ['late']],
    ])
  })

  it('counts what stands under a book', () => {
    expect(countUnder(notes, 'LEV')).toBe(7)
    expect(countUnder(notes, 'GEN')).toBe(2)
    expect(countUnder(notes, 'REV')).toBe(0)
  })
})

describe('a book of one chapter', () => {
  const notes = [note('whole', { book: 'JUD' }), note('one', eng('JUD', 1)), note('cites', null, ['JUD.1.5'])]
  it('is one group on its page', () => {
    const groups = groupForBook(notes, 'JUD', 'BPH', abbrOf)
    expect(ids(groups.book)).toEqual(['whole', 'one', 'cites'])
    expect(groups.chapters).toEqual([])
  })
  it('and beside the reader', () => {
    expect(ids(groupForChapter(notes, at('JUD', 1), abbrOf).chapter)).toEqual(['whole', 'one', 'cites'])
  })
})
