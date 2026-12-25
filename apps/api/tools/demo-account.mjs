// The demo account, for Apple's reviewer: an ordinary e-mail + password
// account with example notes, highlights and margin notes in English. Creates
// it, or puts it back as it was (everything in it is replaced; its devices are
// signed out). No code in the app knows about it.
//
//   DEMO_EMAIL=… DEMO_PASSWORD=… node apps/api/tools/demo-account.mjs
//   (or --email … --password …; --api http://localhost:3001; --delete)
//
// Needs DATABASE_URL and a running API: the account itself is written to the
// database, its content through the API like anyone's. In production, inside
// the container (its env is there): docs/login.md, "The demo account".
import { randomUUID } from 'node:crypto';
import { parseArgs } from 'node:util';
import { hashPassword } from 'better-auth/crypto';
import pg from 'pg';

const NAME = 'Demo Reader';
/** Marks the row as ours: a real person's account is never touched. In the id,
 * since anyone may call themselves Demo Reader; other ids never have a dash. */
const MARK = 'demo-';

const { values: args } = parseArgs({
  options: {
    email: { type: 'string', default: process.env.DEMO_EMAIL },
    password: { type: 'string', default: process.env.DEMO_PASSWORD },
    api: { type: 'string', default: `http://localhost:${process.env.PORT ?? 3001}` },
    delete: { type: 'boolean', default: false },
  },
});
const email = args.email?.trim().toLowerCase();
const { password } = args;
if (!email || (!args.delete && (password?.length ?? 0) < 8) || !process.env.DATABASE_URL) {
  console.error('Needs DATABASE_URL, DEMO_EMAIL and DEMO_PASSWORD (at least 8 characters)');
  process.exit(2);
}

// --- the account ---------------------------------------------------------

const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
try {
  await db.query('BEGIN');
  const { rows: [old] } = await db.query('SELECT id FROM "user" WHERE email = $1 FOR UPDATE', [email]);
  if (old && !old.id.startsWith(MARK)) throw new Error('That address belongs to a real account. Choose another');
  // Its notes, marks, sessions and password go with the row
  if (old) await db.query('DELETE FROM "user" WHERE id = $1', [old.id]);
  if (!args.delete) {
    const id = MARK + randomUUID();
    await db.query('INSERT INTO "user" (id, name, email, email_verified) VALUES ($1, $2, $3, true)', [id, NAME, email]);
    await db.query(
      `INSERT INTO account (id, account_id, provider_id, user_id, password) VALUES ($1, $2, 'credential', $2, $3)`,
      [randomUUID(), id, await hashPassword(password)],
    );
  }
  await db.query('COMMIT');
} catch (e) {
  await db.query('ROLLBACK');
  console.error(e.message);
  process.exit(1);
} finally {
  await db.end();
}
if (args.delete) {
  console.log('Demo account deleted');
  process.exit(0);
}

// --- its content, through the API ----------------------------------------

