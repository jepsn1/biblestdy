import type { BookLocale } from './book-names.js'
import { bookAliases, findBook, getBook, type Book } from './books.js'
import type { Reference } from './reference.js'
import type { ScriptureRef } from './scripture-href.js'
import { numberingOf, schemeChapterCount, verseCount, type Numbering, type NumberingLike } from './versification.js'

/**
 * Finds the Bible references written in a text ("3 Mos 14,3.5", "jf. v. 5")
 * without linking them. Runtime import from
 * '@biblestdy/shared/reference-finder' only: it needs the versification data.
 *
 * It prefers missing a reference to inventing one: a paper note's reader
 * lists the references too, and what only one of them saw becomes a question.
 */
export interface FoundReference {
  /** Character offsets in the markdown. */
  start: number
  end: number
  /** Exactly as written: markdown.slice(start, end). */
  written: string
  /** In the page's own numbering; convert with canonicalRef before linking. */
  ref: ScriptureRef
  /** Names its book itself, or takes book/chapter from what came before. */
  source: 'explicit' | 'context'
  /** The chapter and verses exist in that numbering. */
  inBounds: boolean
  /** Not to be linked on our word alone. 'count': the number seems to count
   * what follows ("Jonas 3 dage"), so it may be no reference at all.
   * 'number': Danish "I Joh 3,16" is 1 John, or "in John". */
  doubt?: 'count' | 'number'
  /** A look elsewhere ("jf. Sl 23", or in brackets), not where the page is. */
  aside?: true
}

/** A book named without a number: "Romerbrevet". */
export interface NamedBook {
  start: number
  end: number
  book: string
  /** All its line holds, as a heading does. */
  alone: boolean
}

export interface FindOptions {
  locale: BookLocale
  numbering: NumberingLike
  /** Where the text starts: the page's heading, or the page before. */
  context: Reference | null
}

// ---- bounds -----------------------------------------------------------------

const numberingFrom = (n: NumberingLike): Numbering => (typeof n === 'string' ? numberingOf(n) : n)

function hasVerse(book: string, chapter: number, verse: number, n: Numbering): boolean {
  return verse >= 1 && verse <= verseCount(book, chapter, n)
}

function hasChapter(book: string, chapter: number, n: Numbering): boolean {
  return chapter >= 1 && chapter <= schemeChapterCount(book, n.scheme)
}

function inBounds(ref: ScriptureRef, n: Numbering): boolean {
  if (!hasChapter(ref.book, ref.chapter, n)) return false
  if (ref.verse === undefined) return true
  if (!hasVerse(ref.book, ref.chapter, ref.verse, n)) return false
  return ref.endVerse === undefined || hasVerse(ref.book, ref.endChapter ?? ref.chapter, ref.endVerse, n)
}

// ---- book names ---------------------------------------------------------------

const words = (s: string) => new Set(s.split(' '))

/** Names that are also ordinary words or people: only with a capital. */
const NEEDS_CAPITAL = words(
  // Danish
  'dom dommer dommerne rom romerne mark markus fil mal dan daniel jak hos est ester job salmer gal kol jud præd høj hoj hoej ' +
    'hag klag ab aab ob hab jon jonas joel amos luk lukas jos ruth rut tit es ez ef am mik mika sef zak åb johannes esa lev ' +
    // English
    'is ho la le re pro act acts song col num numbers ex ep pr ti da ne na ac ec mi mc ml mt hb hg jm ge gn ga ro rm lam nam jam mar luke ' +
    'judges kings romans hebrews mat phil jude proverbs joe je jr dt nu nm nb jb jg ru lu lk mk ps pss esth eze ezra james john mic oba ' +
    'gen titus esther philemon daniel jd php philip amo',
)

/** English two-letter names Danes write too, and no Danish word is. */
const SHORT_ANYWHERE = words('ps mt mk lk jn')

interface Names {
  /** The names, longest first, as a regex alternation. */
  pattern: string
  /** "1 john" / "joel" → book; the page's own language wins clashes. */
  byName: ReadonlyMap<string, { book: Book; own: boolean }>
}

const namesCache = new Map<BookLocale, Names>()

