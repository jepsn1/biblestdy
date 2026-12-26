import i18n from "~/lib/i18n";

/** What an annotation torn out of the page says in a note, en + da. Comes with
 * the editor. `name*`: read aloud, one sentence. */
const en = {
  name: "{{ref}} in {{abbr}}, with your annotation: {{words}}",
  nameOnly: "{{ref}} in {{abbr}}, cut out of the Bible",
  offline: "The verse shows here when you’re online.",
  failed: "The verse can’t be shown right now.",
  gone: "The verse can’t be shown. It isn’t in {{abbr}} here any more.",
};
const da: typeof en = {
  name: "{{ref}} i {{abbr}} med din annotering: {{words}}",
  nameOnly: "{{ref}} i {{abbr}}, klippet ud af Bibelen",
  offline: "Verset vises her, når du er på nettet.",
  failed: "Verset kan ikke vises lige nu.",
  gone: "Verset kan ikke vises. Det findes ikke længere i {{abbr}} her.",
};
i18n.addResourceBundle("en", "translation", { clipping: en }, true, false);
i18n.addResourceBundle("da", "translation", { clipping: da }, true, false);
