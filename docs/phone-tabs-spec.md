# Phone tabs: spec

Decided 2026-12-25: a 14-voice panel voted, Marcus picked from three working mockups (base A, mixed with parts of B and C). Where this section and the text below disagree, this section wins.

## What Marcus picked

- **Bottom row (from C, in A's material and gold).** Two floating pieces with 8 between, both 60 high, together 16 from the left and right screen edges (12 below 360 wide), bottom edge at `--corner-bottom` (never under 24).
  - Left: a capsule with three tabs in the order **Read, Notes, Settings**; corner 30, 4 padding inside. The tab you are on is wide and shows icon and word side by side (icon 22, 6 between, word Geist 14/600, 13 below 360 wide; it takes the room that is left). The other two are icons only (24), 72 wide each (48 at 320). With large text the word grows to at most 16, and only where it fits. If the word can't fit beside its icon ("Indstillinger" at 320), it stands *under* the icon at 11-12, never cut.
  - Right: a round **Search** button, 60 x 60, icon 24. A link to `/search`, not a dialog. The keyboard stays down.
  - On the Search page no tab in the capsule is current: three icons in equal slots. The round button is the marked one: a 52 round inner piece.
  - Every icon has its spoken name. The three tabs and Search are links in one navigation landmark, `aria-current="page"` on the current one.
- **Material: frosted glass (owner's pick "E iPhone", 2026-12-26; replaces 84% solid, which never blurred on an iPhone).** `--glass` 42% light / 48% dark, blur 14, saturation 180%, half-pixel light edge (`--glass-edge`); the marked tab is a tint in the glass (`--glass-on`), quiet icons a step stronger (`--glass-quiet`). Solid for reduced transparency / more contrast; a real 1px border in forced colours. Fades behind it are eased over about 90px: a shorter one shows as a line.
- **Tab you are on (A).** Inner capsule 52 high, corner 26, `--wash-down` in dark, `--wash-press` in light. Filled icon in `paper-accent` (gold on Paper, near-black/near-white on Clean), word in full foreground. Others: line icon, muted-foreground. When you change tab the inner piece glides to it in 280ms, the icons move over, and the word fades in (owner, 2026-12-26). To and from Search the piece fades. Changing tab never slides the page; opening one from a list does (`lib/swipe-back-page.ts`). Nothing moves with reduced motion.
- **Top of Read (A).** Left: two separate 44-high capsules with 8 between: "John 3" + small chevron (Literata 17/500, 14 side padding), then "NIV" (Geist 14/500, muted-foreground, 14 side padding). Right: round 44 button with an ellipsis, spoken "This chapter". `--glass`, `shadow-control`.
- **Text near the bars: fades (owner, 2026-12-26; replaces the sharp edge picked first).** Text sinks into the page's colour: at the bottom from 24 over the row, half gone at its top edge, nearly gone at the screen's edge; at the top of Read from 16 under the capsules up to the clock. Short enough that the first and last lines of a page are never pale. Tried on real text, sharp letters cut off by the pieces looked untidy.
- Capacitor's native fingerprint must not change (no new native plugin or config): installed apps would stop getting updates. Android's Back is done in web code as far as that reaches.
- Desktop and wide screens stay as they are.

## Rules for every phone screen

SHARED BY ALL THREE DIRECTIONS. Values are px at 100% text. Colours are token names from app.css. Draw on a 390 x 844 phone with a status bar: --safe-top 47, --safe-bottom 34. Also check 320 wide and 200% text. Show Paper dark and Paper light for every screen, and one Clean light and one Clean dark picture of Read.

WHO GETS IT. Width below 640 only. From 640 up, and on phones held sideways that are wider than that, today's top bar and layout stay. The next-chapter button stands at the end of all scrolling text, also on wide screens with very large text, because the old bottom bar goes there too.

FOUR PLACES, each with its own address: Read, Search, Notes, Settings. Danish: Læs, Søg, Noter, Indstillinger. A tab never opens a drawer. The tab bar is always there and never hides or shrinks on scroll.

TAB BAR
- A full capsule that floats, 16 from the left and right screen edges (12 below 360 wide).
- Bottom edge at --corner-bottom (34 on this phone, never under 24). Android adds 8 above the system buttons.
- 4 of padding inside. An inner capsule marks the current tab and fills its slot, so it stands 4 from the bar's edge all round, as in Messenger.
- One faint edge line and a soft shadow: shadow-float, which has both built in. No other border.
- Drawn in web code, the same on iPhone, Android and in the browser. No native glass: nobody on the panel asked for it.
- Fully solid (bg-float at 100%, no blur) when the phone asks for less transparency or more contrast. A real 1px border in high-contrast mode.
- Layer 30: drawers, dialogs, tours and photo views cover it.

ICONS. Lucide, line 1.75, 24 in size unless a direction says otherwise: BookOpen (Read), Search, NotebookText (Notes), Settings (gear). Not current: line icon in muted-foreground. Current: a filled version of the same drawing. Book: two solid pages with the middle fold cut out. Notebook: solid with the text lines cut out. Gear: solid with the hole cut out. Search: the ring thickened to 2.75. Shape therefore marks the current tab as well as colour. Each tab is a link in a navigation landmark with a spoken name and aria-current.

TOUCH. Every tab uses the full bar height as its target, at least 48. Top controls look 44 high and take touches over 48. Press: bg-wash-press, 120ms. No ripple.

MOVEMENT. The page changes at once or with a 120ms fade, never a sideways slide. The tab lights up on press. With reduced motion nothing moves.

TAPPING THE TAB YOU ARE ON. Read: nothing happens, so the place is never lost. Notes and Settings: first page, then the top. Search: first page, then the top, with the cursor in the field.

SEARCH PAGE (/search). Title "Search" (serif 32/40), then a 48 high field "Search, or go to John 3:16" (full width, rounded-field, bg-wash). The keyboard stays down until the field is tapped. Below on raised cards: Recent places, Good places to start, Search tips. The magnifier at the top of Read and "Find" at the bottom are gone.

NOTES PAGE. As today, without the "< John 3" link. When the large buttons scroll away, one floating "New note" button appears: Plus icon and words, 48 high, filled accent, right edge 16, 12 above the tab bar. It opens the existing choice between From paper and Write. Over the two large buttons stands the search, "Find a verse or a word", with "Choose book and chapter" under it (2026-12-26); both are there with no notes too.

SETTINGS PAGE (/settings). Title "Settings" (serif 32/40) and one long page of today's cards: Account at the top, Install when possible, then Reading, Notes, Help, Support, and version, privacy and copyright at the bottom.

TOP OF READ. One row, 8 below the status bar, 44 high capsules, 12 from the sides, bg-float with shadow-control. Quieter than the tab bar. At the right in all three: a round 44 button with Ellipsis (20), spoken name "This chapter". Arrangement of place and translation differs per direction. The row stays one row at every text size: its words stop growing at 20px, a long book name is cut with "…", the chapter number never. No translation button when there is only one translation.

"THIS CHAPTER" DRAWER, in this order:
1. Two soft buttons side by side: "John 2" and "John 4". Added after objections that skipping from the middle of a chapter would otherwise get slower.
2. Notes on this book.
3. Margin notes, with a switch.
4. Show all colours (only while a colour filter is on).
5. Compare translations.
6. Text size.
7. Share with a friend.

PICKERS. Book and chapter, and translation, stay drawers. The book drawer opens at the current book with the current chapter marked.

END OF A CHAPTER, in this order:
- 40 of space after the last verse.
- A row with 8 between: a quiet soft button "John 2" (as wide as its word, at least 96) and the filled button "Next: John 4" with a chevron, taking the rest. Both at least 56 high, rounded-control, Geist 16/600.
- At large text they stack, Next first.
- Across books: "Next: Acts 1" with the small line "New book". Genesis 1 has no previous, Revelation 22 no next.
- While loading: "Opening John 4…". If it fails: "Couldn't open John 4. Try again".
- 32 of space, then copyright and "Text via API.Bible", then "Buy me a coffee · Share".
- 24 of free space above the tab bar, so everything can be scrolled clear of it.
No sideways swipe in this version.

AN OPEN NOTE. Its own page keeps the tab bar (changed 2026-12-26), away only while writing or with the photo beside the text; Notes pressed again slides back to the list it was opened from, and Notes comes back to the note from another tab. As a drawer over Read, half or full, it covers the tabs. The page has a floating "< Notes" capsule at the left (44 high) and a round "…" at the right. The drawer keeps its Close button.

WRITING TOOLS. A floating capsule 8 above the keyboard, only while the keyboard is up. 12 from the sides, 56 high, 4 padding, bg-float with shadow-control, buttons 48 (44 below 360 wide). Groups with 8 between: Aa, insert verse, camera / undo, redo / hide keyboard. It keeps its own row on the page colour, so text never runs behind it.

OTHERWISE THE TAB BAR IS ABSENT only when the keyboard is up, in full-screen photo and paper views, on sign-in and on public pages. It stays on Recently deleted, topic lists and while words are selected. The strip for selected words stays beside the words and keeps clear of the top row and the tab bar.

MESSAGES (Undo, errors, "Your page is ready"). One floating line 8 above the tab bar, 16 from the sides, at least 48 high, bg-raised with shadow-rest, rounded-field, one action and a close button. On every tab. "New note" steps aside while it shows. Under an open note, messages go to the note as today.

LIMIT ON FLOATING THINGS. One row at the top, one bar at the bottom, and at most one more thing: a message, New note, or the strip for selected words.

COMING BACK. Read returns to the exact verse, Notes to the same place in the list, Search to the same words and results. This ships together with the bar, not later. Links to a certain verse or note win over the remembered place.

BACK ON ANDROID. Closes the open drawer, then goes up a page, then to Read, then leaves the app. Switching tabs does not pile up history. Reading the code suggests Android has no handler today, so this probably needs a new app build; not tested on a phone.

MEASURING. The real heights of the two floating rows are published as --bar-top and --bar-bottom and used for text padding, scroll padding, verse jumps, selection handles and the scrollbar.

LATER. A small frosted title that fades in when the large title scrolls away on Notes and Settings. It is not too advanced in this simple form; the panel wants it as step two. Not in these pictures.


## Where everything went

- **Book and chapter picker**: The place button ('John 3') in the floating row at the top of Read; still a drawer. Also still on the load-error page.
- **Translation picker**: The 'NIV' button in the same top row; still a drawer. Its exact position differs per direction.
- **Compare translations**: This chapter drawer, plus the translation drawer and the selected-words drawer as today.
- **Bible search**: The Search tab, a page of its own at /search, reachable from everywhere.
- **Recent places and good places to start**: Both on the Search page before you type. Good places to start also stay in the book and chapter drawer.
- **Commands and search tips**: Tips at the bottom of the Search page. Commands appear only when typed; those that need a chapter open Read first.
- **Highlight colour filter and the way to show all colours again**: Filter still chosen in Search. While it is on, 'Show all colours' stands in the This chapter drawer and on the message line above the tab bar in Read.
- **More drawer itself**: Gone. The This chapter drawer takes what belongs to the chapter; the rest goes to Settings and the tabs.
- **Who is signed in**: Account card at the top of the Settings page.
- **Sign in, log out and delete account**: Sign-in stays its own page, opened from the Account card and from Notes when signed out. Log out in the Account card, delete account further down in Settings; their dialogs move with Settings.
- **Notes on this book**: This chapter drawer; opens its own drawer. It no longer reopens by itself on the next visit.
- **Margin notes switch**: This chapter drawer. The choice should be remembered between visits.
- **All notes link**: The Notes tab. The rows in More and Settings go; the link inside Notes on this book stays and opens the Notes tab.
- **Install the app**: Settings page, just below Account, only when installing is possible.
- **Share with a friend**: This chapter drawer and the line at the end of the chapter.
- **Settings**: The Settings tab, one long page at /settings.
- **Theme, style and language**: Settings page, Reading card.
- **Text size**: First row of the Reading card in Settings, and in the This chapter drawer so you see the text change.
- **Colour names**: Settings page, Notes card; its dialog moves along.
- **Paper consent**: Settings page, Notes card, and the first step of the photo flow as today.
- **Replay the tour**: Settings page, Help card. Tours are updated for the new places and count what lies behind the tab bar as not visible.
- **Single-key shortcuts switch**: Settings page, Help card.
- **Support ('Buy me a coffee')**: End of the chapter and the Support card in Settings, as today.
- **Version, privacy and copyright links**: Bottom of the Settings page; privacy and copyright keep their own pages, with the tab bar when opened from Settings.
- **Previous chapter**: Quiet button beside Next at the end of the chapter, and at the top of the This chapter drawer.
- **Next chapter**: Large 'Next: John 4' button at the end of the chapter, and at the top of the This chapter drawer.
- **Undo, errors and 'Your page is ready' messages in the reader**: One floating message line just above the tab bar, on every tab. Goes to the note while a note is open.
- **Chapter copyright and API.Bible link**: End of the chapter, right after the Next button; always possible to scroll fully clear of the bar.
- **Selected-words strip** (2026-12-26): Highlight, Write in margin, More, beside the words and clear of both floating rows. A tap beside it closes it. A tap on a verse's number selects the verse and gives the same strip.
- **Selected-words More drawer**: Close at the top right, then colours, Add to note, Compare, Copy, a hairline, the three pen marks, New note (`docs/margin-notes-spec.md` 3.2); covers the tab bar while open.
- **Tapped highlight or pen mark**: Unchanged drawer; covers the tab bar while open.
- **Icon at several notes** (2026-12-26): a small list at the icon, 'John 3:10 is in', a title and a line of text each (rows 52 or more), and the reference when it is more than this verse ('John 3:9–11'), whose verses are tinted meanwhile. The text behind stays still. The note opened from it says '‹ 2 notes' where Close was; Back goes note, list, text; a swipe on the note goes straight to the text.
- **Margin note**: One small drawer (`docs/margin-notes-spec.md` 3.5): a saved one opens to be read, a tap on its text or Edit gives the field. Opened from its text, its words or its bracket at the screen's edge. The tab bar is gone while the keyboard is up.
- **Open note from the reader** (2026-12-26): a tap on its page icon, after the number of each verse it cites, opens the note itself, full height at its title, keyboard down; the text behind stays still. Top left '‹ John 4' (the chapter on screen now; '‹ 2 notes' where it was picked from a verse's list). That, a swipe down on the header, the edge swipe, Back, a tap beside it or 'Show in Bible' is over to the text: the note stays open, on its bar. A drag in its text only scrolls.
- **The note you are working in** (`docs/open-note-spec.md`, code `reader/open-note.ts`, `note-bar.tsx`): one at a time, kept on the device until closed. In Read a bar stands 8 over the tabs (56 high, 28 round, their glass but closer: it is all words): page icon, title, 'Back to note', a cross that closes it. All but the cross raises the note over the text, caret where it was left, keyboard up. The Notes tab goes where Notes was left. What is said about it ('John 3:16 added · Undo') takes the title's line; other messages stand over the bar. `--bar-bottom` has its room. Away with the tabs. From 640 up, where the note is a drawer: a strip under the text.
- **Open note from Notes**: Its own page over the list, the tab bar stays; a floating capsule named after the page it came from ('< Notes', '< Romans 8:28'), or Notes again, leads back.
- **Note's More menu (Scan paper note, Open in Notes, Delete)**: Round '…' button floating at the top right of the note.
- **Note's verses, topics and book**: One closed line with the verses ends the note, in its own scroll; topics under it only when it has any (2026-12-26, DESIGN.md "The open note"). "…" has "From paper", "Add a topic" and "Put under a book…".
- **Writing tools (Aa, insert verse, camera, undo, redo, hide keyboard)**: Floating capsule just above the keyboard, only while writing.
- **New note (Write, Scan paper note)**: Large buttons at the top of Notes; one floating 'New note' button above the tab bar once they scroll away. Also still in Notes on this book.
- **Search your notes, and the book and topic filters**: On the Notes page, searching notes only. Now remembered when you switch tabs.
- **Unfinished paper pages**: On the Notes page, as today.
- **Recently deleted**: Its own page under Notes, with '< Notes' and the tab bar still there.
- **Topic pages**: The filtered list under the Notes tab, tab bar still there.
- **'< John 3' link back to the reader**: Gone on phones. The Read tab returns to the exact verse.
- **Photo flow, photo viewer and checking a page**: Unchanged, full screen, no tab bar.
- **First-visit Paper or Clean choice**: Unchanged one-time dialog in Read; covers the tab bar.
- **First-use hint and 'Skip to text' link**: Hint stays a line in the text, below the floating top row. The skip link stays first in Read and is added to Search, Notes and Settings.
- **Reading place and list place when leaving a tab**: Remembered per tab: the verse in Read, the list place and search in Notes, the words and results in Search. Ships with the tab bar.
- **Android Back button behaviour**: App-wide rule: close the drawer, go up a page, go to Read, leave the app. Probably needs a new Android app build.