function namesFor(locale: BookLocale): Names {
  const cached = namesCache.get(locale)
  if (cached) return cached
  const byName = new Map<string, { book: Book; own: boolean }>()
  for (const lang of [locale, locale === 'da' ? 'en' : 'da'] as const) {
    const own = lang === locale
    for (const [alias, book] of bookAliases(lang)) {
      const [, digit, rest] = /^(\d?)\s*(.*)$/.exec(alias)!
      // "i samuel": the number is read apart from the name. And the other
      // language's shortest abbreviations are words here ("da", "is", "ti")
      if (/^i+ /.test(rest) || (!own && rest.length < 3 && !SHORT_ANYWHERE.has(rest))) continue
      const name = digit ? `${digit} ${rest}` : rest
      if (!byName.has(name)) byName.set(name, { book, own })
    }
  }
  const rests = new Set([...byName.keys()].map((n) => n.replace(/^\d /, '')))
  const pattern = [...rests]
    .sort((a, b) => b.length - a.length)
    .map((n) => n.replace(/'/g, "['’]").replace(/ /g, '(?:\\.[ \\t]*|[ \\t]+)'))
    .join('|')
  const names = { pattern, byName }
  namesCache.set(locale, names)
  return names
}

const BOOK_NUMBERS: Readonly<Record<string, number>> = {
  første: 1, first: 1, '1st': 1, anden: 2, andet: 2, second: 2, '2nd': 2, tredje: 3, third: 3, '3rd': 3, fjerde: 4, femte: 5,
}
const BOOK_ROMANS: Readonly<Record<string, number>> = { I: 1, II: 2, III: 3, IV: 4, V: 5 }

function bookNumber(written: string): number | null {
  return BOOK_ROMANS[written] ?? BOOK_NUMBERS[written.toLowerCase()] ?? (/^[1-5]$/.test(written) ? Number(written) : null)
}

/** Capital roman numerals up to 150 (the psalms), well-formed only. */
function roman(s: string): number | null {
  if (!/^(?=[CLXVI])C?(?:XC|XL|L?X{0,3})(?:IX|IV|V?I{0,3})$/.test(s)) return null
  const value: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100 }
  return [...s].reduce((sum, c, i) => sum + (value[c] < (value[s[i + 1]] ?? 0) ? -value[c] : value[c]), 0)
}

// ---- reading numbers ----------------------------------------------------------

const CHAPTER_WORD = 'kapitel|kap|chapter|chap|ch'
const VERSE_WORD = 'versene|verses|verset|vers|verse|vv|vs|v'

/** Words after a number that say it wasn't counting something ("Rom 8 og 9
 * handler om" against "Rom 8 og 12 disciple"). */
const NOT_COUNTED =
  /^(?:og|and|eller|or|samt|jf|cf|se|see|er|var|is|are|was|i|in|om|about|på|on|med|with|til|to|fra|from|som|which|der|that|handler|siger|viser|taler|står|says|shows|tells|speaks|kap|v|vers|verse|ff?)(?![\p{L}])/iu

type Item = Pick<FoundReference, 'start' | 'end' | 'ref'>

/** One text being read, asked what stands at a position. */
class Page {
  private readonly book: RegExp
  constructor(
    readonly text: string,
    private readonly names: Names,
    private readonly numbering: Numbering,
    private readonly locale: BookLocale,
  ) {
    // A roman number stands apart from its name: "Isa" isn't 1 Samuel
    this.book = new RegExp(
      `(?<![\\p{L}\\p{N}])(?:(1st|2nd|3rd|[1-5]|(?:I{1,3}|IV|V)(?=[ \\t.\\\\])|første|anden|andet|tredje|fjerde|femte|first|second|third)` +
        `(?:\\\\?\\.[ \\t]*|[ \\t]*))?(${names.pattern})(?!\\p{L})\\.?`,
      'iuy',
    )
  }

  private at(re: RegExp, i: number): RegExpExecArray | null {
    re.lastIndex = i
    return re.exec(this.text)
  }