let cookie = '';
async function call(method, path, body) {
  const res = await fetch(args.api + path, {
    method,
    // Better Auth takes sign-ins from its own site only
    headers: { origin: process.env.BETTER_AUTH_URL ?? 'http://localhost:5173', ...(body && { 'content-type': 'application/json' }), ...(cookie && { cookie }) },
    body: body && JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status} ${await res.text()}`);
  const set = res.headers.getSetCookie();
  if (set.length) cookie = set.map((c) => c.split(';')[0]).join('; ');
  return res.json().catch(() => null);
}

await call('POST', '/api/auth/sign-in/email', { email, password });
const translations = await call('GET', '/api/translations');
const bible = translations.find((t) => /^WEB/.test(t.abbreviation)) ?? translations.find((t) => t.language.startsWith('en'));
if (!bible) throw new Error('No English Bible on this server');

const chapters = new Map();
async function verseWords(book, chapter, verse) {
  const key = `${book}.${chapter}`;
  if (!chapters.has(key)) {
    chapters.set(key, await call('GET', `/api/passages/${bible.id}/${book}/${chapter}`).catch(() => null));
  }
  const text = chapters.get(key)?.verses.find((v) => v.verse === verse)?.text;
  return text?.split(/\s+/).filter(Boolean);
}
const bare = (w) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/** Where a phrase stands in a verse, or the whole verse when this Bible words
 * it differently. Null = the server doesn't have the chapter. */
async function place(ref, phrase) {
  const [book, chapter, verse] = ref.split('.').map((x, i) => (i ? Number(x) : x));
  const all = await verseWords(book, chapter, verse);
  if (!all) return null;
  const want = phrase ? phrase.split(' ').map(bare) : [];
  const at = phrase ? all.findIndex((_, i) => want.every((w, j) => bare(all[i + j] ?? '') === w)) : -1;
  if (phrase && at < 0) console.warn(`${ref}: "${phrase}" isn't in this Bible, marked the verse`);
  const [startWord, endWord] = at < 0 ? [0, all.length - 1] : [at, at + want.length - 1];
  return {
    anchor: { translationId: bible.id, book, chapter, startVerse: verse, startWord, endVerse: verse, endWord },
    quote: all.slice(startWord, endWord + 1).join(' '),
  };
}

const HIGHLIGHTS = [
  ['JHN.3.8', 'The wind blows where it wants to', 'blue'],
  ['JHN.3.16', 'For God so loved the world', 'gold'],
  ['JHN.3.17', "didn't send his Son into the world to judge the world", 'green'],
  ['JHN.3.21', 'he who does the truth comes to the light', 'gold'],
  ['JHN.3.30', 'He must increase, but I must decrease', 'rose'],
  ['GEN.1.3', 'Let there be light', 'gold'],
  ['GEN.1.27', 'God created man in his own image', 'blue'],
  ['PSA.23.4', 'you are with', 'green'],
];
const MARGIN = [
  ['JHN.3.2', 'came to Jesus by night', 'why at night? compare v. 20', 'underline'],
  ['JHN.3.5', 'born of water and spirit', 'Ezekiel 36: water and a new spirit', 'circle'],
  ['JHN.3.14', 'As Moses lifted up the serpent in the wilderness', 'Numbers 21', 'underline'],
  ['PSA.23.1', 'Yahweh is my', 'my shepherd, not only ours', 'circle'],
  ['PSA.23.4', 'the valley of the shadow of', 'from “he” to “you”, right here', 'underline'],
];
const NOTES = [
  {
    title: 'Nicodemus comes at night',
    at: ['JHN.3.2', 'came to Jesus by night'],
    about: { book: 'JHN', chapter: 3, scheme: 'eng' },
    topics: ['light', 'new birth'],
    body: `Nicodemus is a teacher, and he comes when nobody can see him. John seems to enjoy the picture: the chapter starts in the dark and ends with coming to the light, [John 3:19-21](bible:JHN.3.19-21).

## What he hears

- He asks **how**, twice. Jesus answers with wind and water.
- "Born of water and spirit" sounds like [Ezekiel 36:25-27](bible:EZK.36.25-27), so a teacher of Israel could have known.

## Later

He speaks up once, carefully, [John 7:50-51](bible:JHN.7.50-51). And in the end he comes in daylight, with a hundred pounds of spices, [John 19:39](bible:JHN.19.39).

*Slow faith is still faith.*`,
  },
  {
    title: 'Psalm 23: from “he” to “you”',
    at: ['PSA.23.4', 'you are with'],
    about: { book: 'PSA', chapter: 23, scheme: 'eng' },
    topics: ['prayer', 'comfort'],
    body: `The first three verses talk *about* the shepherd: he makes me lie down, he leads me, he restores me.

In the valley it changes. "You are with me", [verse 4](bible:PSA.23.4). It is in the dark that the psalm becomes a prayer.

1. Green pastures: he
2. The valley: you
3. The table: you

Read together with [John 10:11](bible:JHN.10.11).`,
  },
  {
    title: 'Light before the sun',
    at: ['GEN.1.3', 'Let there be light'],
    about: { book: 'GEN', chapter: 1, scheme: 'eng' },
    topics: ['light', 'creation'],
    body: `Light on the first day, sun and moon on the fourth, [Genesis 1:14-19](bible:GEN.1.14-19).

John opens his Gospel with the same words and the same light: [John 1:1-5](bible:JHN.1.1-5).

Question for Thursday: what would the first readers, with neighbours who prayed to the sun, have heard here?`,
  },
  {
    title: 'Questions for Thursday',
    about: null,
    topics: ['group'],
    body: `- Who do I know who comes "by night"?
- What does it change that God *loved the world*, [John 3:16](bible:JHN.3.16), and not only the good part of it?
- Which line of Psalm 23 do I need this week?

Bring: tea, and the big-print Bible for Ruth.`,
  },
];

let marks = 0;
for (const [ref, phrase, color] of HIGHLIGHTS) {
  const p = await place(ref, phrase);
  if (p) await call('POST', '/api/highlights', { ...p.anchor, quote: p.quote, color }), marks++;
}
let margin = 0;
for (const [ref, phrase, text, mark] of MARGIN) {
  const p = await place(ref, phrase);
  if (p) await call('POST', '/api/annotations', { ...p.anchor, quote: p.quote, text, mark }), margin++;
}
// Last first: the list shows the newest on top
for (const { at, topics, ...note } of NOTES.toReversed()) {
  const p = at && (await place(...at));
  const { id } = await call('POST', '/api/notes', { ...note, ...p?.anchor });
  for (const name of topics) await call('POST', `/api/tags/note/${id}`, { name });
}
if (await verseWords('JHN', 3, 1)) {
  await call('POST', '/api/tags/passage', { translationId: bible.id, book: 'JHN', chapter: 3, name: 'new birth' });
}
await call('PATCH', '/api/preferences', { readerStyle: 'paper', highlightLabels: { blue: 'God speaking', green: 'Promises' } });
await call('POST', '/api/auth/sign-out', {});
console.log(`Demo account ready (${bible.abbreviation}): ${NOTES.length} notes, ${marks} highlights, ${margin} margin notes`);
