import { bookName, type Annotation, type Highlight, type Note } from "@biblestdy/shared";
import { describe, expect, it } from "vitest";
import { buildResults, matchRanges, plainText, search, wordPrefixMatch, type PaletteContext } from "./palette-results";

const anchor = (book: string, chapter: number, startVerse: number, endVerse = startVerse) => ({
  id: `a-${book}${chapter}${startVerse}`,
  translationId: "web",
  book,
  chapter,
  startVerse,
  startWord: 0,
  endVerse,
  endWord: 3,
});
const T = "2026-11-01T00:00:00.000Z";
const notes: Note[] = [
  { id: "n1", title: "Adoption", body: "We are **children** of God.", anchors: [anchor("ROM", 8, 14, 17)], refs: [], about: null, updatedAt: T },
  { id: "n2", title: "Bronze serpent", body: "Compare Numbers 21 — looking up is believing in adoption.", anchors: [anchor("JHN", 3, 14)], refs: [], about: null, updatedAt: T },
  { id: "n3", title: "", body: "Untitled thought about grace", anchors: [anchor("ROM", 8, 28)], refs: [], about: null, updatedAt: T },
];

const ann = (id: string, text: string, book: string, chapter: number, startVerse: number, translationId = "web"): Annotation => ({
  id,
  text,
  translationId,
  book,
  chapter,
  startVerse,
  startWord: 0,
  endVerse: startVerse,
  endWord: 2,
});
const hl = (id: string, quote: string | null, book: string, chapter: number, startVerse: number, translationId = "web"): Highlight => ({
  id,
  quote,
  color: "green",
  translationId,
  book,
  chapter,
  startVerse,
  startWord: 0,
  endVerse: startVerse,
  endWord: 4,
});
const annotations: Annotation[] = [
  ann("x1", "Born of water — baptism?", "JHN", 3, 5),
  ann("x2", "The Shepherd provides", "PSA", 23, 1, "kjv"),
  ann("x3", "Født af Ånden", "JHN", 3, 8),
];

function ctx(over: Partial<PaletteContext> = {}): PaletteContext {
  const locale = over.locale ?? "en";
  return {
    locale,
    bookName: (id) => bookName(id, locale),
    notes,
    annotations,
    highlights: [],
    tags: [
      { id: "t1", name: "new-birth" },
      { id: "t2", name: "grace" },
    ],
    actions: [
      { id: "dark", label: "Switch to dark", keywords: ["mørk", "theme", "tema"], common: true },
      { id: "read-NKJV", label: "Read in NKJV", keywords: ["New King James", "translation", "oversættelse"] },
      { id: "shortcuts", label: "Keyboard shortcuts", keywords: ["tastatur", "genveje"], shortcut: "?", common: true },
    ],
    recent: [
      { book: "JHN", chapter: 3 },
      { book: "PSA", chapter: 23 },
      { book: "PSA", chapter: 23 },
    ],
    here: { book: "JHN", chapter: 3 },
    translationId: "web",
    translationAbbr: (id) => id.toUpperCase(),
    colorLabel: () => undefined,
    colorWords: (c) => [c, { green: "grøn", blue: "blå" }[c as string] ?? c],
    labels: {
      closest: "Closest match",
      morePassages: (n) => `+${n} more`,
      invalid: "invalid",
      noMatches: (q) => `No matches for ${q}`,
      showAll: (n) => `Show all ${n}`,
      focusColor: (name) => `Focus on ${name}`,
      colorDetail: (n) => `${n} highlights`,
      untitled: "Untitled",
      mark: "Mark",
      continueAt: (place, page) => `Continue: ${place}${page ? `, page ${page + 1}` : ""}`,
      startLine: (line) => `(${line})`,
      writtenOn: (ref) => `What you wrote on ${ref}`,
    },
    ...over,
  };
}

const ids = (input: string, c = ctx()) => buildResults(input, c).map((i) => i.id);

