# Margin notes and notes: what to build

Panel of 41 agents, 2026-12-26, on Marcus's 11 points. Nothing here has been tried in the app. The "print under the line" idea was only tried on a static page (a scratch page, not kept).

**Start from `main`, not from the worktree's commit.** #309 is on main and already did three things: margin notes are shown by default on phones, note text runs up behind the floating buttons (point 10), and the "Insert verse" gap over the keyboard is closed (point 11).

## Owner's decisions, 2026-12-26 (they win over everything below)

- **Danish: "annotering", never "margennote".** Read every "Margennote/margennoter" below as "Annotering/annoteringer". The action may be called "Skriv i margenen".
- **English: "annotation", never "margin note"** (2026-12-26, later the same day). Read every "margin note" below so.
- **Annotations are not part of Notes** (same day): its lists, counts and search have notes only; annotations are found in the text and by the main search. On a passage's page they have their own group, after the notes. The writing box on that page and the unsaved row on Notes are taken out; a button there writes a note that begins with the place. Slice 7 and "Box" below are out of date.
- **Photo card:** a normal button once there are notes; the camera opens at once (done, #311).
- **Where the text prints (row 7, 3.7): both choices were tried on a trial and turned down.** Margin notes stay as they are today. For notes, settled after a third trial: no chip and no bracket; a small page icon after the number of **every** verse a note cites, the whole chapter at the chapter number only. One note opens, several are listed at the icon (built; `reader/note-markers.ts`). It replaces rows 9 and 11 and everything about a note's chip or bracket below. A switch for what shows on the text is a later task.
- **An annotation into a note (row 15): as a strip torn out of the Bible page** (owner picked the look 2026-12-26; how: `open-note-spec.md`, "An annotation in a note"). A copy: it stays in the Bible. For some hours it moved instead (#325); he had not asked for that.


"Vote" counts the three judges (J). The *relation* design arrived empty, so section 3.6 is the judges' ruling plus my wording. No panel has reviewed it.

## 1. The idea

1. A margin note is a short thought beside the words. A note is a page of its own that can gather many verses.
2. What you write is visible where you wrote it, in every translation, and a tap opens the thing you tapped.
3. Notes answers "what have I written on Romans 8?" and lets you write there without opening the Bible text.

**Marcus's 11 points:** 1 → 3.1 · 2 → 3.2 · 3 and 4 → 3.7 · 5 → 3.6 · 6 → 3.3, 3.4 · 7 → row 22 (no; search and the passage page do it; a renamed colour already works as "Jesus speaks", and "Focus on…" shows only that colour) · 8 → 3.9 (in the interface it is a "verse", in Danish "vers"; "reference" stays out) · 9 → rows 17, 18, 20 · 10 and 11 → done on main.

## 2. Decisions

| # | Question | Decision | Vote | Strongest objection |
|---|---|---|---|---|
| 1 | Pill | Highlight · Write in margin · More. Fall back to "Write" only if it doesn't fit at 360px | 3/3 (J2 rejects the fallback) | Freja: a phone shows no margin |
| 2 | X on the pill | Goes; a hidden Close stays for screen readers and keyboard. More gets a visible Close | 2/3; J2 keeps it where it fits | Sofie: older readers look for a way out |
| 3 | New note | Last row in More, for new selections only | 3/3 | Taps design: keep it inside the picker |
| 4 | No notes yet | "Add to note…" is hidden, New note stays last | Split 1–1, J3 silent; simpler chosen | Freja: put New note in its place |
| 5 | Marks | Underline, Circle, Bracket in one row with words. Saved boxes stay | 3/3 | Birthe wanted two |
| 6 | Hairline in More | Yes | 3/3 | DESIGN.md allows it only before a deletion |
| 7 | Where text prints on a phone | Under the printed line that holds the last marked word, once Marcus has read it on an iPhone. If it reads badly: after the verse, for everything. Never a mix, no switch by text size | 3/3 | Ingrid: a sentence of Scripture should not be cut in two |
| 8 | Bracket | Stops at the marked words. The text gets its own short stroke | 3/3 | Placement design: one stroke ties them together |
| 9 | Several notes on a verse | One chip: the title, or "2 notes" | 3/3 | Mads: titles say more than a count |
| 10 | Margin text by default | Visible (done, #309). The switch stays in ⋯ | 3/3 | Text moves once when it loads |
| 11 | Tap a chip | The note, full height, at its title. No jump, no tint | 3/3 | Half height keeps the verse in view |
| 12 | Tapped words carry margin text | Always the margin sheet, with rows for linked notes and the highlight | 3/3 | Menu design: one combined menu for all |
| 13 | Editing on phones | One margin sheet everywhere; read first, visible Edit | 3/3 one sheet; Edit button 2/3 | One tap more to edit |
| 14 | "Show in Bible" from a note | Small bar: Back to note · Close | 3/3 | Elias: the verse list let you step through verses |
| 15 | Annotation → note | **A copy, torn out of the page** (owner picked the look), with Undo | 2/3 for copy; J1 says move | – |
| 16 | "Add to note" | Writes a whole-verse chip last in the note. No exact words | 2/3; J3 keeps the link to an existing highlight | Marking three words then shows a whole verse |
| 17 | Chapter | Never stored silently for a new note. It becomes a visible chip. Exception: a photographed page's own heading ("Leviticus 14") still stores its chapter; the reference stands in the text too | 3/3 | None among the judges |
| 18 | Which books | Every book it cites, plus the one it was put under | 3/3 | Some notes appear under more books than today |
| 19 | Verses in a note | One closed line, no card. "Insert verse" stays visible | 3/3 | Tobias: wants verse text readable there |
| 20 | Desktop notes open by themselves | No. Once opened they stay open. The open panel already follows you: turn to Proverbs and it lists Proverbs. **Disagrees with Marcus**: opening by itself moves the line being read | 3/3 | It is his dream |
| 21 | Count on the reader's Notes button | No | 3/3 | – |
| 22 | Topics | None on passages. On notes, shown only when used | 3/3 | – |
| 23 | Passage page | From the search field in Notes, plus "Choose book and chapter". Highlights last, folded | 3/3 on the page and the order | iOS designer: Search is the door |
| 24 | Long thoughts | A verse saves a margin note, a chapter saves a note. Length never switches it silently. At the 500 limit the box offers "Continue as a note" | Split: J1 no switch, J2 switches at 500, J3 silent; simpler chosen | One more choice at the limit |
| 25 | Other translations | Margin notes show at the verse's end, with the version named | 3/3 | – |
| 26 | Colour list, Colours group | Not now. "Focus on…" stays | 3/3 | Most of the panel wanted it later |
| 27 | Danish word | margennote / Skriv i margenen, **if Marcus agrees** | 3/3 | `da.ts` records "annotering, not margennote" as his choice |
| 28 | Photo card | Smaller once something is written, **only if Marcus agrees**. Search moves above it either way | 3/3 | It is his recent design |

## 3. Behaviour

Danish below assumes a yes to question 1. All Danish needs a native check.

### 3.1 Pill (phone)

| Button | en | da | Does |
|---|---|---|---|
| Highlighter + colour dot | Highlight | Fremhæv | last colour, at once (as now) |
| PenLine | Write in margin | Skriv i margenen | margin sheet, writing, keyboard up |
| Ellipsis | More | Mere | drawer 3.2 |

- `px-2.5`, max width `100vw - 1rem`. Words are never cut. Large text wraps to more rows; icons and the dot stay.
- If the full label doesn't fit on one row at 360px and normal text: **Write / Skriv**, everywhere on phones. Danish and English are judged separately.
- A tap beside the words closes. The hidden button "Close / Luk" shows on focus.
- `menu.selected`: "Selected: {{ref}}. Highlight, Write in margin, More, Close." / "Markeret: {{ref}}. Fremhæv, Skriv i margenen, Mere, Luk."
- First-use hint: "Tap a word to mark it or write." / "Tryk på et ord for at fremhæve det eller skrive." (A tap on a plain word selects it; holding is only needed on words that already carry something.) It replaces today's hint and goes for good after the first mark or note. On desktop: "Select words to mark them or write." / "Markér ord for at fremhæve dem eller skrive."

### 3.2 More (new selection)

```
                                      ✕ Close
 ●  ●  ●  ●  ●  ●
 Add to note…           Tilføj til note…
 Compare translations   Sammenlign oversættelser
 Copy                   Kopiér
 ─────────────────────────
 Underline   Circle   Bracket      Understregning · Ring · Klamme
 New note               Ny note
```

- Everything is visible at normal text size on a 667px-high phone. Raise the height cap to fit. Large text scrolls.
- Marks: three equal cells, 56px high or more, icon over word. They become rows when a word doesn't fit.
- "Add to note…" is hidden while there are no notes (row 4).
- Opened by a screen reader without the pill: "Write in margin" comes first.
- The selected words stay visible above the drawer.

**Desktop menu:** same order, with "Write in margin" (`m`) under the colours. Keys: `a` Add to note (new), `p` Compare, `c` Copy, `n` New note. `m` must also work on a highlight; today it does nothing there. No Close button.

**Box** leaves the menus and the desktop pen. A saved box draws as today; its own menu shows Box as a fourth, chosen cell until another is picked. Pen keys become 1–4: With text, Underline, Circle, Bracket.

### 3.3 What a tap opens

| Tapped | Phone | Desktop |
|---|---|---|
| Chip, one note | note sheet | note beside the text (as now) |
| Chip "2 notes" | short list, then the note | dropdown, same rows |
| Margin text, or words that carry it | margin sheet | editor in the margin; without margins, the sheet's content in the anchored panel |
| Bracket of a margin note | margin sheet | as now |
| Highlight | menu: Open rows · colours · Write in margin · Add to note… · Compare · Copy · **Remove highlight / Fjern fremhævning** | same |
| Mark without text | menu: Open rows · marks · Write in margin · Add to note… · Compare · Copy · **Remove mark / Fjern pennestreg** | same |
| Highlight + mark without text | one menu with both: Open rows · colours · marks · the four actions · both Remove rows | same |
| Words linked only to a note | as today: exact words open it; a whole-verse link leaves the tap to selecting | as today |
| Plain word | selects it | nothing |

- Holding any word still selects it, ink or not.
- "Add to note" from a highlight puts it in as a strip torn out of the page, with the mark or annotation the same menu shows; a mark alone puts in the verse (`open-note-spec.md`, 2026-12-26).
- "Write in margin" on a highlight uses the highlight's words. The colour stays.
- A highlight's menu loses its "New note" row. There, on a mark and in the margin sheet, the picker has New note first, so the row to the picker shows even when there are no notes yet.
- On a mark without text it adds the text to that mark.
- Bracket on a phone: an invisible strip from the screen edge to the text, 44px high or more. It never covers words, reacts to taps only, and the smallest span wins. Screen readers get the text button instead; a bare mark gets a hidden button "Bracket, John 3:2–3" / "Klamme, Johannes 3,2-3".

### 3.4 Note sheet (phone)

- Opens full height at the title, keyboard down. The page behind does not move.
- Close, swipe down, Back and a tap above all return to the same line. Focus returns to the chip.
- **List:** heading "Notes on {{ref}} / Noter til {{ref}}". Rows of 56px or more: title, then one line of plain text. The note opened from it says "‹ 2 notes / ‹ 2 noter" instead of Close. Back returns to the list; a swipe goes straight to the text.
- **"Show in Bible"** folds the note to a bar over the text; the tab row hides:

```
 Romans 5:8        [ Back to note ]  [ Close ]
                     Tilbage til noten   Luk
```

  Back to note, or Back on the phone, gives the note where you left it. Close returns to the line you came from, unless you scrolled. In another chapter, you stay there. The bar is announced and takes focus.
- Drawer steps: `[full]` normally, `[bar, full]` only while a verse is shown. The bar exists: large text already folds the note to "Back to note" alone (`peekPoint` in `note-drawer.ts`), and its height already changes while open. Going from one step to two while open is untested. **If that fails, keep today's 45% drawer for "Show in Bible" only.**

### 3.5 Margin sheet (phone: reader, passage page, book page)

```
 Margin note · John 3:2–3                 ✕ Close
 Born of water: what does he mean?
 [ Edit ]
 Open: On love
 ●  ●  ●  ●  ●  ●        Remove highlight
 Add to note…
 Underline  Circle  Bracket
 Delete
```

| Part | en | da | When |
|---|---|---|---|
| Heading | Margin note · {{ref}} | Margennote · {{ref}} | always |
| Edit | Edit | Redigér | saved text |
| Field | Your margin note… | Din margennote… | writing |
| Buttons | Cancel · Save | Annullér · Gem | writing; the rows give way |
| Linked note | Open: {{title}} | Åbn: {{title}} | one row per note |
| Colours | – | – | the tapped word is highlighted |
| Add to note | Add to note… · Add to note | Føj til note… · Føj til note | no note open: the list · a note open: straight into it |
| Marks | – | – | made in the translation being read |
| Delete | Delete | Slet | always |

- Tapping the text also edits, but Edit is the visible way.
- While writing, a tap outside or a swipe down saves, as today. Say "Saved / Gemt". Only Cancel and Esc throw words away.
- Emptying the text and saving removes the text and keeps the mark: "Text removed, the mark stays · Undo" / "Teksten er fjernet, stregen bliver · Fortryd".
- Delete removes text and mark: "Margin note deleted. You'll find it under Recently deleted · Undo" / "Margennote slettet. Den ligger under Senest slettet · Fortryd".
- **500 characters:** the field stops there; the last 50 are counted down. (Today the field has no limit and the server refuses the save.) At the limit: **Continue as a note / Fortsæt som note**. It opens a new note with the verse chip and the text; nothing is saved in the margin.
- The writing field stays in `chapter-text`'s static code and is focused inside the tap, or iOS won't raise the keyboard. The other rows load lazily.
- **Failed save:** the words stay on the device: "Not saved yet. Kept on this phone. · Retry" / "Ikke gemt endnu. Ligger på denne telefon. · Prøv igen" (desktop: "on this device / på denne enhed"). They are tried again when the connection returns and when the app opens. Until then they are listed at the top of Notes (3.10).

### 3.6 Margin note and note

- The sentence, on the empty Notes page and in help: "A margin note stands beside the words. A note is a page of its own and can gather many verses." / "En margennote står ved siden af ordene. En note er sin egen side og kan samle mange vers."
- PenLine always means margin; the page icon always means note.
- **Add to note…** opens the picker, New note first. The annotation goes in as a strip torn out of the page and stays in the Bible: "Annotation added to On love · Open · Undo" / "Annoteringen er føjet til On love · Åbn · Fortryd".
- I merged "Make it a note" and "Add to note…" into this one row: the picker starts with New note.
- **Picker** (also for "Add to note…"): search field, **New note / Ny note**, then notes with the latest edited first. Rows 44px or more. From a new selection it has no New note row, since More already has it; from everywhere else it has. The keyboard stays down until the field is tapped.

### 3.7 Where the text and the chip stand

**Phone, and desktop panes without page margins.** One rule: under the printed line that holds the last marked word.

| Case | Result |
|---|---|
| One word or one line | under that line; the sentence goes on below |
| Whole verse, or a note's verse reference | under the verse's last line |
| Several verses, ending mid-verse | under the line of the last marked word |
| Several on one line | text order by last word; same word: margin notes (oldest first), then the chip |
| Several notes ending in one verse | one chip, under the furthest last word |
| Longer than three lines | cut, with "Show all / Vis hele"; opens the sheet |
| Poetry | the same, at the indent of wrapped lines |
| Beside the big chapter number | under the line, below the number. The next lines then start at the left edge, so these few break differently |
| Note on a whole chapter ("Romans 8") | chip after the chapter's last verse, **no bracket** (today's code would bracket the whole chapter) |
| Note on verses that run into the next chapter | in each chapter, under the last verse of its part |
| Written in another translation | under the verse's last line, "Hello · WEB", no bracket or mark |
| That verse is missing here | not in the text; still in Notes |
| Last line of a desktop page | first on the next page |

- **Margin text:** Literata italic, note blue, 0.85em, indented 0.75rem, with its own short stroke.
- **Chip:** same left edge, page icon, title up to the row's width, otherwise "…".
- Targets are 44px high without taking taps from the words.
- Lines above never move and the page never scrolls by itself, also when margin notes load after the text or are saved.
- The first saved margin note is tinted for one second. No motion with reduced motion.
- Screen readers: the verse number still reads the whole verse in one go and adds "margin note: Hello". The text is a button: "Margin note, John 3:2–3: Hello".
- How: the text is a full-width left float (`clear: both`) right after the word, in a paragraph that is `flow-root`. The WebKit picture shows it standing between two lines, also for several on one line. In poetry it runs out over the right edge there: its width must leave out the indent. That the other lines break the same is still to be checked in the reader (slice 4).
- `noteMarksInChapter` keeps one mark per note and **start** verse. A note with both "Romans 8" and "Romans 8:1" would lose one. Whole chapters must be kept apart from that rule.
- A note's brackets on verses stay as today.
- `in-text-prints.ts` has one constant, `PRINT_AFTER = "line" | "verse"`, so the answer to question 2 changes one line.

**Desktop with margins:** text and chip start level with the bracket's first line, on the same side (outer side; right when there is one column). Margin note first, chip below, no overlap. Boxes the reader has dragged or resized stay where they are.

How boxes share a margin (built, `reader/margin-layout.ts`; worked out on every page, never stored):

- Boxes nobody placed stand in text order, 6px apart, as near their own words as there is room, around the placed ones. Two on one line move half each. Two chapters on one page share the rule.
- More than the page is high: all are held to the same number of lines, the most that fits, ending in "…". Pointed at or focused, a box shows whole, lifted over the others; a click opens it as always. Only when one line each is too much may they touch.
- While one box is dragged the others wait; they make room when it is dropped.
- Arrows go up and down in the margin only, and across the text only in the gap between two lines. In text order they don't cross. Several on one line part over and under it. A box dragged onto the text keeps its free arrow.

**Switch:** "Margin notes / Margennoter" in ⋯ hides margin text, not chips. Someone who switched it off keeps it off. Saving a margin note turns it on. While off, brackets and marked words still open the sheet.

### 3.8 Add to note

1. The verse is added as a chip in a new last paragraph. No Bible text is stored.
2. "Romans 5:8 added to On love · Open · Undo" / "Romerbrevet 5,8 føjet til On love · Åbn · Fortryd". It names the verse because half a marked verse becomes a whole one.
3. Already there: nothing is added. "Romans 5:8 is already in On love · Open" / "Romerbrevet 5,8 står allerede i On love · Åbn".
4. The note is open on this device: insert through its editor, so unsaved words survive.
5. Undo puts the old text back; if the picker made a new note, it deletes that note. If the note has changed since: "The note has changed since. · Open" / "Noten er ændret siden. · Åbn".
6. **New note** from a selection starts with the chip, cursor on the line below, no book stored. From the reader's panel beside Romans 8 it starts with a "Romans 8" chip. From a book page it has no chip and gets that book. Closed untouched, it disappears.

### 3.9 A note's page

```
‹ Notes                                  ⋯
On love
Love is what God does before…
He gave [John 3:16].

Verses in this note · 4  ⌄       Insert verse
love   hope
```

- "What is this note about?" goes from every note. A paper note keeps its photo row.
- **Verses in this note / Vers i denne note:** a button with an open/closed state, small and muted at normal contrast, no card. Closed. Opened: reference, the whole verse, ⋯, and the credit line. No Bible text is fetched while closed.
- It starts open if a verse was attached earlier but isn't in the text; that row offers "Put in the text / Sæt ind i teksten". No verses: only the button.
- **Insert verse / Indsæt vers** replaces "+ Verse", here and in the writing tools.
- **Topics** show only when the note has some; a tap filters Notes. Otherwise ⋯ has "Add a topic / Tilføj et emne".
- **⋯:** Scan paper note · Add a topic · Put under a book… / Læg under en bog… (or "Under Romans · Change" / "Under Romerbrevet · Skift") · Open in Notes · Delete.
- The book picker has books and "No book / Uden bog". No chapters. Picking the same book again keeps a stored chapter.

**Where it stands:** under every book it cites and the book it was put under. "Mentioned in other notes" goes. Nothing at all: "No book / Uden bog". Stored chapters still count for the order and on that chapter's page.

**Paper:** the heading on the page still sets the place. A photo started beside a chapter still sends the chapter, because "v. 5" on the page is read from it, but **stores the book only** (`compose.ts`). "Which book is this page about?" is asked only when there is no starting book, no place in the heading and no verse on the page.

### 3.10 Notes home, book page, passage page

**Home:** title, unsaved words (if any), search field, "Choose book and chapter", the two ways in, list.

- Field: "Find a verse or a word / Find et bibelvers eller et ord". It also shows when there are no notes yet.
- "rom 8 28", "Rom 8,28" or "romerne 8" gives one row over the ordinary hits: "Romans 8:28 · 2 written" / "Romerbrevet 8,28 · 2 skrevet". Go opens the first row. Unclear input gives up to 3. A book name opens the book page.
- **Choose book and chapter / Vælg bog og kapitel** opens the reader's chooser and leads to the passage page.
- Word search, All notes, the book list and the book page include margin notes.
- Counts are separate: "2 notes · 5 margin notes" / "2 noter · 5 margennoter".
- **Unsaved:** "Not saved yet · Romans 8:28" / "Ikke gemt endnu · Romerbrevet 8,28", with Retry / Prøv igen and Open / Åbn.

**Passage page:** `/notes?book=ROM&chapter=8&verse=28` (also `28-30`; without `verse` = the chapter)

```
‹ Romans
Romans 8:28
We know that all things work together…      (verse pages only)
WEB · Public domain
[ Write in margin…                    Save in margin ]
On this verse
The rest of Romans 8
Highlights · 3  ⌄
Read Romans 8
```

| en | da |
|---|---|
| On this verse / Whole chapter / The rest of Romans 8 | Til dette vers / Hele kapitlet / Resten af Romerbrevet 8 |
| Highlights · 3 | Fremhævninger · 3 |
| Read Romans 8 | Læs Romerbrevet 8 |
| Save in margin / Save as note | Gem i margenen / Gem som note |
| Nothing written here yet. | Du har ikke skrevet noget her endnu. |
| Romans 8 has 39 verses. | Romerbrevet 8 har 39 vers. |

- The numbers in the address are those of the translation being read. Verses across two chapters ("Rom 8:28–9:5") open the first chapter's part. A chip made here is stored in canonical (English) numbers.
- Notes, margin notes and highlights come from the three "all" lists that exist (`/api/notes`, `/api/annotations`, `/api/highlights` without a query), placed through the verse-number map. No new route.
- Verse page: this verse first, then the rest of the chapter. Chapter page: Whole chapter, then verse order. A note appears once, at its first verse in the chapter.
- Whole chapter = a note with a chapter chip, or with that chapter stored.
- Margin rows show up to three lines and always the words "Margin note"; written in another translation, its name too. A tap opens the margin sheet; on desktop it edits in the row.
- Highlights and bare marks come last, folded.
- **Box, verse page:** saves a margin note on the whole verse in the reading translation. **Chapter page:** saves a note that starts with a "Romans 8" chip. The button is always visible, off until there are words. No verse field.
- Nothing written on the verse yet: the cursor starts in the box, if you came from the field (the keyboard is up already; iOS won't raise it by itself). From "Choose book and chapter" it takes a tap. Otherwise the keyboard stays down. After Save the box empties, the row appears below and "Saved" is announced.
- (a) Write on Romans 8:28: Notes, field, type, Go, write, Save = **4 taps**, 5 if something is there. (b) See Romans 8: **3 taps**.

**Reader's Notes panel:** margin notes join the groups in verse order, and the chapter heading opens the passage page.

### 3.11 Search

- **Show all {{n}} / Vis alle {{n}}** is the last row of a group with more than 5. It opens in place; new letters fold it. Focus moves to the first new row and the count is spoken.
- Under every word search: "In what you wrote and marked. The Bible text can't be searched yet." / "I det du har skrevet og markeret. Bibelteksten kan ikke søges endnu."
- A passage search gets one row, "What you wrote on Romans 8:28" / "Det du har skrevet til Romerbrevet 8,28", to the passage page.
- "Focus on…" stays. Topics lose "#" in the row; typing `#` still works.

## 4. Data and API

**No table or column changes, so no migration.** `contour`, `note_anchor`, `note_ref`, `about_*` and `passage_tag` stay as they are.

| Change | Contract | Installed app versions |
|---|---|---|
| `GET /api/annotations?translation&book&chapter&everywhere=1` | Today's rows, plus rows **with text** from other translations that land in the chapter through the verse-number map (reuse `candidateChapters` and `refTouchesChapterIn` in `chapter-scope.ts`) | They don't send `everywhere` and get exactly today's answer. This must be opt-in: an old app would draw another translation's word positions on the wrong words |
| `POST /api/annotations` takes an optional `id` (uuid) | Same id again from the same user: the existing row, nothing written; if its text differs from what you now have (edited before the retry), the app follows with a `PATCH`. Another user's id: 409 | No id: the server makes one, as now |
| `Annotation.updatedAt` in every reply | ISO time | An extra field, ignored |
| `POST /api/notes/:id/verses` `{ ref: "bible:ROM.5.8", text? }` | `ref` in canonical (English) numbering; `text` up to 500, saved as plain text. Locks the row, appends, rebuilds `note_ref`. Returns `{ note, added, previousBody }`. The same ref cited and no `text`: `added: false`. The note already ends in this very chip and text: `added: false`, so a retry can't double it. Over 100,000 characters: 400 | New route. `POST` and `DELETE :id/anchors` stay for good; anchors made there are still drawn and listed |
| `shelvesOf` = books cited + `about.book`; `mentioned` removed | `packages/shared/src/note-place.ts`; only the web uses it | An older app groups the same data by the old rule. Harmless |

**Undo** of Add to note = `PATCH /api/notes/:id` with `previousBody` and `baseUpdatedAt: note.updatedAt`.

**Rules for the client**
- Rows whose `translationId` isn't the one being read must be kept out of: word positions, ink drawing, the eraser and the mark row. (`useQuoteBackfill` already skips them.)
- An untouched new note that holds only a chip: today only a note with no text counts as abandoned (`freshNotes`, `noteHasContent`), so this needs its own check. Save an empty body, then delete. Then Recently deleted doesn't list it (it skips blank notes) and the API needs no change.
- New web against the old API during a deploy: unknown body fields are dropped and the extra query is ignored. Only `/verses` is missing. Deploy the API first.
- An app with the note open when another device adds a verse gets today's "changed elsewhere" question.
- `marginNotes` in localStorage: shown unless `"0"`, as on main. Nothing to change.
- Unsaved margin words: `marginDraft:<user>:<id>`, handled like `note-drafts.ts` (per user, 30 days, cleared on sign-out). The id is the one sent to the server, so a retry can't save twice.
- The passage page shows Bible text: `useFumsView` and the credit line.

## 5. Files

`apps/web/app/` unless another root is given. **Bold** = new.

| File | Change | Slice |
|---|---|---|
| `reader/paginated-chapter.tsx` | full note, no page movement, bar, new note with chip, Add to note | 1, 5, 6 |
| `reader/note-drawer.ts` + test, `note-panel.tsx`, `note-panel-body.tsx`, `references-overview.tsx` | remove the peek; bar; later the quiet end and ⋯ | 1, 6 |
| `reader/chapter-text.tsx` | list, sheet, menus, prints, picker | 1–6 |
| `reader/word-click.ts` + test | margin text wins (today a linked note makes it a list); highlight under a mark is returned too | 2, 3 |
| **`reader/margin-sheet.tsx`** | the lazy rows; the field stays static | 2 |
| **`lib/margin-drafts.ts`** + test | unsaved words | 2, 5 |
| `reader/annotation-editor.tsx` | desktop only; 500 limit | 2 |
| `reader/selection-pill.tsx`, `selection-menu.tsx`, `tool-palette.tsx`, `shortcuts-dialog.tsx` | pill, More, three marks, keys | 3 |
| **`reader/in-text-prints.ts`** + test | what prints after which word | 4, 5 |
| `reader/annotation-marks.tsx`, `ink-geometry.ts`, `note-marks.ts`, `app.css` + tests | strips (2), bracket, chip (whole chapter too), desktop level | 2, 4 |
| `reader/use-annotations.ts` | client id, `everywhere`, add/edit report success, a failed "all" load shows an error | 2, 5, 7 |
| `apps/api/src/annotations/*`, `packages/shared/src/anchor.ts` | `id` (2), `everywhere` (5), `updatedAt` (7) | 2, 5, 7 |
| **`reader/note-picker.tsx`**, `reader/use-notes.ts`, `chapter-spill.tsx` | picker, addVerse, Undo, discard | 6 |
| `reader/note-extras.tsx`, `note-editor.tsx`, `notes/about-picker.tsx`, `about-row.tsx`, `notes/new-note-choice.tsx` | quiet end, topics, books only | 6 |
| `apps/api/src/notes/*`, `apps/api/src/paper/compose.ts`, `paper/use-checks.ts`, `packages/shared/src/note-place.ts` + tests | `/verses`, paper question, shelves | 6 |
| **`notes/passage-list.ts`** + test, **`passage-page.tsx`**, **`margin-row.tsx`** | passage page | 7 |
| **`notes/passage-composer.tsx`** | the box | 8 |
| `routes/notes.tsx`, `notes/list-view.ts`, `notes-home.tsx`, `book-page.tsx`, `book-shelves.ts`, `list-parts.tsx`, `tour-steps.ts` | field first, passage view, margin notes, unsaved row, tour | 5, 6, 7 |
| `reader/book-notes-panel.tsx` | no "mentioned", no Topics group; margin notes | 6, 7 |
| `palette/palette-results.ts`, `use-search.tsx` + tests | Show all, closing line; passage row | 9, 7 |
| `locales/*` | words, with the word list in `da.ts` | all |
| `docs/DESIGN.md`, `docs/phone-tabs-spec.md`, `docs/paper-notes-spec.md`, `CLAUDE.md` | hairline exception; bar; About rule; words | 3, 1, 6 |

## 6. Slices

**For every slice:** test, typecheck, lint and `bundle:check` are green (`/read` has 0.1 KB left, so removals go first). Look at it in WebKit at 320 and 390px, 100% and 200% text, en + da, dark + light. Nothing is cut off or covered by the tab row.

| # | Slice | Needs | Shares files with |
|---|---|---|---|
| 1 | See what you wrote; a tap opens the note | – | 2–6 |
| 2 | Margin sheet | – | 1, 3–6 |
| 3 | Pill, More, words | 2; question 1 for the Danish words | 1, 2, 4–6 |
| 4 | Text at its words | question 2 | 1–3, 5, 6 |
| 5 | Every translation; nothing lost | 2, 4 | 1–4, 6; `routes/notes.tsx` with 7 |
| 6 | Note page, Add to note | 2 | 1–5; `book-notes-panel.tsx`, `routes/notes.tsx`, `book-page.tsx`, `tour-steps.ts` with 7 |
| 7 | Margin notes in Notes; passage page | 2 | 5, 6 (as above); 9 |
| 8 | Writing box | 5, 7 | 7 |
| 9 | Search | – | 7 (`palette/*`) |

**Slices 1–6 all touch `chapter-text.tsx` or `paginated-chapter.tsx`: build them one after another.** Slice 9 can go beside any of 1–6. Slice 7 matters most to the paper-Bible reader: start it beside 3 or 4, once 2 is in. It must then be merged before 5 and 6 begin, or after both.

Show slices 1–3 to a few real readers before building on.

**1. See what you wrote; a tap opens the note**
- A new user saves "Hello" and sees it; someone with `marginNotes = "0"` doesn't (works on main; must stay so).
- Margin notes that load late don't move the line being read.
- Tap a chip, then close: `scrollTop` is unchanged. One swipe closes. The keyboard stays down.
- "2 notes": Back goes note → list → text.
- "Show in Bible" gives the bar (or today's drawer if the steps can't change; write down which).

**2. Margin sheet**
- The keyboard comes up from the tap on a real iPhone. Saved text opens for reading.
- Words with margin text, a highlight and a note: the sheet shows all three, and Remove highlight keeps the text.
- Character 501 can't be typed. "Continue as a note" loses nothing.
- Save with the network off, close the app, open the same words again: the text is there. A retry after a lost answer makes one row, also when the text was edited in between (API `id`, this slice).
- A tap on the bracket opens the sheet; a tap on a word beside the strip doesn't.

**3. Pill, More, words**
- The pill is one row at 360px in both languages, or the fallback is used.
- More shows everything without scrolling at 375×667.
- No menu offers Box. A saved box still draws and can be changed.
- No old words are left in either language, spoken text included.

**4. Text at its words**
- First an unmerged build on dev.biblestdy.com with `?print=line` and `?print=verse`. Marcus reads John 3 with six margin notes, one on a single word mid-sentence, on his iPhone. His answer sets the constant; the query goes.
- Line breaks are the same with and without margin notes, except beside the chapter number. Check prose, poetry (Psalm 23) and paged columns; nothing runs past the right edge.
- A note with "Romans 8" and "Romans 8:1" shows both: one after verse 1, one after the last verse, no bracket down the chapter.
- "Hello" on John 3:2–3a stands under the last marked line. A margin note and a chip on the same whole verse share a left edge.
- Desktop: both start level with the bracket. Dragged boxes haven't moved.
- One picture with highlight, underline, bracket, margin note and chips together still reads as Scripture first.

**5. Every translation; nothing lost** (built 2026-12-26: `reader/margins-elsewhere.ts`)
- Written in WEB, read in KJV: at the verse's end, "· WEB". Editing it there changes the same row. Its stored `quote` is untouched.
- A verse numbered differently in Danish lands right (Malachi 4:5 = Danish 3,23).
- The request without `everywhere` answers as before (API test).
- A failed save is on top of Notes and goes when it succeeds.

**6. Note page, Add to note**
- Add Romans 5:8: the chip is last in the text, also when the note is open with unsaved words. Undo restores it. Adding it again adds nothing.
- An old note with only attached verses starts with the list open, and none are lost.
- "On love", begun at John 3:16 and citing Romans 5:8, stands under both.
- A photographed page with a verse but no heading isn't asked about. One started beside Romans 8 still reads "v. 5" as Romans 8:5.
- Add to note: the annotation is the same before and after, saved or not. Undo takes the strip out, and leaves a note alone that was written in since.
- A new note closed untouched leaves nothing in Notes or Recently deleted.

**7. Margin notes in Notes; passage page** (built 2026-12-26, with the unsaved row of 5)
- "rom 8 28", Go: everything on Romans 8:28 from every translation, then the rest of the chapter.
- A book with only margin notes is in the list.
- A note citing Romans 8 only in its text is found, and so is one with only that chapter stored.
- A failed load says so; it never looks empty.

**8. Writing box** (built 2026-12-26)
- From Notes: four taps to a saved thought on Romans 8:28. It stands in the reader at that verse, in any translation.
- Offline: the words stay in the box and at the top of Notes.

**9. Search**
- 12 notes on "love": 5, then "Show all 12". The next letter folds it.
- The line about the Bible text stands under word searches only.

## 7. Turned down

| What | Why |
|---|---|
| Bracket stretched to the text | claims words nobody marked |
| Two titles as chips, "+2" | crowds Scripture; a count matches the list |
| Jump to the citing paragraph | the editor loads late and would flicker |
| Combined menu when there is margin text | an extra step |
| Moving a margin note into a note | can look like loss; one judge disagrees (question 3) |
| Exact words on a note's chip | margin notes do that |
| A note replacing the margin note past 500 characters by itself | same action, two results |
| Verse field on the passage page | the heading names the verse; for another verse, type it |
| Topics on passages, colour list, Colours group | nobody has asked; search covers it |
| Notes opening by themselves; a count on the button | moves the text; would disagree with the book page |
| Recent-passage rows, arrows between verses | add if people miss them |
| Removing old chapter topics | count the live rows first |
| Later jobs | Bible text search, export, full offline sending |

## 8. Questions for Marcus

1. **"Margennote / Skriv i margenen" in Danish?** Your word list says "annotering, not margennote". All three judges would switch. Without an answer the Danish words stay as they are.
2. **Under the line or after the verse?** Read the test page in slice 4 on your iPhone, then choose.
3. ~~Copy or move, when an annotation goes into a note?~~ A copy. The owner picked the look ("torn out"), not this by itself.
4. **May the yellow photo card shrink to a normal button once something is written?** Without an answer it keeps its size, under the search field.
