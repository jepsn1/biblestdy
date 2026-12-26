import i18n from "~/lib/i18n";

/** What is said when a verse or an annotation goes into a note, and the list to pick one from,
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
  pick: "Add {{ref}} to",
  search: "Search your notes",
  clear: "Clear the search",
  none: "No notes with “{{query}}”",
  pickAnnotation: "Add the annotation to",
  annotationAdded: "Annotation added to {{title}}",
  annotationKept: "Annotation added to {{title}}. Not saved yet, kept on this device.",
  annotationThere: "The annotation is already in {{title}}",
  annotationFailed: "Couldn’t add the annotation.",
  newNote: "a new note",
};
const da: typeof en = {
  added: "{{ref}} tilføjet",
  addedTo: "{{ref}} føjet til {{title}}",
  there: "{{ref}} står der allerede",
  thereIn: "{{ref}} står allerede i {{title}}",
  kept: "{{ref}} tilføjet. Ikke gemt endnu, ligger på denne enhed.",
  changed: "Noten er ændret siden.",
  gone: "Den note er her ikke mere.",
  failed: "Verset kunne ikke føjes til.",
  open: "Åbn",
  pick: "Føj {{ref}} til",
  search: "Søg i dine noter",
  clear: "Ryd søgningen",
  none: "Ingen noter med »{{query}}«",
  pickAnnotation: "Føj annoteringen til",
  annotationAdded: "Annoteringen er føjet til {{title}}",
  annotationKept: "Annoteringen er føjet til {{title}}. Ikke gemt endnu, ligger på denne enhed.",
  annotationThere: "Annoteringen er allerede i {{title}}",
  annotationFailed: "Annoteringen kunne ikke føjes til.",
  newNote: "en ny note",
};
i18n.addResourceBundle("en", "translation", { addVerse: en }, true, false);
i18n.addResourceBundle("da", "translation", { addVerse: da }, true, false);
