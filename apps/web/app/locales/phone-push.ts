import i18n from "~/lib/i18n";

/**
 * Notifications in the settings of the iPhone app, en + da. Ships with them
 * (bundle budget). Importing this module adds the words to i18next.
 */
const en = {
  on: "Turn on",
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
  on: "Slå til",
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
