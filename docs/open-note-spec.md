# The note you are working in

Owner, 2026-12-26: "You read your Bible, then you write your note, then you go back and forth, you find a reference, and you type that reference into the note. That's the feel I want: you have your note, you tap over to the text and read it, and then you can mark something and send it back to the note that's currently open."

Wins over `margin-notes-spec.md` where they differ (pill order 3.1, "Add to note" 3.8, "Show in Bible" 3.4).

## How it works

1. **Opening or starting a note makes it the open note.** There is one at a time. It stays open across chapters, books, tabs and a restart of the app, until it is closed or another is opened.
2. **Over to the text:** the Read tab, or a verse in the note. A slim bar over the tabs says which note is open: page icon, title, "Back to note", and a cross that closes it. Reading is otherwise as always. The bar "Show in Bible" gives today is this same bar.
3. **Mark something:** with a note open the pill's first button is **Add to note / Føj til note**, and it goes straight into the open note. No list of notes, nothing covers the text. "Highlight", "Write in margin" and "More" follow. With no note open the pill is as in 3.1, and "Add to note…" in More asks which.
4. **It lands where you stopped writing**, as a verse reference with room to write after it: at the caret's last place, else at the end. The bar answers "John 3:16 added · Undo". You stay in the text and can add more.
5. **Back to note:** the note comes up over the text (a phone; changed 2026-12-26), as you left it, the new reference in view, the caret after it, ready to type. Top left "‹ John 4" goes back to the text at the same line.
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
- **The keyboard:** the tap puts the focus in a hidden field, the note's text takes it over; the drawer must not take it in between (`initialFocus`), or an iPhone's keyboard drops. A tapped button takes no focus in Safari, it only takes it from what had it.
- **The Notes tab goes where Notes was left**, not to the open note. A note's page there says where it leads: "‹ Notes", "‹ Romans", "‹ Romans 8:28".
- "Open in Notes" is not in the note's menu on a phone.
- Beside the text (wide screens) nothing changed: "Close" closes it.
