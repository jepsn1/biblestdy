import i18n from "~/lib/i18n";
// Its section names, counts and "Write a note" are the Notes page's
import "./notes-home";

/**
 * The reader's Notes panel's own words, en + da. They ship with the panel's
 * lazy chunk, not in the reader's first paint (bundle budget): importing this
 * module adds them to i18next.
 */
const en = {
  emptyChapter: "Nothing written on chapter {{n}} yet",
  emptyPsalm: "Nothing written on psalm {{n}} yet",
  emptyBookPaper: "Nothing written on {{book}} yet. Got notes on paper?",
};

const da: typeof en = {
  emptyChapter: "Du har ikke skrevet noget til kapitel {{n}} endnu",
  emptyPsalm: "Du har ikke skrevet noget til salme {{n}} endnu",
  emptyBookPaper: "Du har ikke skrevet noget til {{book}} endnu. Har du noter på papir?",
};

i18n.addResourceBundle("en", "translation", { notesPanel: en }, true, false);
i18n.addResourceBundle("da", "translation", { notesPanel: da }, true, false);
