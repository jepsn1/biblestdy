import i18n from "~/lib/i18n";

/**
 * The notes tours' words (#162), en + da. They ship with the lazy chunks
 * that use them (the tours, Settings, the palette) — never the reader's
 * first paint (bundle budget). Importing this module adds them to i18next.
 */
const en = {
  note: {
    body: "Write here – the note saves itself.",
    verse: "“Insert verse” brings a verse into the text (or type @).",
    refs: "The verses in the note gather here. Open the line to read them.",
  },
  notes: {
    paper: "Got notes on paper? Photograph a page, and it becomes a note you can search and edit.",
    new: "Write a note here. Or select words in the Bible to start one right there.",
    books: "Your notes stand under the books of the Bible. Select a book to see them.",
    verses: "The verses in a note. Select one to read it in the Bible.",
    search: "Type a verse, like “rom 8 28”, and see what you wrote on it. Or search for a word.",
  },
  label: "Tour, {{n}} of {{total}}",
  count: "{{n}} of {{total}}",
  next: "Next",
  done: "Done",
  skip: "Skip",
  announce: "Tip {{n}} of {{total}}: {{text}}",
  keys: "Tab reaches the tip, Esc closes it.",
  replay: "Show the tour again",
  replayKeywords: "tour tips help onboarding introduction notes",
  replayLater: "The tour will show again next time you open a note or the Notes page.",
};

const da: typeof en = {
  note: {
    body: "Skriv her – noten gemmer sig selv.",
    verse: "»Indsæt vers« henter et vers ind i teksten (eller skriv @).",
    refs: "Her samles notens vers. Åbn linjen for at læse dem.",
  },
  notes: {
    paper: "Har du noter på papir? Tag et billede af en side, så bliver den til en note, du kan søge i og rette.",
    new: "Skriv en note her. Eller markér ord i Bibelen for at lave en note lige der.",
    books: "Dine noter står under Bibelens bøger. Tryk på en bog for at se dem.",
    verses: "Bibelversene i noten. Tryk på et vers for at læse det i Bibelen.",
    search: "Skriv et vers, fx »rom 8 28«, og se, hvad du har skrevet til det. Eller søg efter et ord.",
  },
  label: "Rundvisning, {{n}} af {{total}}",
  count: "{{n}} af {{total}}",
  next: "Næste",
  done: "Færdig",
  skip: "Spring over",
  announce: "Tip {{n}} af {{total}}: {{text}}",
  keys: "Tab fører til tippet, Esc lukker det.",
  replay: "Vis rundvisningen igen",
  replayKeywords: "rundvisning tips hjælp introduktion noter",
  replayLater: "Rundvisningen vises igen, næste gang du åbner en note eller siden Noter.",
};

i18n.addResourceBundle("en", "translation", { tour: en }, true, false);
i18n.addResourceBundle("da", "translation", { tour: da }, true, false);