  /** The book name at `i`. `start` skips a number that isn't the book's. */
  bookAt(i: number): { start: number; end: number; book: Book; own: boolean; name: string; unsure?: boolean } | null {
    const m = this.at(this.book, i)
    if (!m) return null
    const end = i + m[0].length
    const rest = m[2].toLowerCase().replace(/’/g, "'").replace(/[.\s]+/g, ' ')
    const capital = /^\p{Lu}/u.test(m[2])
    const number = m[1] === undefined ? null : bookNumber(m[1])
    const numbered = number === null ? undefined : this.names.byName.get(`${number} ${rest}`)
    if (numbered && !this.isListNumber(i, m[1], rest)) {
      // "I Joh 3,16 siger Jesus": Danish "i" opens a sentence
      const unsure = this.locale === 'da' && /^I[ \t]/.test(m[0]) && this.names.byName.has(rest)
      return { start: i, end, ...numbered, name: `${number} ${rest}`, unsure }
    }
    const plain = this.names.byName.get(rest)
    if (!plain || (NEEDS_CAPITAL.has(rest) && !capital)) return null
    return { start: end - (m[0].length - m[0].lastIndexOf(m[2])), end, ...plain, name: rest }
  }

  /** "1. Joh 3,16" under or over another numbered line is John in a list. */
  private isListNumber(i: number, written: string, rest: string): boolean {
    if (!/^[1-5]$/.test(written) || !this.names.byName.has(rest)) return false
    const lineStart = this.text.lastIndexOf('\n', i - 1) + 1
    if (this.text.slice(lineStart, i).trim() !== '' || !/^\.[ \t]/.test(this.text.slice(i + 1))) return false
    const n = Number(written)
    const above = this.text.slice(0, lineStart).trimEnd().split('\n').pop() ?? ''
    const newline = this.text.indexOf('\n', i)
    const below = newline === -1 ? '' : this.text.slice(newline).trimStart()
    return new RegExp(`^\\s*${n - 1}\\. `).test(above) || below.startsWith(`${n + 1}. `)
  }

  /** A number at `i` that isn't the start of a book name, year or word. */
  private number(i: number): { value: number; end: number } | null {
    const m = this.at(/(\d{1,3})(?!\d)/y, i)
    if (!m || Number(m[1]) === 0) return null
    if (this.bookAt(i)?.start === i) return null
    return { value: Number(m[1]), end: i + m[1].length }
  }

  /** Whether the number ending at `i` seems to count the word after it. */
  counts(i: number): boolean {
    const next = /^[ \t]+(?=\p{Ll})/u.exec(this.text.slice(i, i + 40))
    return next !== null && !NOT_COUNTED.test(this.text.slice(i + next[0].length))
  }

  /** `14,3` / `14:3` written tight, both existing in the book. */
  private chapterVerse(i: number, book: string, colonOnly = false): boolean {
    const c = this.number(i)
    if (!c || !(colonOnly ? /:/ : /[,.:]/).test(this.text[c.end] ?? '')) return false
    const v = this.number(c.end + 1)
    return v !== null && hasVerse(book, c.value, v.value, this.numbering)
  }

  /** The verses at `i` ("3-5", "3.5", "3 og 5", "3ff"), then whatever else
   * hangs on ("; 15,2"). `from` = where the first one's link starts. */
  verses(i: number, from: number, book: string, chapter: number, separator: string): Item[] {
    const out: Item[] = []
    let start = from
    let at = i
    for (;;) {
      const verse = this.number(at)
      if (!verse) break
      const ref: ScriptureRef = { book, chapter, verse: verse.value }
      let end = this.at(/[a-e](?![\p{L}\p{N}])/uy, verse.end) ? verse.end + 1 : verse.end
      const following = this.at(/[ \t]?(ff?)(?!\.?[\p{L}\p{N}])/uy, end)
      if (following) {
        end += following[0].length
        // "ff" has no end to link to: the verse it starts at
        if (following[1] === 'f') ref.endVerse = verse.value + 1
      } else end = this.range(end, ref, separator)
      if (this.at(/[\p{L}\p{N}]/uy, end)) break // "v2x", "3rd"
      out.push({ start, end, ref })

      const last = ref.endVerse ?? ref.verse!
      const joint = this.at(/\.(?=\d)|[ \t]*([;,])?[ \t]*(?:(?:og|and|samt)[ \t]+|[&+][ \t]*)?(?=\d)/uy, end)
      if (!joint || joint[0] === '' || /^[ \t]+$/.test(joint[0])) break
      at = end + joint[0].length
      const tight = joint[0] === ',' || joint[0] === '.'
      if (this.chapterVerse(at, book, tight)) return [...out, ...this.chapters(at, at, book)]
      const next = this.number(at)
      // After ";" a lone number is as likely a chapter
      if (joint[1] === ';' || !next || next.value <= last || !hasVerse(book, ref.endChapter ?? chapter, next.value, this.numbering)) break
      if (ref.endChapter !== undefined) break
      if (/^,[ \t]+$/.test(joint[0]) && this.counts(next.end)) break
      start = at
    }
    return out
  }

