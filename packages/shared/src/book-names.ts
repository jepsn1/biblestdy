import type { BookId } from './books.js'

export type BookLocale = 'en' | 'da'

/** One psalm is "Salme 23" / "Psalm 23"; the book is "Salmerne" / "Psalms". */
export const ONE_PSALM: Record<BookLocale, string> = { da: 'Salme', en: 'Psalm' }

/**
 * Danish book names (#53): display name first, then extra lowercase parse
 * aliases (Bibelselskabet abbreviations + the full official title). The
 * display name itself is always accepted, as are ASCII spellings of æ/ø/å.
 */
export const DANISH_BOOKS: Record<BookId, readonly [string, ...string[]]> = {
  GEN: ['1 Mosebog', '1 mos', 'første mosebog', 'genesis'],
  EXO: ['2 Mosebog', '2 mos', 'anden mosebog'],
  LEV: ['3 Mosebog', '3 mos', 'tredje mosebog'],
  NUM: ['4 Mosebog', '4 mos', 'fjerde mosebog'],
  DEU: ['5 Mosebog', '5 mos', 'femte mosebog'],
  JOS: ['Josva', 'jos', 'josvabogen', 'josvas bog'],
  JDG: ['Dommerbogen', 'dom', 'dommer', 'dommerne'],
  RUT: ['Ruth', 'rut', 'ruths bog'],
  '1SA': ['1 Samuelsbog', '1 sam', 'første samuelsbog', '1 samuel'],
  '2SA': ['2 Samuelsbog', '2 sam', 'anden samuelsbog', '2 samuel'],
  '1KI': ['1 Kongebog', '1 kong', 'første kongebog', '1 konge'],
  '2KI': ['2 Kongebog', '2 kong', 'anden kongebog', '2 konge'],
  '1CH': ['1 Krønikebog', '1 krøn', 'første krønikebog', '1 krønike'],
  '2CH': ['2 Krønikebog', '2 krøn', 'anden krønikebog', '2 krønike'],
  EZR: ['Ezra', 'ezr', 'ezras bog'],
  NEH: ['Nehemias', 'neh', "nehemias' bog"],
  EST: ['Ester', 'est', 'esters bog'],
  JOB: ['Job', 'jobs bog'],
  PSA: ['Salmerne', 'sl', 'salme', 'salmer', 'salmernes bog'],
  PRO: ['Ordsprogene', 'ordsp', 'ordsprogenes bog', 'ordspr'],
  ECC: ['Prædikeren', 'præd', 'prædikerens bog'],
  SNG: ['Højsangen', 'højs', 'høj'],
  ISA: ['Esajas', 'es', 'esa', "esajas' bog"],
  JER: ['Jeremias', 'jer', "jeremias' bog"],
  LAM: ['Klagesangene', 'klages', 'klag', 'klagesang'],
  EZK: ['Ezekiel', 'ez', 'ezek', 'ezekiels bog'],
  DAN: ['Daniel', 'dan', 'daniels bog'],
  HOS: ['Hoseas', 'hos', "hoseas' bog"],
  JOL: ['Joel', 'joels bog'],
  AMO: ['Amos', 'am', "amos' bog"],
  OBA: ['Obadias', 'obad', "obadias' bog"],
  JON: ['Jonas', 'jon', "jonas' bog"],
  MIC: ['Mika', 'mik', 'mikas bog'],
  NAM: ['Nahum', 'nah', 'nahums bog'],
  HAB: ['Habakkuk', 'hab', 'habakkuks bog'],
  ZEP: ['Sefanias', 'sef', "sefanias' bog"],
  HAG: ['Haggaj', 'hag', 'hagg', 'haggajs bog'],
  ZEC: ['Zakarias', 'zak', "zakarias' bog"],
  MAL: ['Malakias', 'mal', "malakias' bog"],
  MAT: ['Matthæus', 'matt', 'matthæusevangeliet', 'matth', 'mattæus'],
  MRK: ['Markus', 'mark', 'markusevangeliet'],
  LUK: ['Lukas', 'luk', 'lukasevangeliet'],
  JHN: ['Johannes', 'joh', 'johannesevangeliet', 'johs', 'joh ev', 'johs ev'],
  ACT: ['Apostlenes Gerninger', 'apg', 'apostlenes gerninger', 'ap g'],
  ROM: ['Romerbrevet', 'rom', 'romerne'],
  '1CO': ['1 Korintherbrev', '1 kor', 'første korintherbrev', '1 korinther', '1 korinterbrev', '1 korinter'],
  '2CO': ['2 Korintherbrev', '2 kor', 'andet korintherbrev', '2 korinther', '2 korinterbrev', '2 korinter'],
  GAL: ['Galaterbrevet', 'gal', 'galaterne'],
  EPH: ['Efeserbrevet', 'ef', 'efes', 'efeserne'],
  PHP: ['Filipperbrevet', 'fil', 'filipperne'],
  COL: ['Kolossenserbrevet', 'kol', 'kolossenserne'],
  '1TH': ['1 Thessalonikerbrev', '1 thess', 'første thessalonikerbrev', '1 tess', '1 thessaloniker'],
  '2TH': ['2 Thessalonikerbrev', '2 thess', 'andet thessalonikerbrev', '2 tess', '2 thessaloniker'],
  '1TI': ['1 Timotheusbrev', '1 tim', 'første timotheusbrev', '1 timotheus', '1 timoteus'],
  '2TI': ['2 Timotheusbrev', '2 tim', 'andet timotheusbrev', '2 timotheus', '2 timoteus'],
  TIT: ['Titusbrevet', 'tit'],
  PHM: ['Filemonbrevet', 'filem', 'filemon'],
  HEB: ['Hebræerbrevet', 'hebr', 'hebræerne'],
  JAS: ['Jakobsbrevet', 'jak', 'jakobsbrev', 'jakobs brev'],
  '1PE': ['1 Petersbrev', '1 pet', '1 pt', 'første petersbrev', '1 peter', '1 petrus'],
  '2PE': ['2 Petersbrev', '2 pet', '2 pt', 'andet petersbrev', '2 peter', '2 petrus'],
  '1JN': ['1 Johannesbrev', '1 joh', 'første johannesbrev', '1 johannes', '1 johs'],
  '2JN': ['2 Johannesbrev', '2 joh', 'andet johannesbrev', '2 johannes', '2 johs'],
  '3JN': ['3 Johannesbrev', '3 joh', 'tredje johannesbrev', '3 johannes', '3 johs'],
  JUD: ['Judasbrevet', 'jud', 'judasbrev', 'judas'],
  REV: ['Åbenbaringen', 'åb', 'åbenb', "johannes' åbenbaring"],
}

/** æ→ae, ø→oe/o, å→aa/a: people often type Danish names on English keyboards. */
export function asciiVariants(s: string): string[] {
  if (!/[æøå]/.test(s)) return []
  const long = s.replace(/æ/g, 'ae').replace(/ø/g, 'oe').replace(/å/g, 'aa')
  const short = s.replace(/æ/g, 'ae').replace(/ø/g, 'o').replace(/å/g, 'a')
  return long === short ? [long] : [long, short]
}
