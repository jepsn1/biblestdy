import i18n from "~/lib/i18n";

/**
 * Words of the search, en + da: the Search page's own, and what the results say
 * there and in the dialog (the rest is `palette.*` in en.ts / da.ts). They ship
 * with the search: importing this module adds `searchPage.*` to i18next.
 */
const en = {
  recent: "Recent places",
  clearRecent: "Clear recent places",
  recentCleared: "Recent places cleared",
  colourOn: "Only {{color}} in full",
  showAllColours: "Show all colours",
  showAll: "Show all {{n}}",
  writtenOn: "What you wrote on {{ref}}",
  notTheText: "In what you wrote and marked. The Bible text can't be searched yet.",
};

const da: typeof en = {
  recent: "Seneste steder",
  clearRecent: "Ryd seneste steder",
  recentCleared: "Seneste steder er ryddet",
  colourOn: "Kun {{color}} vises tydeligt",
  showAllColours: "Vis alle farver",
  showAll: "Vis alle {{n}}",
  writtenOn: "Det du har skrevet til {{ref}}",
  notTheText: "I det du har skrevet og markeret. Bibelteksten kan ikke søges endnu.",
};

i18n.addResourceBundle("en", "translation", { searchPage: en }, true, false);
i18n.addResourceBundle("da", "translation", { searchPage: da }, true, false);
