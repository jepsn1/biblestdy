import { describe, expect, it } from 'vitest'
import type { Reference } from './reference.js'
import { formatScriptureHref, refsInMarkdown, scriptureLinkMarkdown, scriptureLinks, type ScriptureRef } from './scripture-href.js'
import { findReferences, parseReading, type FindOptions } from './reference-finder.js'
import { canonicalRef } from './versification.js'

const DA: FindOptions = { locale: 'da', numbering: 'BPH', context: null }
const EN: FindOptions = { locale: 'en', numbering: 'NIV', context: null }
const LEV14: Reference = { book: 'LEV', chapter: 14 }

/** "LEV 14:3-5", in the page's numbering (no English chapter counts). */
function spell(r: ScriptureRef): string {
  let s = `${r.book} ${r.chapter}`
  if (r.verse !== undefined) s += `:${r.verse}`
  if (r.endVerse !== undefined) s += `-${r.endChapter ? `${r.endChapter}:` : ''}${r.endVerse}`
  return s
}

/** Each find as "written = REF", with "?" when out of bounds and any doubt. */
function find(text: string, options: FindOptions): string[] {
  const { matches } = findReferences(text, options)
  for (const m of matches) expect(text.slice(m.start, m.end)).toBe(m.written)
  return matches.map((m) => `${m.written} = ${spell(m.ref)}${m.inBounds ? '' : '?'}${m.doubt ? ` (${m.doubt})` : ''}`)
}

type Row = [text: string, ...found: string[]]
const table = (name: string, options: FindOptions, rows: Row[]) =>
  describe(name, () => {
    for (const [text, ...found] of rows) it(JSON.stringify(text), () => expect(find(text, options)).toEqual(found))
  })

