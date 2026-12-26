import i18n from "~/lib/i18n";

/**
 * The words around an open note's text, en + da. They ship with the
 * lazy chunks that use them, never the reader's first paint (bundle budget).
 * What the Notes page says too is in notes-home.ts.
 */
const en = {
  saved: "Saved",
  savedLook: "Your note is saved. Look it over.",
  topics: "Topics",
  addTopic: "Add a topic",
  verses: "Verses in this note",
  putInText: "Put in the text",
  showAll: "Show all {{n}}",
  photograph: "From paper: photograph a page",
  refMore: "More for {{ref}}",
  putUnder: "Put under a book…",
  changeBook: "Change",
  putUnderTitle: "Put under a book",
  putUnderHelp: "The note always stands under the books whose verses are in it. Here you can choose one more.",
  filter: "Find a book",
  noBooks: "No book is called “{{q}}”.",
  groupText: "In the text",
  groupMarked: "Marked in the Bible",
  showInText: "Find in note",
  shownInText: "{{ref}} selected in the note",
  showText: "Show text",
  notInShort: "Not in {{abbr}}",
  /** A bridge or renumbering, after the label: "John 3:16 · = BPH 3:15–16" */
  bridgeNote: "= {{abbr}} {{ref}}",
  tagThisPage: "this page",
  tagThisPageName: "on this page",
  tagPageName: "on page {{page}}",
  tagChapterName: "in {{ref}}",
  deselect: "Deselect",
  /** The row quotes another translation than the reader shows (#214) */
  readPassageIn: "Show in Bible ({{abbr}})",
  readPassage: "Show in Bible",
  topicsLoadFailed: "Couldn\u2019t load this note\u2019s topics",
  remove: "Remove",
};

const da: typeof en = {
  saved: "Gemt",
  savedLook: "Din note er gemt. Læs den igennem.",
  topics: "Emner",
  addTopic: "Tilføj et emne",
  verses: "Vers i denne note",
  putInText: "Sæt ind i teksten",
  showAll: "Vis alle {{n}}",
  photograph: "Fra papir: tag billede af en side",
  refMore: "Mere for {{ref}}",
  putUnder: "Læg under en bog…",
  changeBook: "Skift",
  putUnderTitle: "Læg under en bog",
  putUnderHelp: "Noten står altid under de bøger, den har vers fra. Her kan du vælge én mere.",
  filter: "Find en bog",
  noBooks: "Ingen bog hedder »{{q}}«.",
  groupText: "I teksten",
  groupMarked: "Markeret i Bibelen",
  showInText: "Find i noten",
  shownInText: "{{ref}} er valgt i noten",
  showText: "Vis tekst",
  notInShort: "Findes ikke i {{abbr}}",
  /** A bridge or renumbering, after the label: "John 3:16 · = BPH 3:15–16" */
  bridgeNote: "= {{abbr}} {{ref}}",
  tagThisPage: "denne side",
  tagThisPageName: "på denne side",
  tagPageName: "på side {{page}}",
  tagChapterName: "i {{ref}}",
  deselect: "Fravælg",
  /** The row quotes another translation than the reader shows (#214) */
  readPassageIn: "Vis i Bibelen ({{abbr}})",
  readPassage: "Vis i Bibelen",
  topicsLoadFailed: "Notens emner kunne ikke hentes",
  remove: "Fjern",
};

i18n.addResourceBundle("en", "translation", { noteEditor: en }, true, false);
i18n.addResourceBundle("da", "translation", { noteEditor: da }, true, false);
