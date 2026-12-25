import i18n from "~/lib/i18n";
// Its section names, counts and "Write a note" are the Notes page's
import "./notes-home";

/**
 * The reader's Notes panel's own words, en + da. They ship with the panel's
 * lazy chunk, not in the reader's first paint (bundle budget): importing this
 * module adds them to i18next.
 */
const en = {
  /** No note stands under the book itself */
  mentionedOnly_one: "{{count}} note mentions it",
  mentionedOnly_other: "{{count}} notes mention it",
  emptyChapter: "No notes on chapter {{n}} yet",
  emptyPsalm: "No notes on psalm {{n}} yet",
  emptyBookPaper: "No notes on {{book}} yet. Got some on paper?",
};

const da: typeof en = {
  mentionedOnly_one: "{{count}} note nævner bogen",
  mentionedOnly_other: "{{count}} noter nævner bogen",
  emptyChapter: "Ingen noter til kapitel {{n}} endnu",
  emptyPsalm: "Ingen noter til salme {{n}} endnu",
  emptyBookPaper: "Ingen noter til {{book}} endnu. Har du nogle på papir?",
};

i18n.addResourceBundle("en", "translation", { notesPanel: en }, true, false);
i18n.addResourceBundle("da", "translation", { notesPanel: da }, true, false);
