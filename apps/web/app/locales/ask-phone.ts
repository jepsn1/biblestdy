import i18n from "~/lib/i18n";

/** What the computer says while it waits for pages from the phone, en + da.
 * Ships with the open note's paper parts. */
const en = {
  // On a note with nothing in it: the card
  title: "Scan with your phone",
  checkLong: "Tap the notification on your phone. The text comes into this note.",
  openLong: "Open Well-Worn Bible on your phone, and scan your paper note there. The text comes into this note.",
  into: "The text comes into this note.",
  check: "Check your phone",
  open: "Open Well-Worn Bible on your phone",
  nothing: "Nothing there? Open Well-Worn Bible on your phone and sign in.",
  scanning: "Scanning on your phone…",
  offline: "No connection. Try again.",
  failed: "That didn’t work just now.",
  wait: "Pages can’t be read right now. Try again later.",
};

const da: typeof en = {
  title: "Scan med din telefon",
  checkLong: "Tryk på beskeden på din telefon. Teksten kommer ind i denne note.",
  openLong: "Åbn Well-Worn Bible på din telefon, og scan din papirnote der. Teksten kommer ind i denne note.",
  into: "Teksten kommer ind i denne note.",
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
