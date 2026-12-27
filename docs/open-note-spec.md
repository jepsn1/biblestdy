# The note you are working in

Owner, 2026-12-26: "You read your Bible, then you write your note, then you go back and forth, you find a reference, and you type that reference into the note. That's the feel I want: you have your note, you tap over to the text and read it, and then you can mark something and send it back to the note that's currently open."

Wins over `margin-notes-spec.md` where they differ (pill order 3.1, "Add to note" 3.8, "Show in Bible" 3.4).

## How it works

1. **Opening or starting a note makes it the open note.** There is one at a time. It stays open across chapters, books, tabs and a restart of the app, until it is closed or another is opened.
2. **Over to the text:** the Read tab, or a verse in the note. A slim bar over the tabs says which note is open: page icon, title, "Back to note", and a cross that closes it. Reading is otherwise as always. The bar "Show in Bible" gives today is this same bar.
3. **Mark something:** with a note open the pill's first button is **Add to note / Føj til note**, and it goes straight into the open note. No list of notes, nothing covers the text. "Highlight", "Write in margin" and "More" follow. With no note open the pill is as in 3.1, and "Add to note…" in More asks which.
4. **It lands where you stopped writing**, as a verse reference with room to write after it: at the caret's last place, else at the end. The bar answers "John 3:16 added · Undo". You stay in the text and can add more.
5. **Back to note:** the note comes up over the text (a phone; changed 2026-12-26), as you left it, the new reference in view. No keyboard: you came to read it; a tap in the text brings it (Marcus, 2026-12-26). Top left "‹ John 4" goes back to the text at the same line.
6. **Desktop:** the same with the note beside the text; no bar is needed, the pill's button is the same.
7. **Seeing it from the text (owner's pick, 2026-12-26):** a small raised page icon right after the verse number, on **every** verse a note covers, so verses 9 and 10 both carry it. No titles, no brackets for notes. A reference to the whole chapter (or to all its verses) stands at the big chapter number only. With several notes a small count beside it. A tap lists the notes; the verse number itself still selects the verse. Margin notes print as before. Later, its own task: "layers", a place to switch kinds of marks in the text on and off.

## Must hold

- Unsaved words in the open note are never lost by an insert, also when it is not on screen, or was changed on another device.
- Marking three words adds the whole verse's reference. Quoting the marked words is not in the first version.
- A closed note adds nothing silently: without the bar there is no "open note".

## As built (2026-12-26)

- **The verse goes in through the client**, not a route of its own: only this device knows the unsaved words and where the caret was. The note's own editor does it when it is on screen (`ref-bridge.tsx` ADD_REF), else the same editor without a screen (`headless-note.ts`), at the kept place (`note-place.ts`: block and the words before it, so it is found again after a change elsewhere). `add-verse.ts`: kept as a draft first, sent with `baseUpdatedAt`; on a 409 it goes into the newer text, and where there were unsaved words too into both, and the note asks as always.
- The same verse twice in a row is not added again; elsewhere in the open note it may stand several times. Picked from the list, a note that has it anywhere says so.
- A note begun at a verse holds its chip and stands under no book. Untouched and closed, or left for anything but the text, it is gone, also from Recently deleted.
- Deleted elsewhere: the bar goes; adding says "That note is no longer here." Signed out: nothing of it stays on the device.

## Over the text (2026-12-26, a panel of seven)

Owner: "if you go to that note, the back button should say back to the book and chapter you were in", or "the note should open as a drawer". It does both.

- **The bar raises the note** in the drawer its icon opens too; Read stays the tab, the address too. `showNote` (`open-note.ts`): the reader on screen answers. No text on screen, or the notes not loaded yet: the note's page in Notes, as before.
- **Every way out leaves it open:** "‹ John 4", the header dragged down, the edge swipe, Back, Esc, a tap beside it. It ends by the bar's cross, by opening another, or when it is deleted. From a verse's list "‹ 2 notes" and Back go to the list first.
- **The button names the chapter on screen now.** The whole name, else the short one (Danish), else a name cut short; the number never.
- **The keyboard:** the bar opens the note without focus in its text (`askSight`); the place its writer stopped only comes into view. A note just *begun* ("Write a note", New note from a selection) has the keyboard at once (`askCaret`): the tap puts the focus in a hidden field, the text takes it over; the drawer must not take it in between (`initialFocus`), or an iPhone's keyboard drops.
- **The Notes tab goes where Notes was left**, not to the open note. A note's page there says where it leads: "‹ Notes", "‹ Romans", "‹ Romans 8:28".
- "Open in Notes" is not in the note's menu on a phone.
- Beside the text (wide screens) nothing changed: "Close" closes it.

## An annotation in a note: torn out of the page (2026-12-26)

The owner asked for this and picked the look ("torn out") from four. It took the place of "Move to note" (#325), which he had not asked for. Notes where something was moved keep what they got: a verse chip and words.

- **Where:** a row in the annotation's sheet (reader, passage page) and a button in its editor on a desktop. With a note open "Add to note / Føj til note", straight into it; else "Add to note… / Føj til note…" and the list, "New note" first.
- **A copy.** The annotation stays in the Bible, mark and all, and isn't saved, closed or changed by this. The strip keeps the words and the mark as they were; what happens to the annotation later changes nothing in the note. Typed and not saved yet: what is typed goes in. *The owner chose the look and wasn't asked about the copy by itself: if it should go from the Bible instead, that is one step more in `add-clipping.ts`.*
- **What it shows** (`clipping-view.tsx`): the verse in the translation it was written in, the pen's mark on the words (none chosen: a circle, over several verses a bracket), about a line of the verses around it faded, the annotation in the note's ink, "John 3:12 · WEB". Up to three verses whole; of more, the first and the last with "…". Nothing from another chapter.
- **It goes** under the line, list or quote where the writer stopped, never inside it, with an empty line to go on. The very same strip isn't put in twice: "The annotation is already in On love".
- **A press** shows the verse in the Bible: in the translation being read, or in the strip's own where that one lacks it. No keyboard comes.
- **Keys:** Backspace under it, or Delete over it, selects; again removes, with Undo. The arrows go to it and past it. Enter opens it. Writing with it selected starts a line under it.
- **Said:** "Annotation added to On love · Open · Undo". In the open note's bar and on the note itself without "Open". A new note opens, and says so there. Undo takes the strip out; written in since: "The note has changed since."
- **No network:** the note's text is kept here and sent later. The verse shows if its chapter is on the device; else its room is kept, with one quiet line, and it comes with the network. A new note needs the network.

**In the note's markdown** (`clipping.ts`) it is a quote of ordinary markdown, without a word of the Bible (`LICENSING.md`):

```
> [John 3:12](bible:JHN.3.12) · [WEB](/read/JHN/3?v=12#clip=<translation>,12.18-12.19,circle)
>
> Which ones does he mean?
```

- The first link is a reference like any other: the icon at the verse, Notes by book, search and previews need nothing new. No change to the API.
- The second says where it was cut (translation, first and last word) and the mark. It is in the address, not in a title: an editor from before clippings drops titles it doesn't know, but keeps addresses. Such an editor shows the quote as it reads here and saves it unharmed (`clipping-older.test.ts`).
- Anything that isn't exactly this (edited by hand, bold words in it, an address that makes no sense) stays the quote it is.

### A highlight, too (2026-12-26)

The owner: "highlights should be able to do the same thing then.. add to note". Everything above holds; what differs:

- **Where:** "Add to note", "Add to note…" and "Add to another note…" in a highlight's menu, and `a` while it is open. "New note" in its list makes a note with the strip. Words just selected, a tapped verse number and `a` on a verse still add a chip. The passage page has no menu on a highlight, only the way to the text.
- **What it shows:** the words in their colour, drawn as in the Bible, no pen mark, no words of the reader's, and no room kept for them. In print the light paper's colours.
- **Both on the same words:** the menu that shows both gives one strip with both. A highlight with a mark: its menu. A highlight with an annotation: the annotation's sheet, which has the colours too. It stands at the pen's words, and the colour goes as far as it goes in the verses shown. The annotation's editor on a desktop and the passage page know nothing of the highlight: the annotation alone. So does an annotation from another translation.
- **Said:** "Highlight added to On love"; with an annotation's words on it, "Annotation added to On love". Read aloud: "John 3:16 in WEB, highlighted". A colour's own name isn't said or kept, so renaming it changes nothing.
- **A mark without words and without a highlight** still adds a chip: not asked for.
- **In the markdown** the colour stands before the mark, and where the highlighted words aren't the pen's, which they are:

```
> [John 3:16](bible:JHN.3.16) · [WEB](/read/JHN/3?v=16#clip=<translation>,16.0-16.24,hl-gold)
> [John 3:7](bible:JHN.3.7) · [WEB](/read/JHN/3?v=7#clip=<translation>,7.2-7.4,hl-blue:7.0-7.8,underline)
```

- With a colour and no mark there is no pen. A colour the app doesn't know (removed later, or newer than this version) is kept and drawn in gold.
- The version before this one (#326) shows such a strip as a quote with the verse and the words, and saves it unharmed (`clipping-older-colour.test.ts`).

## Links to verses, and a verse's text in the note (owner, 2026-12-27)

- **Words linked to a verse or a chapter.** Select words within one line: "Link to verse" stands at them (mouse and keys, `reader/link-pill.tsx`), and the toolbar's verse button says the same (the only way on a phone, whose own menu stands at the words). The words stay as they are, bold and italic too; "Remove link" makes them words again. Saved as `[words](bible:JHN.3.16 "written")`, the format scanned notes already had.
- **"Show text in note"** in a verse's preview, not for a whole chapter: the text stands under the line, in the translation being read, at most 30 verses. Saved as `shown` last in the link's title (`"shown"`, `"written shown"`, `"mark:… shown"`); the Bible's words are never saved. Text written after it goes under it.