describe("palette results", () => {
  it("the Search page, nothing typed: every place read lately by its name, then where to start, no commands", () => {
    const rows = buildResults("", ctx({ phone: true, page: true }));
    expect(rows.map((r) => r.id)).toEqual(["recent:JHN/3", "recent:PSA/23", "start:GEN/1", "start:PSA/23", "start:MRK/1", "start:JHN/1"]);
    expect(rows[0].label).toBe("John 3");
    // Typed, it is the same search as the dialog's
    expect(ids("dark", ctx({ phone: true, page: true }))).toEqual(ids("dark"));
  });

  it("a typed reference is the first row and links to the verse", () => {
    const [first] = buildResults("rom 8:28", ctx());
    expect(first).toMatchObject({ group: "passage", label: "Romans 8:28", href: "/read/ROM/8?v=28", complete: "Romans 8:28" });
  });

  it("under it: what you wrote there, its page in Notes; not for a guess", () => {
    expect(buildResults("rom 8:28", ctx())[1]).toMatchObject({ id: "written", group: "passage", label: "What you wrote on Romans 8:28", href: "/notes?book=ROM&chapter=8&verse=28" });
    expect(buildResults("rom 8:28-9:5", ctx())[1].href).toBe("/notes?book=ROM&chapter=8&verse=28-end");
    expect(buildResults("rom 8", ctx())[1].href).toBe("/notes?book=ROM&chapter=8");
    expect(ids("jonh 3:16")).not.toContain("written");
  });

  it("Danish: 'Joh 3,16' parses and is labelled in Danish", () => {
    const [first] = buildResults("Joh 3,16", ctx({ locale: "da" }));
    expect(first.label).toBe("Johannes 3,16");
  });

  it("writes passages as the reader's language does (one formatter, #130)", () => {
    const da = ctx({ locale: "da" });
    // One psalm is "Salme 23", whatever was typed — never "Psalm 23"
    for (const q of ["sl 23", "salme 23", "psalm 23"]) {
      expect(buildResults(q, da)[0]).toMatchObject({ label: "Salme 23", complete: "Salme 23" });
    }
    expect(buildResults("joh 3 16-18", da)[0].label).toBe("Johannes 3,16–18");
    expect(buildResults("1 kor 13", da)[0].label).toBe("1 Korintherbrev 13");
    expect(buildResults("ps 23", ctx())[0].label).toBe("Psalm 23");
    // A mark's place too, and recently read
    const marks = buildResults("Shepherd", da).find((r) => r.id === "annotation:x2");
    expect(marks?.detail).toBe("Salme 23,1 · KJV");
    const recent = buildResults("", ctx({ locale: "da", recent: [{ book: "PSA", chapter: 23 }] })).find((r) => r.group === "recent");
    expect(recent?.label).toBe("Continue: Salme 23");
  });

  it("a reference also lists your notes on that passage", () => {
    expect(ids("rom 8:28")).toEqual(["passage", "written", "note:n3"]);
    expect(ids("rom 8")).toEqual(["passage", "written", "note:n1", "note:n3"]);
  });

  it("a book name offers books (Tab completes, Enter = chapter 1)", () => {
    const rows = buildResults("joh", ctx());
    const john = rows.find((r) => r.id === "book:JHN");
    expect(john).toMatchObject({ href: "/read/JHN/1", complete: "John " });
  });

  it("an impossible reference says so instead of navigating", () => {
    expect(buildResults("rom 99", ctx())[0]).toMatchObject({ id: "invalid", disabled: true });
  });

  it("actions match in both languages", () => {
    expect(ids("mørk")).toContain("action:dark");
    expect(ids("dark")).toContain("action:dark");
    expect(ids("new king")).toContain("action:read-NKJV");
  });

  it("note search: title hits before body hits, markdown stripped", () => {
    const rows = buildResults("adoption", ctx()).filter((r) => r.group === "notes");
    expect(rows.map((r) => r.id)).toEqual(["note:n1", "note:n2"]);
    expect(rows[1].detail).toContain("adoption");
    expect(buildResults("children", ctx()).find((r) => r.id === "note:n1")).toBeTruthy();
  });

  it("prefixes narrow to one group", () => {
    expect(buildResults(">", ctx()).every((r) => r.group === "actions")).toBe(true);
    expect(ids("#gr")).toEqual(["topic:t2"]);
    expect(ids("@grace")).toEqual(["note:n3"]);
  });

  it("topics open the Notes page filtered by them", () => {
    expect(buildResults("new", ctx()).find((r) => r.id === "topic:t1")?.href).toBe("/notes?topic=new-birth");
  });

  it("a note without passages opens on the Notes page", () => {
    const draft: Note = { id: "d", title: "Sermon draft", body: "", anchors: [], refs: [], about: null, updatedAt: T };
    expect(buildResults("sermon draft", ctx({ notes: [draft] })).find((r) => r.id === "note:d")?.href).toBe("/notes/d");
  });

  it("nothing found: says so, and that the Bible text wasn't searched", () => {
    expect(search("love is patient", ctx())).toEqual({
      items: [expect.objectContaining({ id: "none", disabled: true, label: "No matches for love is patient" })],
      words: true,
    });
  });

  it("empty: common commands first, then recent (deduped, not the current chapter)", () => {
    const recent = [
      { book: "JHN", chapter: 3 },
      { book: "PSA", chapter: 23, page: 1 },
      { book: "PSA", chapter: 23 },
      { book: "ROM", chapter: 8 },
    ];
    const rows = buildResults("", ctx({ recent }));
    expect(rows.map((r) => r.id)).toEqual(["action:dark", "action:shortcuts", "recent:PSA/23", "recent:ROM/8"]);
    // "Continue" first, on the page last open (#142)
    expect(rows[2]).toMatchObject({ label: "Continue: Psalm 23, page 2", href: "/read/PSA/23?p=2" });
    expect(rows[3]).toMatchObject({ label: "Romans 8", href: "/read/ROM/8" });
  });

  it("a newcomer (under 3 chapters read) is offered good places to start", () => {
    const rows = buildResults("", ctx({ recent: [{ book: "JHN", chapter: 3 }] }));
    expect(rows.filter((r) => r.group === "start").map((r) => [r.label, r.detail, r.href])).toEqual([
      ["Genesis 1", "(beginning)", "/read/GEN/1"],
      ["Psalm 23", "(shepherd)", "/read/PSA/23"],
      ["Mark 1", "(jesus)", "/read/MRK/1"],
      ["John 1", "(word)", "/read/JHN/1"],
    ]);
    // …but not where they already are
    expect(ids("", ctx({ recent: [], here: { book: "MRK", chapter: 1 } }))).not.toContain("start:MRK/1");
  });

  it("empty with no history: the commands, then where to start", () => {
    expect(ids("", ctx({ recent: [] }))).toEqual([
      "action:dark",
      "action:shortcuts",
      "start:GEN/1",
      "start:PSA/23",
      "start:MRK/1",
      "start:JHN/1",
    ]);
  });

  it("searching: commands come after your study", () => {
    const c = ctx({ notes: [{ id: "d", title: "Darkness and light", body: "", anchors: [anchor("JHN", 1, 5)], refs: [], about: null, updatedAt: T }] });
    expect(ids("dark", c)).toEqual(["note:d", "action:dark"]);
  });

  it("rows carry the typed words to bold; a passage its letters and numbers apart", () => {
    expect(buildResults("adop", ctx()).find((r) => r.id === "note:n1")?.match).toBe("adop");
    expect(buildResults("joh", ctx()).find((r) => r.id === "book:JHN")?.match).toBe("joh");
    expect(buildResults("mørk", ctx()).find((r) => r.id === "action:dark")?.match).toBe("mørk");
    expect(buildResults("j3", ctx())[0]).toMatchObject({ label: "John 3", match: "j 3" });
    // Your study on that passage isn't bolded by the reference
    expect(buildResults("rom 8", ctx()).slice(1).every((r) => !r.match)).toBe(true);
  });

  it("a note on several passages shows and opens the one that matched", () => {
    const multi: Note = { id: "m", title: "Adoption", body: "", anchors: [anchor("ROM", 8, 15), anchor("GAL", 4, 5)], refs: [], about: null, updatedAt: T };
    const row = buildResults("gal 4", ctx({ notes: [multi] })).find((r) => r.id === "note:m");
    expect(row).toMatchObject({ href: `/read/GAL/4?note=m&mark=${encodeURIComponent(`note:m:${multi.anchors[1].id}`)}`, detail: "Galatians 4:5 · +1 more" });
  });

  it("a book-name query still finds a topic of that name", () => {
    expect(ids("grace", ctx({ tags: [{ id: "g", name: "job" }] }))).not.toContain("topic:g");
    expect(ids("job", ctx({ tags: [{ id: "g", name: "job" }] }))).toContain("topic:g");
  });

  it("an untitled note shows its first words", () => {
    expect(buildResults("@grace", ctx())[0].label).toBe("Untitled thought about grace");
  });
});