  /** Reads a range end after a verse into `ref`; returns where it stops. */
  private range(i: number, ref: ScriptureRef, separator: string): number {
    const dash = this.at(/[ \t]?[-–—][ \t]?|[ \t]+(?:til|to|through)[ \t]+/uy, i)
    const first = dash && this.number(i + dash[0].length)
    if (!first) return i
    const mark = this.text[first.end] ?? ''
    const second = /[,.:]/.test(mark) ? this.number(first.end + 1) : null
    if (second && first.value > ref.chapter && (mark === ':' || mark === separator)) {
      // "3,16-18,20": two verses more, or chapter 18? Only the next chapter
      // is taken for one when it could be read both ways
      const asList =
        mark !== ':' &&
        first.value > ref.verse! &&
        second.value > first.value &&
        hasVerse(ref.book, ref.chapter, second.value, this.numbering)
      if (!asList || first.value === ref.chapter + 1) {
        ref.endChapter = first.value
        ref.endVerse = second.value
        return second.end
      }
    }
    if (first.value <= ref.verse! || (/\s/.test(dash![0]) && this.counts(first.end))) return i
    ref.endVerse = first.value
    return this.at(/[a-e](?![\p{L}\p{N}])/uy, first.end) ? first.end + 1 : first.end
  }

  /** The chapter at `i`, its verses, and further chapters ("14-15"). */
  chapters(i: number, from: number, book: string): Item[] {
    const single = schemeChapterCount(book, this.numbering.scheme) === 1
    const chapter = this.number(i) ?? this.romanChapter(i)
    if (!chapter) return []
    const { value, end } = chapter

    // "14 v. 5", "14, vers 5"
    const named = this.at(new RegExp(`[ \\t]*,?[ \\t]*(?:${VERSE_WORD})\\.?[ \\t]*(?=\\d)`, 'iuy'), end)
    if (named) {
      const found = this.verses(end + named[0].length, from, book, value, ',')
      if (found.length > 0) return found
    }
    // "14,3", "14.3", "14: 3"
    const mark = this.at(/([,.:])(?=\d)|[ \t]?([,:])[ \t](?=\d)/uy, end)
    const verse = mark && this.number(end + mark[0].length)
    if (/^[,.:]\d{4}/.test(this.text.slice(end))) return [] // "Markus 5.2026": a date
    if (mark && verse && !(single && value > 1)) {
      if (/^[./]\d{4}/.test(this.text.slice(verse.end))) return []
      const spaced = mark[0].length > 1
      const nextChapter =
        spaced && verse.value > value && !hasVerse(book, value, verse.value, this.numbering) && hasChapter(book, verse.value, this.numbering)
      if (!nextChapter && !(spaced && this.counts(verse.end))) {
        return this.verses(end + mark[0].length, from, book, value, mark[1] ?? mark[2])
      }
    }
    if (this.at(/[\p{L}\p{N}]/uy, end) && !single) return []

    // "Jud 5", "Filem 1-3": one chapter, so these are verses
    if (single) {
      const found = this.verses(i, from, book, 1, ',')
      const alone = found.length === 1 && found[0].ref.verse === 1 && found[0].ref.endVerse === undefined
      if (!alone) return found
    }
    const out: Item[] = [{ start: from, end, ref: { book, chapter: value } }]
    const joint = this.at(/[ \t]?[-–—][ \t]?|[ \t]*[;,]?[ \t]*(?:(?:og|and|samt|til|through)[ \t]+|[&+][ \t]*)?(?=\d)/uy, end)
    if (!joint || joint[0].trim() === '') return out
    const at = end + joint[0].length
    const next = this.number(at)
    if (!next) return out
    if (this.chapterVerse(at, book)) return [...out, ...this.chapters(at, at, book)]
    const another = next.value > value && hasChapter(book, next.value, this.numbering) && !this.counts(next.end)
    return another ? [...out, ...this.chapters(at, at, book)] : out
  }

