import i18n from "~/lib/i18n";
// Its section names, counts and "Write a note" are the Notes page's
import "./notes-home";

/**
 * The reader's Notes panel's own words, en + da. They ship with the panel's
 * lazy chunk, not in the reader's first paint (bundle budget): importing this
 * module adds them to i18next.
 */
const en = {
  emptyChapter: "No notes on chapter {{n}} yet",
  emptyPsalm: "No notes on psalm {{n}} yet",
};

const da: typeof en = {
  emptyChapter: "Ingen noter til kapitel {{n}} endnu",
  emptyPsalm: "Ingen noter til salme {{n}} endnu",
};

i18n.addResourceBundle("en", "translation", { notesPanel: en }, true, false);
i18n.addResourceBundle("da", "translation", { notesPanel: da }, true, false);