describe("palette results: passages", () => {
  const passages = (input: string, c = ctx()) => buildResults(input, c).filter((r) => r.group === "passage" && r.id !== "written").map((r) => r.label);

  it("'j3': several J books' chapter 3, John first; notes on John 3 follow", () => {
    const rows = passages("j3");
    expect(rows[0]).toBe("John 3");
    expect(rows.length).toBeGreaterThan(2);
    expect(ids("j3")).toContain("note:n2");
  });

  it.each([
    ["joh 3", "John 3"],
    ["jn3:16", "John 3:16"],
    ["john 3 16", "John 3:16"],
    ["3:16 john", "John 3:16"],
    ["1jn 4", "1 John 4"],
    ["first john 4", "1 John 4"],
    ["john 3:16–4:2", "John 3:16–4:2"],
  ])("%s → %s", (input, label) => {
    expect(passages(input)).toEqual([label]);
  });

  it("Danish UI: Danish names and separators", () => {
    const da = ctx({ locale: "da" });
    expect(passages("sl 23", da)).toEqual(["Salme 23"]);
    expect(passages("Åb 21,4", da)).toEqual(["Åbenbaringen 21,4"]);
    expect(passages("1 mos 1", da)).toEqual(["1 Mosebog 1"]);
  });

  it("'3 john': the book first, then John 3", () => {
    const rows = buildResults("3 john", ctx());
    expect(rows[0]).toMatchObject({ id: "book:3JN", group: "books" });
    expect(rows.find((r) => r.group === "passage")).toMatchObject({ label: "John 3", href: "/read/JHN/3" });
    expect(ids("3 john 1")[0]).toBe("passage");
    expect(passages("3 john 1")).toEqual(["3 John 1"]);
  });

  it("a typo: the guess says so, and your words are still searched", () => {
    const c = ctx({ notes: [{ id: "j", title: "jonh 3 notes", body: "", anchors: [anchor("ROM", 1, 1)], refs: [], about: null, updatedAt: T }] });
    const rows = buildResults("jonh 3", c);
    expect(rows[0]).toMatchObject({ label: "John 3", detail: "Closest match" });
    expect(rows.map((r) => r.id)).toContain("note:j");
    // Not scoped to John 3 (a guess): its notes don't show
    expect(rows.map((r) => r.id)).not.toContain("note:n2");
  });

  it("books: worded ordinals and misspelt names", () => {
    expect(ids("first john")[0]).toBe("book:1JN");
    expect(ids("phillipians")[0]).toBe("book:PHP");
    expect(buildResults("phillipians", ctx())[0]).toMatchObject({ label: "Philippians", detail: "Filipperbrevet" });
  });

  it("prefixes still narrow: '>j3' isn't a passage", () => {
    expect(buildResults(">j3", ctx()).some((r) => r.group === "passage")).toBe(false);
  });
});