  private romanChapter(i: number): { value: number; end: number } | null {
    const m = this.at(/[CLXVI]+(?![\p{L}\p{N}])/uy, i)
    const value = m && roman(m[0])
    if (!m || !value) return null
    const end = i + m[0].length
    // "Mark I …" is a person speaking: one letter needs its verse
    return m[0].length > 1 || this.at(/[,.:][ \t]?\d/uy, end) ? { value, end } : null
  }

  /** The references after a book name ending at `i`; [] = none. */
  afterBook(i: number, from: number, book: Book): Item[] {
    const single = schemeChapterCount(book.id, this.numbering.scheme) === 1
    if (single) {
      const v = this.at(new RegExp(`[ \\t]*,?[ \\t]*(?:${VERSE_WORD})\\.?[ \\t]*(?=\\d)`, 'iuy'), i)
      if (v) return this.verses(i + v[0].length, from, book.id, 1, ',')
    }
    const gap = this.at(new RegExp(`[ \\t]*,?[ \\t]*(?:${CHAPTER_WORD})\\.?[ \\t]*|[ \\t]*`, 'iuy'), i)!
    return this.chapters(i + gap[0].length, from, book.id)
  }
}

// ---- the text around a reference ------------------------------------------------

/** Text that is never searched, blanked at the same length: code, links and
 * images, addresses, HTML tags. */
function blank(markdown: string): string {
  const hide = (s: string) => s.replace(/[^\n]/g, '\0')
  return markdown
    .replace(/^ {0,3}(`{3,}|~{3,})[^\n]*(?:\n[\s\S]*?(?:^ {0,3}\1[`~]*[ \t]*$|$(?![\s\S]))|$)/gm, hide)
    .replace(/(`+)(?!`)[^\n]*?[^`\n]\1(?!`)/g, hide)
    .replace(/!?\[(?:\\.|[^[\]\\\n])*\]\([^)\n]*\)/g, hide)
    .replace(/<[a-z/!][^>\n]*>/gi, hide)
    .replace(/\b(?:https?:\/\/|www\.)\S+/gi, hide)
}

/** "jf.", "se også": what follows is a look elsewhere, not the page's place. */
const CUE =
  /(?:^|[^\p{L}])(?:jfr?|jvf|cfr?|cp|sml|se|see|jævnfør|sammenlign|compare)[.:]?[ \t]*(?:(?:også|also|fx|f\.eks\.|e\.g\.|evt\.|bl\.a\.|i|in)[ \t]*)?$/iu

/** What may stand between two references that belong together. */
const JOINT = /^(?:[ \t,;&+]|og|and|samt|også|also)*$/i

/** The line up to `i`, as far back as anything here looks. */
const lineBefore = (text: string, i: number) => text.slice(Math.max(text.lastIndexOf('\n', i - 1) + 1, i - 400), i)

function inBrackets(text: string, i: number): boolean {
  let depth = 0
  for (const c of lineBefore(text, i)) {
    if (c === '(' || c === '[') depth++
    else if ((c === ')' || c === ']') && depth > 0) depth--
  }
  return depth > 0
}

/** Whether a bare "14,5" at start..end stands where a reference does: after
 * a cue, filling brackets, or opening a line. Anything else is a number. */
