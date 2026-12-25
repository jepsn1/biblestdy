import type { PaperErrorCode } from '@biblestdy/shared';
import type { PageResult } from '../prompt';

/** What the fake reader answers: pages in order, or a failure. All invented.
 * `slowBy` multiplies the usual delay (30 s for `slow`). */
export type Fixture =
  { pages: PageResult[]; slowBy?: number } | { fails: PaperErrorCode };

const page = (p: Partial<PageResult>): PageResult => ({
  shows: 'notes',
  legibility: 'good',
  language: 'da',
  heading: null,
  markdown: '',
  references: [],
  left_out: [],
  ...p,
});

const leviticus = page({
  heading: '3 Mos 14: Den udsatte får lov at komme hjem',
  markdown: `Præsten går **ud til ham**, uden for lejren, v. 3. Jf. Luk 17,14.

- To levende fugle → renselse, se 14,3.5
  - den ene slagtes over rindende vand, v. 5
  - den anden ⟦slippes|slipper⟧ fri
- Olie på øret, hånden og foden, v. 17

> NB: <u>rindende</u> vand = "levende" vand!

Hvorfor venter han ⟦?⟧ dage uden for teltet? Se v. 8`,
  references: [
    { written: '3 Mos 14', reading: 'LEV 14' },
    { written: 'v. 3', reading: 'LEV 14:3' },
    { written: 'Luk 17,14', reading: 'LUK 17:14' },
    { written: '14,3', reading: 'LEV 14:3' },
    { written: '5', reading: 'LEV 14:5' },
    { written: 'v. 5', reading: 'LEV 14:5' },
    { written: 'v. 17', reading: 'LEV 14:17' },
    { written: 'v. 8', reading: null },
  ],
});

/** Where Danish and English Bibles count differently. */
const danishNumbers = page({
  heading: 'Herrens dag',
  markdown: `1. Joel 4,14: skarer i Afgørelsens Dal
2. Mal 3,23: Elias kommer først
3. Sl 51,3: vær mig nådig

Alle tre venter på <u>den samme dag</u>.`,
  references: [
    { written: 'Joel 4,14', reading: 'JOL 4:14' },
    { written: 'Mal 3,23', reading: 'MAL 3:23' },
    { written: 'Sl 51,3', reading: 'PSA 51:3' },
  ],
});

const english = page({
  language: 'en',
  heading: 'Romans 8, Tuesday group',
  markdown: `## What the Spirit does

* helps us in our weakness (v. 26)
* prays with *groans*, cf. Gal 4:6

Everything works together, v. 28. **Not** everything is good!

| said by | about |
| --- | --- |
| Joseph | Gen 50:20 |
| Paul | v. 28 |

Ask ⟦Hannah|Hanna⟧ about verse 30`,
  references: [
    { written: 'Romans 8', reading: 'ROM 8' },
    { written: 'v. 26', reading: 'ROM 8:26' },
    { written: 'Gal 4:6', reading: 'GAL 4:6' },
    { written: 'v. 28', reading: 'ROM 8:28' },
    { written: 'Gen 50:20', reading: 'GEN 50:20' },
    { written: 'v. 28', reading: 'ROM 8:28' },
    { written: 'verse 30', reading: 'ROM 8:30' },
  ],
});

const twoPages = [
  page({
    heading: 'Johannes 15',
    markdown: `Vintræet og grenene, v. 5

1. bliv i mig
2. bær frugt
3. uden mig kan I <u>intet</u>`,
    references: [
      { written: 'Johannes 15', reading: 'JHN 15' },
      { written: 'v. 5', reading: 'JHN 15:5' },
    ],
  }),
  page({
    heading: 'Fortsat',
    markdown: `Venner, ikke tjenere, v. 15.\\
Det vender alt på hovedet.

Sl 80,9: vintræet fra Egypten`,
    references: [
      { written: 'v. 15', reading: null },
      { written: 'Sl 80,9', reading: 'PSA 80:9' },
    ],
  }),
];

const noVerses = page({
  heading: 'Søndag',
  markdown: `Prædiken om at vente.

- tålmodighed er ikke det samme som at give op
- hvem venter på *mig*?

Ring til Karen`,
});

const printed = page({
  markdown: `Hyrden går foran, ikke bagved.

Sl 23,4: <u>med mig</u>, ikke "for mig"`,
  references: [{ written: 'Sl 23,4', reading: 'PSA 23:4' }],
  left_out: ['printed_text', 'crossed_out', 'drawing'],
});

/** Mostly guesses: better photographed again. */
const hard = page({
  legibility: 'partial',
  heading: 'Aften',
  markdown: `⟦Lampen|Lammet⟧ i ⟦gangen|gaven⟧ ⟦?⟧ og ⟦olien|ordet⟧ er dyr`,
});

export const FIXTURES: Readonly<Record<string, Fixture | undefined>> = {
  leviticus: { pages: [leviticus] },
  'danish-numbers': { pages: [danishNumbers] },
  english: { pages: [english] },
  'two-pages': { pages: twoPages },
  'no-verses': { pages: [noVerses] },
  printed: { pages: [printed] },
  hard: { pages: [hard] },
  blank: { pages: [page({ legibility: 'blank' })] },
  unreadable: { pages: [page({ legibility: 'unreadable' })] },
  'not-notes': { pages: [page({ shows: 'other', legibility: 'blank' })] },
  refused: { fails: 'refused' },
  'too-long': { fails: 'too_long' },
  service: { fails: 'service' },
  slow: { pages: [leviticus], slowBy: 20 },
};