table('Danish, book and numbers', DA, [
  ['3 Mos 14,3', '3 Mos 14,3 = LEV 14:3'],
  ['3 Mos 14.3', '3 Mos 14.3 = LEV 14:3'],
  ['3 Mos 14:3', '3 Mos 14:3 = LEV 14:3'],
  ['3. Mos. 14, 3', '3. Mos. 14, 3 = LEV 14:3'],
  ['3.Mos.14,3', '3.Mos.14,3 = LEV 14:3'],
  ['3\\. Mosebog 14,3', '3\\. Mosebog 14,3 = LEV 14:3'],
  ['Tredje Mosebog 14', 'Tredje Mosebog 14 = LEV 14'],
  ['3 mos 14,3', '3 mos 14,3 = LEV 14:3'],
  ['Joh3,16', 'Joh3,16 = JHN 3:16'],
  ['3 Mos 14,3-5', '3 Mos 14,3-5 = LEV 14:3-5'],
  ['3 Mos 14,3 – 5.', '3 Mos 14,3 – 5 = LEV 14:3-5'],
  ['3 Mos 14,3 til 5', '3 Mos 14,3 til 5 = LEV 14:3-5'],
  ['3 Mos 14,3.5', '3 Mos 14,3 = LEV 14:3', '5 = LEV 14:5'],
  ['3 Mos 14.3.5', '3 Mos 14.3 = LEV 14:3', '5 = LEV 14:5'],
  ['3 Mos 14,3 og 5', '3 Mos 14,3 = LEV 14:3', '5 = LEV 14:5'],
  ['3 Mos 14,3, 5 og 7-9', '3 Mos 14,3 = LEV 14:3', '5 = LEV 14:5', '7-9 = LEV 14:7-9'],
  ['3 Mos 14,3f', '3 Mos 14,3f = LEV 14:3-4'],
  ['3 Mos 14,3 f.', '3 Mos 14,3 f = LEV 14:3-4'],
  ['3 Mos 14,3ff', '3 Mos 14,3ff = LEV 14:3'],
  ['3 Mos 14,3 f.eks. fuglen', '3 Mos 14,3 = LEV 14:3'],
  ['3 Mos 14,5b-6a', '3 Mos 14,5b-6a = LEV 14:5-6'],
  ['3 Mos 14', '3 Mos 14 = LEV 14'],
  ['3 Mos 14-15', '3 Mos 14 = LEV 14', '15 = LEV 15'],
  ['3 Mos 14 og 15', '3 Mos 14 = LEV 14', '15 = LEV 15'],
  ['3 Mos 14 og 15 handler om renselse', '3 Mos 14 = LEV 14', '15 = LEV 15'],
  ['3 Mos 14,54-15,3', '3 Mos 14,54-15,3 = LEV 14:54-15:3'],
  ['3 Mos 14,3-5,7', '3 Mos 14,3-5 = LEV 14:3-5', '7 = LEV 14:7'],
  ['Joh 3,16-18,20', 'Joh 3,16-18 = JHN 3:16-18', '20 = JHN 3:20'],
  ['Joh 3,16; 4,2', 'Joh 3,16 = JHN 3:16', '4,2 = JHN 4:2'],
  ['Joh 3,16 og 4,2', 'Joh 3,16 = JHN 3:16', '4,2 = JHN 4:2'],
  ['3 Mos kap. 14 v. 5', '3 Mos kap. 14 v. 5 = LEV 14:5'],
  ['3 Mosebog, kapitel 14, vers 5-7', '3 Mosebog, kapitel 14, vers 5-7 = LEV 14:5-7'],
  ['Sl 23', 'Sl 23 = PSA 23'],
  ['salme 23,1', 'salme 23,1 = PSA 23:1'],
  ['Es 53,5', 'Es 53,5 = ISA 53:5'],
  ['Ap.G. 2,42', 'Ap.G. 2,42 = ACT 2:42'],
  ['Åb 3,20 og Aab 4,1', 'Åb 3,20 = REV 3:20', 'Aab 4,1 = REV 4:1'],
  ['Høj 2,1', 'Høj 2,1 = SNG 2:1'],
  ['Ordspr 3,5', 'Ordspr 3,5 = PRO 3:5'],
  ['1 Johannes 4,8', '1 Johannes 4,8 = 1JN 4:8'],
  ['Ps 23,1', 'Ps 23,1 = PSA 23:1'],
  ['Hebrews 9:22', 'Hebrews 9:22 = HEB 9:22'],
  ['Joh 1,1 og 1 Mos 1,1', 'Joh 1,1 = JHN 1:1', '1 Mos 1,1 = GEN 1:1'],
  ['Rom 8, 1 Kor 13', 'Rom 8 = ROM 8', '1 Kor 13 = 1CO 13'],
  ['Rom 8,3.5 Mos 3,2', 'Rom 8,3 = ROM 8:3', '5 Mos 3,2 = DEU 3:2'],
  ['<u>3 Mos 14,5</u> og **Hebr 9,7**', '3 Mos 14,5 = LEV 14:5', 'Hebr 9,7 = HEB 9:7'],
])

table('roman numerals', DA, [
  ['II Kor 5,17', 'II Kor 5,17 = 2CO 5:17'],
  ['Sl XXIII', 'Sl XXIII = PSA 23'],
  ['Joh III, 16', 'Joh III, 16 = JHN 3:16'],
  ['Joh IIII, 16'],
  ['III. Mos. XIV, 5', 'III. Mos. XIV, 5 = LEV 14:5'],
])

table('a roman number stands apart from its name', EN, [
  ['Isa 1:18', 'Isa 1:18 = ISA 1:18'],
  ['Isa. 6:1', 'Isa. 6:1 = ISA 6:1'],
  ['ISA 53:5', 'ISA 53:5 = ISA 53:5'],
  ['Isa 53', 'Isa 53 = ISA 53'],
  ['I Sam 3:1', 'I Sam 3:1 = 1SA 3:1'],
  ['I. Sam 3:1', 'I. Sam 3:1 = 1SA 3:1'],
  ['II Sam. 7:12', 'II Sam. 7:12 = 2SA 7:12'],
  ['1Sam 3:1', '1Sam 3:1 = 1SA 3:1'],
  ['I John 4:8', 'I John 4:8 = 1JN 4:8'],
])

