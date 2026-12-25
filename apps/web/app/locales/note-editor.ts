import i18n from "~/lib/i18n";

/**
 * The note editor's words about paper and About, en + da. They ship with the
 * lazy chunks that use them, never the reader's first paint (bundle budget).
 * What the Notes page says too is in notes-home.ts.
 */
const en = {
  saved: "Saved",
  savedLook: "Your note is saved. Look it over.",
  verses: "Verses",
  verses_one: "{{count}} verse",
  verses_other: "{{count}} verses",
  topics: "Topics",
  topics_one: "{{count}} topic",
  topics_other: "{{count}} topics",
  photograph: "From paper: photograph a page",
  refMore: "More for {{ref}}",
  aboutTitle: "What is this note about?",
  aboutHelp: "The note then stands under that book.",
  filter: "Find a book",
  noBooks: "No book is called “{{q}}”.",
  chapters: "Chapters",
  psalms: "Psalms",
};

const da: typeof en = {
  saved: "Gemt",
  savedLook: "Din note er gemt. Læs den igennem.",
  verses: "Bibelvers",
  verses_one: "{{count}} bibelvers",
  verses_other: "{{count}} bibelvers",
  topics: "Emner",
  topics_one: "{{count}} emne",
  topics_other: "{{count}} emner",
  photograph: "Fra papir: tag billede af en side",
  refMore: "Mere for {{ref}}",
  aboutTitle: "Hvad handler noten om?",
  aboutHelp: "Så står noten under den bog.",
  filter: "Find en bog",
  noBooks: "Ingen bog hedder »{{q}}«.",
  chapters: "Kapitler",
  psalms: "Salmer",
};

i18n.addResourceBundle("en", "translation", { noteEditor: en }, true, false);
i18n.addResourceBundle("da", "translation", { noteEditor: da }, true, false);
