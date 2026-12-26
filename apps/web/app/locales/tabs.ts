import i18n from "~/lib/i18n";

/**
 * The tabs' names, en + da: the phone's bottom row and the titles of the Search
 * and Settings pages. Both languages ship with the first paint, as the row does,
 * so keep it short. Adds `tabs.*` to i18next.
 */
const en = {
  label: "Main",
  read: "Read",
  search: "Search",
  notes: "Notes",
  settings: "Settings",
  skip: "Skip to the menu",
  openNote: "Open note",
};

const da: typeof en = {
  label: "Hovedmenu",
  read: "Læs",
  search: "Søg",
  notes: "Noter",
  settings: "Indstillinger",
  skip: "Spring til menuen",
  openNote: "Åben note",
};

i18n.addResourceBundle("en", "translation", { tabs: en }, true, false);
i18n.addResourceBundle("da", "translation", { tabs: da }, true, false);