table('Danish "I" is also "in"', DA, [
  ['I Joh 3,16 siger Jesus det', 'I Joh 3,16 = 1JN 3:16 (number)'],
  ['I Johannes 3', 'I Johannes 3 = 1JN 3 (number)'],
  ['I Johannes 3 møder vi Nikodemus', 'I Johannes 3 = 1JN 3 (number)'],
  ['I. Joh 3,16', 'I. Joh 3,16 = 1JN 3:16'],
  ['1Joh 3,16', '1Joh 3,16 = 1JN 3:16'],
  ['I Kor 13,4', 'I Kor 13,4 = 1CO 13:4'],
  ['I Sam 3,1', 'I Sam 3,1 = 1SA 3:1'],
  ['II Joh 6', 'II Joh 6 = 2JN 1:6'],
])

table('a number that counts the next word', { ...DA, context: LEV14 }, [
  ['Jonas 3 dage i fisken', 'Jonas 3 = JON 3 (count)'],
  ['Judas 3 gange', 'Judas 3 = JUD 1:3 (count)'],
  ['Johannes 12 år', 'Johannes 12 = JHN 12 (count)'],
  ['Markus 5 år', 'Markus 5 = MRK 5 (count)'],
  ['Ester 3 dage faste', 'Ester 3 = EST 3 (count)'],
  ['Tit 3 gange om dagen', 'Tit 3 = TIT 3 (count)'],
  ['Luk 3 vinduer', 'Luk 3 = LUK 3 (count)'],
  // It isn't where the page is
  ['Jonas 3 dage. v. 5', 'Jonas 3 = JON 3 (count)', 'v. 5 = LEV 14:5'],
  // Nothing to count here
  ['Jonas 3 og 4', 'Jonas 3 = JON 3', '4 = JON 4'],
  ['Jonas 3 siger', 'Jonas 3 = JON 3'],
  ['Jonas 3,4 dage', 'Jonas 3,4 = JON 3:4'],
  ['Judas v. 3 dage', 'Judas v. 3 = JUD 1:3'],
  ['Jonas kap. 3 beskriver', 'Jonas kap. 3 = JON 3'],
  ['1 Kor 13 beskriver', '1 Kor 13 = 1CO 13'],
])

table('and in English', EN, [
  ['Daniel 10 days of testing', 'Daniel 10 = DAN 10 (count)'],
  ['James 3 times', 'James 3 = JAS 3 (count)'],
])

table('short names people write', { ...DA, context: LEV14 }, [
  ['Joh ev 3,16', 'Joh ev 3,16 = JHN 3:16'],
  ['Johs. ev. 3,16', 'Johs. ev. 3,16 = JHN 3:16'],
  ['Hagg 2,4', 'Hagg 2,4 = HAG 2:4'],
  ['1 Pt 2,9', '1 Pt 2,9 = 1PE 2:9'],
  ['2 Pt 1,4', '2 Pt 1,4 = 2PE 1:4'],
  ['Josvas Bog 1,9', 'Josvas Bog 1,9 = JOS 1:9'],
  ['verset 5', 'verset 5 = LEV 14:5'],
])

table('and in English', EN, [
  ['2 Chron. 7:14', '2 Chron. 7:14 = 2CH 7:14'],
  ['1 Chron 16:11', '1 Chron 16:11 = 1CH 16:11'],
  ['1 Thes 5:17', '1 Thes 5:17 = 1TH 5:17'],
  ['2 Thes 3:3', '2 Thes 3:3 = 2TH 3:3'],
  ['Eccles 3:1', 'Eccles 3:1 = ECC 3:1'],
  ['1 Pt 2:9', '1 Pt 2:9 = 1PE 2:9'],
])

