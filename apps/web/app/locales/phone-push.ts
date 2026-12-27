import i18n from "~/lib/i18n";

/**
 * The question about notifications on the phone, en + da. Ships with the lazy
 * paper host (bundle budget). Importing this module adds the words to i18next.
 */
const en = {
  ask: "Get a notification when your computer needs a page?",
  on: "Turn on",
  notNow: "Not now",
  setting: {
    label: "Notifications",
    hint: "When your computer needs a page.",
    granted: "On. You turn them off in the iPhone’s Settings, under Notifications.",
    denied: "Off. You turn them on in the iPhone’s Settings, under Notifications.",
    old: "They need a newer version of the app. Update it first.",
    failed: "That didn’t work. Try again.",
  },
};

const da: typeof en = {
  ask: "Få en notifikation, når din computer mangler en side?",
  on: "Slå til",
  notNow: "Ikke nu",
  setting: {
    label: "Notifikationer",
    hint: "Når din computer mangler en side.",
    granted: "Slået til. Du slår dem fra i Indstillinger på din iPhone, under Notifikationer.",
    denied: "Slået fra. Du slår dem til i Indstillinger på din iPhone, under Notifikationer.",
    old: "De kræver en nyere version af appen. Opdater den først.",
    failed: "Det gik ikke. Prøv igen.",
  },
};

i18n.addResourceBundle("en", "translation", { phonePush: en }, true, false);
i18n.addResourceBundle("da", "translation", { phonePush: da }, true, false);
