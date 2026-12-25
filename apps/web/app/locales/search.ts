import i18n from "~/lib/i18n";

/**
 * The Search page's own words, en + da (the rest it shares with the dialog,
 * `palette.*` in en.ts / da.ts). They ship with the page: importing this module
 * adds `searchPage.*` to i18next.
 */
const en = {
  recent: "Recent places",
  clearRecent: "Clear recent places",
  recentCleared: "Recent places cleared",
  colourOn: "{{color}} in full, other colours faded",
  showAllColours: "Show all colours",
};

const da: typeof en = {
  recent: "Seneste steder",
  clearRecent: "Ryd seneste steder",
  recentCleared: "Seneste steder er ryddet",
  colourOn: "{{color}} vises tydeligt, andre farver er tonet ned",
  showAllColours: "Vis alle farver",
};

i18n.addResourceBundle("en", "translation", { searchPage: en }, true, false);
i18n.addResourceBundle("da", "translation", { searchPage: da }, true, false);