table('one-chapter books', DA, [
  ['Jud 5', 'Jud 5 = JUD 1:5'],
  ['Jud 1', 'Jud 1 = JUD 1'],
  ['Jud v. 5', 'Jud v. 5 = JUD 1:5'],
  ['Jud 1,5', 'Jud 1,5 = JUD 1:5'],
  ['Filemon 10-12', 'Filemon 10-12 = PHM 1:10-12'],
  ['Filem 3 og 5', 'Filem 3 = PHM 1:3', '5 = PHM 1:5'],
  ['2 Joh 6', '2 Joh 6 = 2JN 1:6'],
])

table('English', EN, [
  ['John 3:16', 'John 3:16 = JHN 3:16'],
  ['1 Jn 4:8', '1 Jn 4:8 = 1JN 4:8'],
  ['First John 4:8', 'First John 4:8 = 1JN 4:8'],
  ['John 3:16, 18, 20', 'John 3:16 = JHN 3:16', '18 = JHN 3:18', '20 = JHN 3:20'],
  ['John 3:16-18,20', 'John 3:16-18 = JHN 3:16-18', '20 = JHN 3:20'],
  ['Romans 8:28-9:5', 'Romans 8:28-9:5 = ROM 8:28-9:5'],
  ['Rom 8:28; 9:5', 'Rom 8:28 = ROM 8:28', '9:5 = ROM 9:5'],
  ['Leviticus chapter 14 verse 5', 'Leviticus chapter 14 verse 5 = LEV 14:5'],
  ['Song of Solomon 2:1', 'Song of Solomon 2:1 = SNG 2:1'],
  ['1 Cor 13:4 to 7', '1 Cor 13:4 to 7 = 1CO 13:4-7'],
  ['Mark IV:3', 'Mark IV:3 = MRK 4:3'],
])

describe('the page’s own numbering', () => {
  it('Danish Joel 4 and Malachi 3,19–24 exist and convert', () => {
    const { matches } = findReferences('Joel 4,1 og Mal 3,19-24, Mal 3,23', DA)
    expect(matches.map((m) => [spell(m.ref), m.inBounds])).toEqual([
      ['JOL 4:1', true],
      ['MAL 3:19-24', true],
      ['MAL 3:23', true],
    ])
    expect(matches.map((m) => formatScriptureHref(canonicalRef(m.ref, 'BPH')!))).toEqual([
      'bible:JOL.3.1',
      'bible:MAL.4.1-6',
      'bible:MAL.4.5',
    ])
  })

  it('and don’t in an English Bible, which has Malachi 4', () => {
    expect(find('Joel 4:1, Mal 3:19, Mal 4:5', EN)).toEqual(['Joel 4:1 = JOL 4:1?', 'Mal 3:19 = MAL 3:19?', 'Mal 4:5 = MAL 4:5'])
    expect(find('Mal 4,5', DA)).toEqual(['Mal 4,5 = MAL 4:5?'])
  })

  it('says what is out of bounds instead of hiding it', () => {
    expect(find('3 Mos 14,99', DA)).toEqual(['3 Mos 14,99 = LEV 14:99?'])
    expect(find('3 Mos 14,56-70', DA)).toEqual(['3 Mos 14,56-70 = LEV 14:56-70?'])
    expect(find('3 Mos 28', DA)).toEqual(['3 Mos 28 = LEV 28?'])
  })
})

table('not references', { ...DA, context: LEV14 }, [
  ['Vi mødes kl. 14.30 på side 14'],
  ['1.2.2026'],
  ['Markus 1.2.2026'],
  ['Johannes 1998'],
  ['3 mos'],
  ['3 Mosebog'],
  ['Johannes og Markus sagde 3 ting'],
  ['1,5 liter vin (1,5 liter)'],
  ['hos 3 mennesker, dom 5, da 12 kom, Da 12 kom'],
  ['Rom 8 og 12 disciple', 'Rom 8 = ROM 8'],
  ['Joh 3,16, 18 disciple', 'Joh 3,16 = JHN 3:16'],
  ['`3 Mos 14,3`'],
  ['```\n3 Mos 14,3\n```\nHebr 9,7', 'Hebr 9,7 = HEB 9:7'],
  ['[3 Mos 14,3](bible:LEV.14.3) [x](https://a.b/v5)'],
  ['https://example.com/joh/3,16'],
  ['v2x og v.'],
])

