import i18n from "~/lib/i18n";

/**
 * The words of the phone's scan view (paper/phone-scan), en + da. They ship
 * with the lazy paper host, never the reader's first paint. Importing this
 * module adds them to i18next.
 */
const en = {
  title: "Scan paper note",
  goes: "It goes into the note on your computer. Up to {{max}} pages.",
  scan: "Scan",
  close: "Close",
  send_one: "Send",
  send_other: "Send {{count}} pages",
  sending: "Sending…",
  sent: "Sent to your computer",
  done: "Done",
  over: "Your computer is no longer waiting.",
  failed: "A page couldn’t be read",
  busy: "Other pages are being read. Try again in a moment.",
  leave_one: "Send the page?",
  leave_other: "Send the pages?",
  leaveSend: "Send",
  leaveDelete: "Delete",
  leaveBack: "Go back",
  waiting: "Your computer is waiting for a page",
};

const da: typeof en = {
  title: "Scan papirnote",
  goes: "Den kommer ind i noten på din computer. Op til {{max}} sider.",
  scan: "Scan",
  close: "Luk",
  send_one: "Send",
  send_other: "Send {{count}} sider",
  sending: "Sender…",
  sent: "Sendt til din computer",
  done: "Færdig",
  over: "Din computer venter ikke længere.",
  failed: "En side kunne ikke læses",
  busy: "Andre sider bliver læst. Prøv igen om lidt.",
  leave_one: "Send siden?",
  leave_other: "Send siderne?",
  leaveSend: "Send",
  leaveDelete: "Slet",
  leaveBack: "Tilbage",
  waiting: "Din computer venter på en side",
};

i18n.addResourceBundle("en", "translation", { phoneScan: en }, true, false);
i18n.addResourceBundle("da", "translation", { phoneScan: da }, true, false);
