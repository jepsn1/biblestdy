import i18n from "~/lib/i18n";

/** What the computer says while it waits for pages from the phone, en + da.
 * Ships with the open note's paper parts. */
const en = {
  check: "Check your phone",
  open: "Open Well-Worn Bible on your phone",
  nothing: "Nothing there? Open Well-Worn Bible on your phone and sign in.",
  scanning: "Scanning on your phone…",
  offline: "No connection. Try again.",
  failed: "That didn’t work just now.",
  wait: "Pages can’t be read right now. Try again later.",
};

const da: typeof en = {
  check: "Se på din telefon",
  open: "Åbn Well-Worn Bible på din telefon",
  nothing: "Kom der ikke noget? Åbn Well-Worn Bible på din telefon, og log ind.",
  scanning: "Du scanner med telefonen…",
  offline: "Ingen forbindelse. Prøv igen.",
  failed: "Det gik ikke lige nu.",
  wait: "Sider kan ikke læses lige nu. Prøv igen senere.",
};

i18n.addResourceBundle("en", "translation", { askPhone: en }, true, false);
i18n.addResourceBundle("da", "translation", { askPhone: da }, true, false);