table('not references in English', { ...EN, context: LEV14 }, [
  ['I am 5 and it is 3 to 4'],
  ['in 3 mos 14 people'],
  ['Mark I said so'],
  ['the 3rd act 2'],
])

table('context', { ...DA, context: LEV14 }, [
  ['v. 5', 'v. 5 = LEV 14:5'],
  ['v5 og vers 7', 'v5 = LEV 14:5', 'vers 7 = LEV 14:7'],
  ['vv. 3-5', 'vv. 3-5 = LEV 14:3-5'],
  ['v. 3 og 5', 'v. 3 = LEV 14:3', '5 = LEV 14:5'],
  ['v. 3f', 'v. 3f = LEV 14:3-4'],
  ['kap. 15', 'kap. 15 = LEV 15'],
  ['kap. 15 v. 2, senere v. 4', 'kap. 15 v. 2 = LEV 15:2', 'v. 4 = LEV 15:4'],
  ['kap. 14-15', 'kap. 14 = LEV 14', '15 = LEV 15'],
  ['v. 99', 'v. 99 = LEV 14:99?'],
  // A cue, brackets or the start of a line make bare numbers a reference
  ['jf. 14,3.5', '14,3 = LEV 14:3', '5 = LEV 14:5'],
  ['se 14.3', '14.3 = LEV 14:3'],
  ['fuglen (14,5)', '14,5 = LEV 14:5'],
  ['- 14,5: fuglen', '14,5 = LEV 14:5'],
  // Looks elsewhere don't move the page
  ['jf. Hebr 9,22 … v. 5', 'Hebr 9,22 = HEB 9:22', 'v. 5 = LEV 14:5'],
  ['cf. Hebr 9,22. Se også Joh 3,1. v. 5', 'Hebr 9,22 = HEB 9:22', 'Joh 3,1 = JHN 3:1', 'v. 5 = LEV 14:5'],
  ['(Hebr 9,22) v. 5', 'Hebr 9,22 = HEB 9:22', 'v. 5 = LEV 14:5'],
  ['jf. Hebr 9,22; Joh 1,29. Så v. 5', 'Hebr 9,22 = HEB 9:22', 'Joh 1,29 = JHN 1:29', 'v. 5 = LEV 14:5'],
  // …except for what hangs on them
  ['jf. Hebr 9,7 og v. 10', 'Hebr 9,7 = HEB 9:7', 'v. 10 = HEB 9:10'],
  // The main line does
  ['Hebr 9,7 siger. v. 10', 'Hebr 9,7 = HEB 9:7', 'v. 10 = HEB 9:10'],
  // A book named nearby owns the chapter
  ['Hebræerbrevet siger i kap. 9', 'kap. 9 = HEB 9'],
  ['kap. 9 i Hebræerbrevet', 'kap. 9 = HEB 9'],
  ['# 4 Mosebog\nkap. 6', 'kap. 6 = NUM 6'],
])

describe('context', () => {
  it('tells its own from borrowed', () => {
    const { matches } = findReferences('3 Mos 14,3.5 og så v. 7', DA)
    expect(matches.map((m) => m.source)).toEqual(['explicit', 'explicit', 'context'])
  })

  it('finds no verse without a chapter to count from', () => {
    expect(find('v. 5', DA)).toEqual([])
    expect(find('v. 5', { ...DA, context: { book: 'LEV' } })).toEqual([])
    expect(find('kap. 14 v. 5', { ...DA, context: { book: 'LEV' } })).toEqual(['kap. 14 v. 5 = LEV 14:5'])
  })

  it('carries across pages, from the main line only', () => {
    const heading = findReferences('3 Mosebog 14: Renselse', DA)
    expect(heading.context).toEqual(LEV14)
    const one = findReferences('kap. 15 (jf. Hebr 9,7)', { ...DA, context: heading.context })
    expect(one.context).toEqual({ book: 'LEV', chapter: 15 })
    expect(find('v. 2', { ...DA, context: one.context })).toEqual(['v. 2 = LEV 15:2'])
    expect(findReferences('ingen vers', { ...DA, context: LEV14 }).context).toEqual(LEV14)
    expect(findReferences('3 Mosebog', DA).context).toEqual({ book: 'LEV' })
  })
})