describe("palette results: margin notes", () => {
  it("found by words: its text, the verse it's on, opening there", () => {
    const row = buildResults("baptism", ctx()).find((r) => r.group === "annotations");
    expect(row).toMatchObject({ id: "annotation:x1", label: "Born of water — baptism?", detail: "John 3:5", href: "/read/JHN/3?v=5" });
    expect(row?.translationId).toBeUndefined();
  });

  it("case- and accent-insensitive", () => {
    expect(ids("ANDEN")).toContain("annotation:x3");
    expect(ids("født")).toContain("annotation:x3");
  });

  it("in another version: names it and opens in it", () => {
    const row = buildResults("shepherd", ctx()).find((r) => r.id === "annotation:x2");
    expect(row).toMatchObject({ detail: "Psalm 23:1 · KJV", href: "/read/PSA/23?v=1", translationId: "kjv" });
  });

  it("a typed passage lists the margin notes on it, after notes", () => {
    expect(ids("john 3")).toEqual(["passage", "written", "note:n2", "annotation:x1", "annotation:x3"]);
    expect(ids("john 3:5")).toEqual(["passage", "written", "annotation:x1"]);
    expect(ids("john 3:6-8")).toEqual(["passage", "written", "annotation:x3"]);
  });

  it("on a passage, this version's come first", () => {
    const c = ctx({ annotations: [ann("k", "kjv one", "JHN", 3, 1, "kjv"), ann("w", "web one", "JHN", 3, 9)] });
    expect(ids("john 3", c).filter((id) => id.startsWith("annotation"))).toEqual(["annotation:w", "annotation:k"]);
  });

  it("Danish reference format", () => {
    expect(buildResults("vand", ctx({ locale: "da", annotations: [ann("d", "vand og Ånd", "JHN", 3, 5)] }))[0]).toMatchObject({
      detail: "Johannes 3,5",
    });
  });

  it("@ narrows to notes and margin notes", () => {
    expect(ids("@shep")).toEqual(["annotation:x2"]);
    expect(buildResults("@born", ctx()).every((r) => r.group === "notes" || r.group === "annotations")).toBe(true);
  });

  it("a long one is clipped around the match", () => {
    const long = `${"word ".repeat(30)}needle ${"tail ".repeat(30)}`.trim();
    const row = buildResults("needle", ctx({ annotations: [ann("l", long, "ROM", 1, 1)] })).find((r) => r.id === "annotation:l");
    expect(row?.label.startsWith("…")).toBe(true);
    expect(row?.label.length).toBeLessThan(100);
  });
});

