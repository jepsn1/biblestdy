import i18n from "~/lib/i18n";

/** What is said when a verse goes into a note, and the list to pick one from,
 * en + da. They come with reader/add-verse.ts and note-picker.tsx. */
const en = {
  added: "{{ref}} added",
  addedTo: "{{ref}} added to {{title}}",
  there: "{{ref}} is already there",
  thereIn: "{{ref}} is already in {{title}}",
  kept: "{{ref}} added. Not saved yet, kept on this device.",
  changed: "The note has changed since.",
  gone: "That note is no longer here.",
  failed: "Couldn’t add the verse.",
  open: "Open",
  search: "Search your notes",
  clear: "Clear the search",
  none: "No notes with “{{query}}”",
  edited: "Edited {{date}}",
};
const da: typeof en = {
  added: "{{ref}} føjet til",
  addedTo: "{{ref}} føjet til {{title}}",
  there: "{{ref}} står der allerede",
  thereIn: "{{ref}} står allerede i {{title}}",
  kept: "{{ref}} føjet til. Ikke gemt endnu, ligger på denne enhed.",
  changed: "Noten er ændret siden.",
  gone: "Den note er her ikke mere.",
  failed: "Verset kunne ikke føjes til.",
  open: "Åbn",
  search: "Søg i dine noter",
  clear: "Ryd søgningen",
  none: "Ingen noter med »{{query}}«",
  edited: "Ændret {{date}}",
};
i18n.addResourceBundle("en", "translation", { addVerse: en }, true, false);
i18n.addResourceBundle("da", "translation", { addVerse: da }, true, false);
