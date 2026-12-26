import i18n from "~/lib/i18n";

/**
 * The page shown when the server is asked too much from one network (lib/session-
 * busy), en + da. Adds `busy.*` to i18next.
 */
const en = {
  title: "Busy right now",
  body: "Many people on your network are opening Well-Worn Bible at the same time. This page opens by itself in about a minute.",
};

const da: typeof en = {
  title: "Travlt lige nu",
  body: "Mange på dit netværk åbner Well-Worn Bible på samme tid. Siden åbner af sig selv om cirka et minut.",
};

i18n.addResourceBundle("en", "translation", { busy: en }, true, false);
i18n.addResourceBundle("da", "translation", { busy: da }, true, false);