describe("palette results: marked words", () => {
  const highlights = [
    hl("h1", "For God so loved the world", "JHN", 3, 16),
    hl("h2", "The Lord is my shepherd", "PSA", 23, 1, "kjv"),
    hl("h3", null, "JHN", 3, 3),
  ];

  it("a highlight is found by its marked words: quote, colour, place, opening there", () => {
    const row = buildResults("loved world", ctx({ highlights })).find((r) => r.group === "highlights");
    expect(row).toMatchObject({
      id: "highlight:h1",
      label: "For God so loved the world",
      color: "green",
      detail: "John 3:16",
      href: "/read/JHN/3?v=16",
    });
    expect(row?.translationId).toBeUndefined();
  });

  it("a highlight in another version: names it and opens in it", () => {
    const row = buildResults("lord shep", ctx({ highlights })).find((r) => r.id === "highlight:h2");
    expect(row).toMatchObject({ detail: "Psalm 23:1 · KJV", translationId: "kjv" });
  });

  it("highlights come after margin notes; a typed passage lists the ones on it", () => {
    expect(ids("john 3:16", ctx({ highlights }))).toEqual(["passage", "written", "highlight:h1"]);
    expect(ids("john 3", ctx({ highlights }))).toEqual([
      "passage",
      "written",
      "note:n2",
      "annotation:x1",
      "annotation:x3",
      "highlight:h3",
      "highlight:h1",
    ]);
  });

  it("a highlight without a quote yet: not found by words, labelled by its place on a passage", () => {
    expect(ids("born", ctx({ highlights })).filter((id) => id.startsWith("highlight"))).toEqual([]);
    expect(buildResults("john 3:3", ctx({ highlights })).find((r) => r.id === "highlight:h3")?.label).toBe("John 3:3");
  });

  it("a long quote is clipped around the match", () => {
    const long = `${"word ".repeat(30)}needle ${"tail ".repeat(30)}`.trim();
    const row = buildResults("needle", ctx({ highlights: [hl("l", long, "ROM", 1, 1)] })).find((r) => r.id === "highlight:l");
    expect(row?.label.startsWith("…")).toBe(true);
    expect(row?.label.length).toBeLessThan(100);
  });

  it("a renamed colour: its highlights are found by the name, which the row shows", () => {
    const named = ctx({ highlights, colorLabel: (c) => (c === "green" ? "God speaking" : undefined) });
    expect(ids("god speak", named).filter((id) => id.startsWith("highlight"))).toEqual(["highlight:h1", "highlight:h2", "highlight:h3"]);
    expect(buildResults("shepherd", named).find((r) => r.id === "highlight:h2")?.kind).toBe("God speaking");
    // Plain colour names never match (every "green" highlight would)
    expect(ids("green", ctx({ highlights })).filter((id) => id.startsWith("highlight"))).toEqual([]);
  });

  it("a colour is found by its own name or its plain one, as one row that brings it out", () => {
    const named = ctx({ highlights, colorLabel: (c) => (c === "green" ? "God speaking" : undefined) });
    const row = buildResults("god speaking", named)[0];
    expect(row).toMatchObject({
      id: "color:green",
      group: "colors",
      label: "Focus on God speaking",
      detail: "3 highlights · green",
      filterColor: "green",
      match: "god speaking",
    });
    expect(ids("green", named)[0]).toBe("color:green");
    expect(ids("grøn", named)[0]).toBe("color:green");
    // Unnamed: its plain name; a colour nobody used isn't offered
    expect(buildResults("green", ctx({ highlights }))[0]).toMatchObject({ label: "Focus on green", detail: "3 highlights" });
    expect(ids("blue", ctx({ highlights }))).not.toContain("color:blue");
    // Never on a passage ("god 3" isn't a colour)
    expect(ids("john 3", named)).not.toContain("color:green");
  });

  it("found by its colour's name: five, and all of that colour on asking", () => {
    const many = Array.from({ length: 8 }, (_, i) => hl(`g${i}`, `verse ${i}`, "PSA", 1, i + 1));
    const named = ctx({ highlights: many, colorLabel: (c) => (c === "green" ? "God speaking" : undefined) });
    expect(ids("god speaking", named).filter((id) => id.startsWith("highlight"))).toHaveLength(5);
    expect(buildResults("god speaking", named).find((r) => r.opens)?.label).toBe("Show all 8");
    expect(buildResults("god speaking", named, new Set(["highlights"])).filter((r) => r.group === "highlights")).toHaveLength(8);
    expect(ids("verse", named).filter((id) => id.startsWith("highlight"))).toHaveLength(5);
  });

  it("@ includes highlights", () => {
    expect(ids("@shepherd", ctx({ highlights }))).toEqual(["annotation:x2", "highlight:h2"]);
  });

  it("a margin note is found by its marked words too, shown after its place", () => {
    const a = { ...ann("q", "Love!", "JHN", 3, 16), quote: "For God so loved the world" };
    const row = buildResults("world", ctx({ annotations: [a] })).find((r) => r.id === "annotation:q");
    expect(row).toMatchObject({ label: "Love!", detail: "John 3:16 · For God so loved the world" });
    expect(row?.kind).toBeUndefined();
  });

  it("a pen mark without words: the quote is its label, with a Mark hint", () => {
    const mark = { ...ann("m", "", "JHN", 3, 16), quote: "God so loved" };
    const nullText = { ...ann("n", "", "JHN", 3, 17), text: null as unknown as string, quote: "not to judge" };
    const c = ctx({ annotations: [mark, nullText] });
    expect(buildResults("loved", c).find((r) => r.id === "annotation:m")).toMatchObject({
      label: "God so loved",
      detail: "John 3:16",
      kind: "Mark",
    });
    expect(buildResults("judge", c).find((r) => r.id === "annotation:n")).toMatchObject({ label: "not to judge", kind: "Mark" });
    // Neither words nor quote: labelled by its place
    const bare = ctx({ annotations: [{ ...ann("b", "", "JHN", 3, 2), text: null as unknown as string }] });
    expect(buildResults("john 3:2", bare).find((r) => r.id === "annotation:b")?.label).toBe("John 3:2");
  });
});

