import i18n from "~/lib/i18n";

/** The verse picker; words in a note linked to a verse, and a verse's text shown in the note,
 * en + da. Ships with the editor and the verse picker, never the first paint. */
const en = {
  insertHelp: "Type a reference, e.g. Rom 8:28 or Isa 52:13\u201353:12.",
  placeholder: "e.g. John 3:16",
  insertPreview: "Enter inserts {{ref}}",
  insertField: "Verse to insert",
  toVerse: "Link to verse",
  title: "Link to a verse or chapter",
  help: "“{{words}}” will open it. Type a reference, e.g. Rom 8:28 or Psalm 23.",
  field: "Verse or chapter to link to",
  preview: "Enter links to {{ref}}",
  link: "Link",
  unlink: "Remove link",
  show: "Show text in note",
  hide: "Hide text",
  offline: "The text shows here when you’re online.",
};
const da: typeof en = {
  insertHelp: "Skriv et bibelvers, fx Rom 8,28 eller Es 52,13\u201353,12.",
  placeholder: "fx Joh 3,16",
  insertPreview: "Enter indsætter {{ref}}",
  insertField: "Vers at indsætte",
  toVerse: "Link til vers",
  title: "Link til et vers eller kapitel",
  help: "»{{words}}« åbner det. Skriv et bibelsted, fx Rom 8,28 eller Sl 23.",
  field: "Vers eller kapitel at linke til",
  preview: "Enter linker til {{ref}}",
  link: "Link",
  unlink: "Fjern link",
  show: "Vis teksten i noten",
  hide: "Skjul teksten",
  offline: "Teksten vises her, når du er på nettet.",
};
i18n.addResourceBundle("en", "translation", { noteLinks: en }, true, false);
i18n.addResourceBundle("da", "translation", { noteLinks: da }, true, false);