function bareIsReference(text: string, start: number, end: number): boolean {
  const before = lineBefore(text, start)
  if (CUE.test(before)) return true
  if (text.slice(start, end).includes('.') && !/[,:]/.test(text.slice(start, end))) return false
  const after = text.slice(end)
  if (/[([][ \t]*$/.test(before)) return /^[ \t]*(?:[)\];,]|$)/.test(after)
  return /^[\s>#*_+|-]*$/.test(before) && /^[*_]*(?:[ \t]*(?:\n|$|[):|])|[ \t]+[-–—][ \t])/.test(after)
}

/** Where "v. 5" counts from under a book's name: a book of one chapter is
 * that chapter too. */
const wholeBook = (book: string, n: Numbering): Reference =>
  schemeChapterCount(book, n.scheme) === 1 ? { book, chapter: 1 } : { book }

/** Whether the name at start..end is all its line holds: a heading. */
function fillsLine(text: string, start: number, end: number): boolean {
  const newline = text.indexOf('\n', end)
  const before = lineBefore(text, start)
  const after = text.slice(end, newline === -1 ? undefined : newline)
  return /^[\s>#*_\0]*$/.test(before) && /^[\s*_:\0]*$/.test(after)
}

/** Every reference and every book named without one, in text order, and the
 * context to carry to the next page. */
export function findReferences(
  markdown: string,
  options: FindOptions,
): { matches: FoundReference[]; named: NamedBook[]; context: Reference | null } {
  const text = blank(markdown)
  const numbering = numberingFrom(options.numbering)
  const names = namesFor(options.locale)
  const page = new Page(text, names, numbering, options.locale)
  const matches: FoundReference[] = []
  const named: NamedBook[] = []

  const place: {
    /** Where the page is: what "v. 5" and "kap. 9" count from. */
    main: Reference | null
    /** Where the last look elsewhere went: "jf. Hebr 9,7 og v. 10". */
    aside: { end: number; at: Reference } | null
    /** A book named without a number, for a "kap. 9" later in its line. */
    named: { end: number; book: string } | null
  } = { main: options.context, aside: null, named: null }

  /** What a bare "v." or "kap." at `i` counts from. */
  const contextAt = (i: number): Reference | null =>
    place.aside && JOINT.test(text.slice(place.aside.end, i)) ? place.aside.at : place.main

  const add = (items: Item[], source: FoundReference['source'], doubt?: FoundReference['doubt']): number => {
    const { start } = items[0]
    const { end, ref } = items[items.length - 1]
    const hangsOn = place.aside !== null && JOINT.test(text.slice(place.aside.end, start))
    const at = { book: ref.book, chapter: ref.chapter }
    // One in doubt doesn't move the page either
    const aside = hangsOn || inBrackets(text, start) || CUE.test(lineBefore(text, start))
    if (doubt || aside) place.aside = { end, at }
    else {
      place.main = at
      place.aside = null
    }
    place.named = null
    for (const item of items) {
      matches.push({ ...item, written: markdown.slice(item.start, item.end), source, inBounds: inBounds(item.ref, numbering), ...(doubt && { doubt }), ...(aside && { aside: true as const }) })
    }
    return end
  }

  const chapterWord = new RegExp(`(?:${CHAPTER_WORD})\\.?[ \\t]*(?=[\\dCLXVI])`, 'iuy')
  const verseWord = new RegExp(`(?:${VERSE_WORD})\\.?[ \\t]*(?=\\d)`, 'iuy')
  const candidate = /(?<![\p{L}\p{N}])[\p{L}\p{N}]/gu
  for (let m = candidate.exec(text); m; m = candidate.exec(text)) {
    const i = m.index
    const go = (end: number) => (candidate.lastIndex = Math.max(end, i + 1))

    chapterWord.lastIndex = i
    const kap = chapterWord.exec(text)
    if (kap) {
      const at = i + kap[0].length
      const inLine = place.named && !text.slice(place.named.end, i).includes('\n') ? place.named.book : null
      const probe = page.chapters(at, i, 'PSA')
      const after = probe.length > 0 && /^[ \t]+(?:i|in|of|fra|from)[ \t]+/.exec(text.slice(probe[probe.length - 1].end))
      const later = after ? page.bookAt(probe[probe.length - 1].end + after[0].length) : null
      const book = later?.book.id ?? inLine ?? contextAt(i)?.book
      const items = book ? page.chapters(at, i, book) : []
      if (items.length > 0) {
        go(add(items, 'context'))
        continue
      }
    }

    verseWord.lastIndex = i
    const vers = verseWord.exec(text)
    if (vers) {
      const from = contextAt(i)
      const items = from?.chapter ? page.verses(i + vers[0].length, i, from.book, from.chapter, ',') : []
      if (items.length > 0) {
        go(add(items, 'context'))
        continue
      }
    }

    const name = page.bookAt(i)
    if (name) {
      const items = page.afterBook(name.end, name.start, name.book)
      const chapterOnly = items.length > 0 && items[0].ref.verse === undefined
      const capital = /^(?:\P{L}*)\p{Lu}/u.test(text.slice(name.start, name.end))
      if (items.length > 0 && !(chapterOnly && !name.own && !capital)) {
        const { end } = items[items.length - 1]
        // Many a name is also a person's or a word: "Jonas 3 dage", "Tit 3
        // gange". Not with a number of its own, "kap." or a verse
        const counted = !/^\d/.test(name.name) && /^[ \t]*\d+(?:[ \t]*[-–—][ \t]*\d+)?$/.test(text.slice(name.end, end)) && page.counts(end)
        go(add(items, 'explicit', counted ? 'count' : name.unsure ? 'number' : undefined))
        continue
      }
      if (items.length === 0) {
        place.named = { end: name.end, book: name.book.id }
        const alone = fillsLine(text, name.start, name.end)
        named.push({ start: name.start, end: name.end, book: name.book.id, alone })
        if (alone) place.main = wholeBook(name.book.id, numbering)
      }
      go(name.end)
      continue
    }

    if (/\d/.test(m[0]) && place.main && !'.,:/-'.includes(text[i - 1] ?? ' ')) {
      const items = page.chapters(i, i, place.main.book)
      const first = items[0]
      if (first?.ref.verse !== undefined && inBounds(first.ref, numbering) && bareIsReference(text, first.start, items[items.length - 1].end)) {
        go(add(items, 'context'))
        continue
      }
    }
    // Past the rest of a number, so "2026" isn't read from its middle
    const run = /^[\p{L}\p{N}]+/u.exec(text.slice(i))!
    go(i + run[0].length)
  }
  return { matches, named, context: place.main }
}

/** A reader's own answer ("LEV 14:5", "LEV 14:3-5"), in the page's numbering;
 * null if it is no reference. */
export function parseReading(reading: string, numbering: NumberingLike): Pick<FoundReference, 'ref' | 'inBounds'> | null {
  const m = /^\s*([1-3]?\s?\p{L}[\p{L} ]*?)[\s.]*(\d{1,3})(?:\s*[:,.]\s*(\d{1,3})(?:\s*[-–]\s*(?:(\d{1,3})\s*[:,.]\s*)?(\d{1,3}))?|\s*[-–]\s*(\d{1,3}))?\s*$/u.exec(
    reading,
  )
  if (!m) return null
  const book = getBook(m[1].toUpperCase()) ?? findBook(m[1])
  if (!book) return null
  const n = numberingFrom(numbering)
  const [chapter, verse, endChapter, endVerse, dangling] = [m[2], m[3], m[4], m[5], m[6]].map((d) => (d === undefined ? undefined : Number(d)))
  const ref: ScriptureRef = { book: book.id, chapter: chapter! }
  if (verse !== undefined) ref.verse = verse
  if (endVerse !== undefined) ref.endVerse = endVerse
  if (endChapter !== undefined && endChapter !== chapter) ref.endChapter = endChapter
  // "JUD 5", "JUD 5-7": its one chapter goes without saying
  if (verse === undefined && schemeChapterCount(book.id, n.scheme) === 1 && (chapter! > 1 || dangling !== undefined)) {
    ref.chapter = 1
    ref.verse = chapter
    if (dangling !== undefined) ref.endVerse = dangling
  } else if (dangling !== undefined) return null
  if (ref.chapter === 0 || ref.verse === 0) return null
  const lastChapter = ref.endChapter ?? ref.chapter
  if (lastChapter < ref.chapter || (lastChapter === ref.chapter && ref.endVerse !== undefined && ref.endVerse <= ref.verse!)) return null
  return { ref, inBounds: inBounds(ref, n) }
}