describe("Show all", () => {
  const twelve = Array.from({ length: 12 }, (_, i): Note => ({ id: `l${i}`, title: `Love ${i}`, body: "", anchors: [], refs: [], about: null, updatedAt: T }));
  const c = ctx({ notes: twelve, annotations: [ann("a", "love!", "JHN", 3, 16)] });
  const notesOf = (rows: ReturnType<typeof buildResults>) => rows.filter((r) => r.group === "notes");

  it("12 notes on love: 5, then a row that opens the group where it stands", () => {
    const rows = buildResults("love", c);
    expect(notesOf(rows)).toHaveLength(6);
    expect(rows[5]).toMatchObject({ id: "more:notes", group: "notes", label: "Show all 12", opens: "notes" });
    expect(rows[6].id).toBe("annotation:a");

    const all = buildResults("love", c, new Set(["notes"]));
    expect(notesOf(all).map((r) => r.id)).toEqual(twelve.map((n) => `note:${n.id}`));
    // The first new row stands where "Show all" stood
    expect(all[5].id).toBe("note:l5");
    expect(all[12].id).toBe("annotation:a");
  });

  it("not for exactly five, and only for the group that was opened", () => {
    expect(ids("love", { ...c, notes: twelve.slice(0, 5) })).not.toContain("more:notes");
    const both = { ...c, annotations: twelve.map((n, i) => ann(n.id, "love", "PSA", 1, i + 1)) };
    expect(buildResults("love", both, new Set(["notes"])).filter((r) => r.opens).map((r) => r.id)).toEqual(["more:annotations"]);
  });

  it("a passage's notes, books, topics and commands too; never the top row", () => {
    const on = { ...c, notes: twelve.map((n) => ({ ...n, anchors: [anchor("ROM", 8, 28)] })) };
    expect(ids("rom 8:28", on)).toContain("more:notes");
    expect(ids("j", c)).toContain("more:books");
    expect(ids("j3", c)).toContain("more:passage");
    const many = ctx({
      tags: twelve.map((n) => ({ id: n.id, name: n.title })),
      actions: twelve.map((n) => ({ id: n.id, label: n.title, keywords: [] })),
    });
    expect(ids("love", many).filter((id) => id.startsWith("more:"))).toEqual(["more:topics", "more:actions"]);
    for (const q of ["rom 8:28", "j", "j3", "love"]) expect(buildResults(q, on)[0].opens).toBeUndefined();
  });

  it("a prefix asks for one kind: fifty before it is cut, commands never", () => {
    expect(notesOf(buildResults("@love", c))).toHaveLength(12);
    const sixty = Array.from({ length: 60 }, (_, i) => ({ ...twelve[0], id: `s${i}` }));
    expect(buildResults("@love", { ...c, notes: sixty })[50]).toMatchObject({ label: "Show all 60" });
  });
});

