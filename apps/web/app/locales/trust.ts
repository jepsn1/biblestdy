import i18n from "~/lib/i18n";

/**
 * What we say about personal data, en + da: the privacy page's parts that
 * photos of paper notes changed, and Settings' row for stopping the reading.
 * Ships with the lazy chunks that use it, never the reader's first paint
 * (bundle budget). Importing this module adds the words to i18next.
 *
 * Every sentence is a promise the code keeps: the numbers are the purge's,
 * the backups' and the held pages' own. No word on how long Anthropic keeps
 * a photo until the account's terms are checked (docs/LICENSING.md).
 */
const en = {
  storeBody:
    "Your email address (used only to sign you in — no passwords) and the study you create: notes, photos of your paper notes, highlights, margin notes and topics, each tied to your account so it follows you across devices.",
  trackBody:
    "No tracking, no analytics, no advertising, no cookies beyond the session that keeps you signed in. Your data is never sold. Three things are passed on: your email address to Resend, which delivers our sign-in emails; photos of paper notes you ask us to read; and anonymous reading counts. The last two are explained below.",
  paper: {
    title: "Photos of your paper notes",
    lead: "When you ask us to read a page, the photo is sent to Claude, a service from Anthropic in the USA, which reads your handwriting.",
    consent:
      "Notes can reveal your faith and mention other people, so we ask you first. Nothing is sent before you say yes and choose to have the page read. Your yes is our legal basis, and you can take it back in Settings at any time.",
    sent: "Only the photo is sent — never your name, your email or your other notes. Everything visible on it goes along, also printed Bible text and other people's names. We remove the place, the time and the camera details stored inside the photo before we keep it or send it.",
    keptTitle: "How long we keep them",
    kept: {
      note: "The photo stays with your note until you delete it. You can delete the photo on its own and keep the note.",
      trash: "When you delete a note, its photos go with it: after 30 days in Recently deleted.",
      unread: "Pages that never became a note are deleted after 7 days. A photo that turns out not to show notes is deleted as soon as it has been looked at.",
      device: "Until a photo has reached us, it is kept on your device. After 7 days it is removed the next time Well-Worn Bible is opened there. Signing out removes it at once.",
      backup: "Deleted photos are gone from our backups within about 14 days.",
      count: "We count the pages you have read, to keep to the daily limit. The counts hold nothing from the pages, are cut loose from you if you delete your account, and are deleted after 90 days.",
    },
  },
  deleteBody:
    "You can delete your account at any time from the settings inside the app. Everything you ever stored, photos too, is deleted at once, and is gone from our backups within about 14 days.",
  /** Settings' account card, signed out */
  signedOut: "Sign in to keep your notes and highlights, and find them on all your devices.",
  /** Settings' cards */
  groups: { account: "Account", reading: "Reading", notes: "Notes", help: "Help" },
  setting: {
    label: "Claude reads your paper pages",
    hint: "The photos are sent to Anthropic. If you stop, saved photos stay until you delete them.",
    more: "Read more",
    stop: "Stop",
    stopping: "Stopping…",
    stopped: "Stopped. We'll ask again the next time you photograph a page.",
    failed: "Couldn't stop it just now. Your pages can still be read.",
  },
};

const da: typeof en = {
  storeBody:
    "Din e-mailadresse (bruges kun til at logge dig ind — ingen adgangskoder) og det studie du skaber: noter, billeder af dine noter på papir, fremhævninger, annoteringer og emner, knyttet til din konto så det følger dig på tværs af enheder.",
  trackBody:
    "Ingen sporing, ingen analyse, ingen reklamer, ingen cookies ud over sessionen der holder dig logget ind. Dine data sælges aldrig. Tre ting sendes videre: din e-mailadresse til Resend, som leverer vores login-mails, billeder af papirnoter du beder os læse, og anonyme læsetal. De to sidste er forklaret herunder.",
  paper: {
    title: "Billeder af dine noter på papir",
    lead: "Når du beder os læse en side, sendes billedet til Claude, en tjeneste fra Anthropic i USA, som læser din håndskrift.",
    consent:
      "Noter kan fortælle om din tro og om andre mennesker, så vi spørger dig først. Intet sendes, før du har sagt ja og valgt at få siden læst. Dit ja er vores retsgrundlag, og du kan trække det tilbage i Indstillinger når som helst.",
    sent: "Kun billedet sendes — aldrig dit navn, din e-mail eller dine andre noter. Alt hvad der kan ses på det, følger med, også trykt bibeltekst og andres navne. Vi fjerner sted, tidspunkt og kameraoplysninger, som ligger inde i billedet, før vi gemmer eller sender det.",
    keptTitle: "Hvor længe vi gemmer dem",
    kept: {
      note: "Billedet bliver hos din note, til du sletter det. Du kan slette billedet alene og beholde noten.",
      trash: "Når du sletter en note, ryger billederne med: efter 30 dage i Senest slettet.",
      unread: "Sider der aldrig blev til en note, slettes efter 7 dage. Et billede, der viser sig ikke at være noter, slettes, så snart det er set igennem.",
      device: "Indtil et billede er nået frem til os, ligger det på din enhed. Efter 7 dage fjernes det, næste gang Well-Worn Bible åbnes dér. Når du logger ud, fjernes det med det samme.",
      backup: "Slettede billeder er væk fra vores sikkerhedskopier inden for cirka 14 dage.",
      count: "Vi tæller hvor mange sider du får læst, så vi kan holde den daglige grænse. Tallene rummer intet fra siderne, kan ikke føres tilbage til dig hvis du sletter din konto, og slettes efter 90 dage.",
    },
  },
  deleteBody:
    "Du kan til enhver tid slette din konto fra indstillingerne inde i appen. Alt du nogensinde har gemt, også billeder, slettes med det samme og er væk fra vores sikkerhedskopier inden for cirka 14 dage.",
  signedOut: "Log ind for at gemme dine noter og markeringer og have dem med på alle dine enheder.",
  groups: { account: "Konto", reading: "Læsning", notes: "Noter", help: "Hjælp" },
  setting: {
    label: "Claude læser dine papirsider",
    hint: "Billederne sendes til Anthropic. Stopper du, bliver gemte billeder, til du sletter dem.",
    more: "Læs mere",
    stop: "Stop",
    stopping: "Stopper…",
    stopped: "Stoppet. Vi spørger igen, næste gang du tager billede af en side.",
    failed: "Det kunne ikke stoppes lige nu. Dine sider kan stadig læses.",
  },
};

i18n.addResourceBundle("en", "translation", { trust: en }, true, false);
i18n.addResourceBundle("da", "translation", { trust: da }, true, false);
