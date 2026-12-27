import i18n from "~/lib/i18n";

/**
 * The question about notifications on the phone, en + da. Ships with the lazy
 * paper host (bundle budget). Importing this module adds the words to i18next.
 */
const en = {
  ask: "Get a notification when your computer needs a page?",
  on: "Turn on",
  notNow: "Not now",
};

const da: typeof en = {
  ask: "Få en notifikation, når din computer mangler en side?",
  on: "Slå til",
  notNow: "Ikke nu",
};

i18n.addResourceBundle("en", "translation", { phonePush: en }, true, false);
i18n.addResourceBundle("da", "translation", { phonePush: da }, true, false);