describe("what was searched", () => {
  const words = (q: string) => search(q, ctx()).words;

  it("words: yours were, the Bible text wasn't", () => {
    for (const q of ["grace", "love is patient", "@grace", "joh"]) expect([q, words(q)]).toEqual([q, true]);
  });

  it("not under a passage, an impossible one, topics, commands or nothing", () => {
    for (const q of ["rom 8:28", "rom 8", "j3", "rom 99", "#grace", ">dark", "@", "", "  "]) expect([q, words(q)]).toEqual([q, false]);
  });

  it("a topic is written without its #", () => {
    expect(buildResults("#gr", ctx())[0]).toMatchObject({ id: "topic:t2", label: "grace" });
  });
});

describe("matchRanges (bold)", () => {
  const bold = (text: string, q: string) => matchRanges(text, q).map(([a, b]) => text.slice(a, b));

  it("every word a query word starts, all hits, case-insensitive", () => {
    expect(bold("He who doesn't love doesn't know God, for God is love", "god")).toEqual(["God", "God"]);
    expect(bold("Switch to dark view", "sw da")).toEqual(["Sw", "da"]);
  });

  it("only at word starts, as matching does", () => {
    expect(bold("Promise from God", "rom")).toEqual([]);
  });

  it("the longest query word wins on a word", () => {
    expect(bold("God speaking", "g god")).toEqual(["God"]);
  });

  it("accents and Danish letters: ranges in the original text", () => {
    expect(bold("Født af Ånden", "anden")).toEqual(["Ånden"]);
    expect(bold("Født af Ånden", "født")).toEqual(["Født"]);
    expect(bold("Guds kærlighed", "kærl")).toEqual(["kærl"]);
    expect(bold("Café crème", "creme")).toEqual(["crème"]);
    // Decomposed input (a + combining ring) keeps its mark inside the bold
    expect(bold("A\u030Andens frugt", "and")).toEqual(["A\u030And"]);
  });

  it("nothing typed, nothing bold", () => {
    expect(matchRanges("God", "")).toEqual([]);
    expect(matchRanges("", "god")).toEqual([]);
  });
});