describe('numbered lists', () => {
  it('a list number isn’t the book’s', () => {
    expect(find('1. Joh 3,16\n2. Joh 4,2', DA)).toEqual(['Joh 3,16 = JHN 3:16', 'Joh 4,2 = JHN 4:2'])
    expect(find('1. Joh 4,8', DA)).toEqual(['1. Joh 4,8 = 1JN 4:8'])
    expect(find('1. 1 Kor 13\n2. 2 Kor 5,17', DA)).toEqual(['1 Kor 13 = 1CO 13', '2 Kor 5,17 = 2CO 5:17'])
  })
})

describe('links as written', () => {
  it('found, converted and linked, the body still says what the page said', () => {
    const body = 'Mal 3,23 (jf. Joel 4,1.3)'
    let linked = body
    for (const m of findReferences(body, DA).matches.reverse()) {
      const link = scriptureLinkMarkdown(canonicalRef(m.ref, 'BPH')!, m.written, { written: true })!
      linked = linked.slice(0, m.start) + link + linked.slice(m.end)
    }
    expect(linked).toBe(
      '[Mal 3,23](bible:MAL.4.5 "written") (jf. [Joel 4,1](bible:JOL.3.1 "written").[3](bible:JOL.3.3 "written"))',
    )
    expect(scriptureLinks(linked).every((l) => l.written)).toBe(true)
    expect(refsInMarkdown(linked).map((r) => formatScriptureHref(r))).toEqual(['bible:MAL.4.5', 'bible:JOL.3.1', 'bible:JOL.3.3'])
    expect(find(linked, DA)).toEqual([])
  })
})

describe('parseReading', () => {
  const read = (s: string, numbering = 'BPH') => {
    const r = parseReading(s, numbering)
    return r && `${spell(r.ref)}${r.inBounds ? '' : '?'}`
  }
  it('reads the model’s spelling in the page’s numbering', () => {
    expect(read('LEV 14:5')).toBe('LEV 14:5')
    expect(read('LEV 14:3-5')).toBe('LEV 14:3-5')
    expect(read('ROM 8:28-9:5')).toBe('ROM 8:28-9:5')
    expect(read('1CO 13')).toBe('1CO 13')
    expect(read('JHN 3:16-3:18')).toBe('JHN 3:16-18')
    expect(read('JOL 4:1')).toBe('JOL 4:1')
    expect(read('JOL 4:1', 'NIV')).toBe('JOL 4:1?')
    expect(read('JUD 5')).toBe('JUD 1:5')
    expect(read('JUD 5-7')).toBe('JUD 1:5-7')
    expect(read('Leviticus 14:5')).toBe('LEV 14:5')
  })
  it('refuses what is no single reference', () => {
    for (const bad of ['', 'LEV', 'XYZ 1:1', 'LEV 14:5-3', 'LEV 0:1', 'LEV 14-15', 'LEV 14:5, 7', 'v. 5']) expect(read(bad), bad).toBeNull()
  })
})

describe('what stands beside a page', () => {
  const find = (text: string) => findReferences(text, { locale: 'da', numbering: 'BPH', context: null })
  it('marks a look elsewhere', () => {
    const asides = (text: string) => find(text).matches.map((m) => m.aside === true)
    expect(asides('Joh 10 (jf. Sl 23 og Es 40)')).toEqual([false, true, true])
    expect(asides('Joh 10, se også Sl 23. Rom 8')).toEqual([false, true, false])
  })
  it('lists books named without a number, and whether their line holds more', () => {
    expect(find('Romerbrevet\nOm Hebræerbrevet og Joh 3').named).toEqual([
      { start: 0, end: 11, book: 'ROM', alone: true },
      { start: 15, end: 28, book: 'HEB', alone: false },
    ])
  })
})