describe("helpers", () => {
  it("wordPrefixMatch needs every word to start a word", () => {
    expect(wordPrefixMatch("Switch to dark", "sw da")).toBe(true);
    expect(wordPrefixMatch("Promise from God", "rom")).toBe(false);
  });
  it("plainText drops markdown", () => {
    expect(plainText("**bold** [link](http://x) `code`")).toBe("bold link code");
  });
});

describe("Compare {ref} (#167)", () => {
  const c = () => {
    const base = ctx();
    return { ...base, labels: { ...base.labels, compareRef: (ref: string) => `Compare ${ref}` } };
  };
  it("a typed passage offers Compare under the go-to row", () => {
    const [go, , cmp] = buildResults("rom 8:28", c());
    expect(go).toMatchObject({ group: "passage", href: "/read/ROM/8?v=28" });
    expect(cmp).toMatchObject({ id: "compare", group: "passage", label: "Compare Romans 8:28", compare: { book: "ROM", chapter: 8, verse: 28 } });
    expect(cmp.href).toBeUndefined();
  });
  it("the compare / sammenlign prefix puts it on top (Enter = compare), ranges too", () => {
    const [first, second] = buildResults("compare john 3:14-16", c());
    expect(first).toMatchObject({ id: "compare", compare: { book: "JHN", chapter: 3, verse: 14, endVerse: 16 } });
    expect(second).toMatchObject({ group: "passage", href: expect.stringContaining("/read/JHN/3") });
    expect(buildResults("sammenlign joh 3,16", c())[0]).toMatchObject({ id: "compare", compare: { book: "JHN", chapter: 3, verse: 16 } });
  });
  it("not for a guess, and not when the palette doesn't offer it", () => {
    expect(ids("jonh 3:16", c())).not.toContain("compare");
    expect(ids("rom 8:28")).not.toContain("compare");
  });
});

describe("the phone's search screen (#243)", () => {
  const more = [
    { id: "a3", label: "Third", keywords: [], common: true },
    { id: "a4", label: "Fourth", keywords: [], common: true },
  ];
  const phone = (over: Partial<PaletteContext> = {}) => ctx({ phone: true, ...over, actions: [...ctx().actions, ...more] });
  const lots = [
    { book: "JHN", chapter: 3 },
    { book: "PSA", chapter: 23, page: 1 },
    { book: "ROM", chapter: 8 },
    { book: "GEN", chapter: 1 },
    { book: "MRK", chapter: 1 },
    { book: "ACT", chapter: 2 },
    { book: "EPH", chapter: 2 },
  ];

  it("empty: recently read first (Continue on top, at most 5, not here), then at most 3 commands", () => {
    const rows = buildResults("", phone({ recent: lots }));
    expect(rows.map((r) => r.id)).toEqual([
      "recent:PSA/23",
      "recent:ROM/8",
      "recent:GEN/1",
      "recent:MRK/1",
      "recent:ACT/2",
      "action:dark",
      "action:shortcuts",
      "action:a3",
    ]);
    expect(rows[0].label).toBe("Continue: Psalm 23, page 2");
  });

  it("nothing read yet (or only here): where to start, then the commands — never only commands", () => {
    expect(ids("", phone({ recent: [{ book: "JHN", chapter: 3 }] }))).toEqual([
      "start:GEN/1",
      "start:PSA/23",
      "start:MRK/1",
      "start:JHN/1",
      "action:dark",
      "action:shortcuts",
      "action:a3",
    ]);
  });

  it("a newcomer with a little read: recent, then where to start, then commands", () => {
    const rows = ids("", phone({ recent: [{ book: "JHN", chapter: 3 }, { book: "ROM", chapter: 8 }] }));
    expect(rows.slice(0, 2)).toEqual(["recent:ROM/8", "start:GEN/1"]);
    expect(rows.at(-1)).toBe("action:a3");
  });

  it("“rom 8:28” makes Romans 8:28 the first selectable row", () => {
    for (const q of ["rom 8:28", "rom 8 28", "rom8,28"]) {
      const first = buildResults(q, phone()).find((r) => !r.disabled);
      expect(first).toMatchObject({ group: "passage", href: expect.stringMatching(/^\/read\/ROM\/8\b.*28/) });
    }
  });

  it("desktop keeps its launcher order", () => {
    expect(ids("", ctx({ recent: lots })).slice(0, 2)).toEqual(["action:dark", "action:shortcuts"]);
  });
});
