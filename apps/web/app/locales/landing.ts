import i18n from "~/lib/i18n";

/**
 * The landing page's words, en + da. They load with the page, not in the
 * reader's first paint (bundle budget): importing this module adds them to
 * i18next. "Sign in" stays in en.ts / da.ts: other pages use it too.
 */
const en = {
  metaTitle: "Well-Worn Bible — a quiet place to study the Bible",
  metaDescription:
    "Read Scripture, mark what speaks to you, and keep your notes with the passages they belong to. Free, private, in Danish and English.",
  eyebrow: "For anyone who reads the Bible",
  heroTitleA: "Scripture first.",
  heroTitleB: "Your notes beside it.",
  heroBody:
    "Well-Worn Bible is a quiet place to read the Bible, mark what you notice, and keep your thoughts with the passages they belong to \u2014 so you can come back to them.",
  ctaStart: "Start reading",
  ctaHow: "See how it works",
  ctaNote: "Free. Sign in with your email \u2014 we send you a code. No ads, no tracking.",
  whyVerse:
    "\u201cYou search the Scriptures, because you think that in them you have eternal life; and these are they which testify about me. Yet you will not come to me, that you may have life.\u201d",
  whyVerseRef: "John 5:39\u201340 \u00b7 WEB",
  whyBody1:
    "Reading the Bible is not the goal in itself, and neither is collecting notes. The Scriptures point to Jesus Christ \u2014 and in him is life.",
  whyBody2:
    "So Well-Worn Bible tries to stay out of the way. The text comes first \u2014 with room to listen, and a place to keep what you learn.",
  howEyebrow: "How you study",
  howTitle: "Mark it the way you would on paper",
  howBody:
    "Select a few words, then decide how much to say about them — from nothing at all to a full page.",
  howHighlightTitle: "Highlight",
  howHighlightBody:
    "A stroke of marker over the words that stopped you. Six colours, no text needed.",
  howMarginTitle: "Scribble in the margin",
  howMarginBody:
    "Circle a phrase or bracket a passage and jot a short thought beside it — like a pencil in your Bible.",
  howNoteTitle: "Write a note",
  howNoteBody:
    "A full note for what needs more room: a sermon, a question, a study. It sits next to the text, not somewhere else.",
  paperTitle: "Notes on paper?",
  paperBody: "Take a photo of a page you wrote by hand, and it becomes a note, word for word. You can search it and correct it, and the photo stays with it.",
  paperReader: "Claude, from Anthropic in the US, reads your handwriting. We ask you before the first photo.",
  paperMore: "How we look after your photos",
  growEyebrow: "Study that stays",
  growTitle: "Nothing you learn gets lost",
  growBody:
    "Passages shed light on one another. Your notes can follow the thread across books \u2014 and find you again when you return.",
  growLinkTitle: "One note, many passages",
  growLinkBody:
    "Attach a note to every passage it touches. Open any of them and the note is there.",
  growTopicTitle: "Topics",
  growTopicBody:
    "Tag notes and passages \u2014 grace, prayer, forgiveness \u2014 and see everything on a topic in one place.",
  growReturnTitle: "Find it again",
  growReturnBody:
    "Come back to a chapter and your notes are waiting, along with where else they point.",
  readEyebrow: "Made for reading",
  readTitle: "A page, not a feed",
  readBody:
    "The whole chapter laid out like a printed Bible, so you read passages in context instead of scrolling past single verses.",
  readPagesTitle: "Turn the page",
  readPagesBody:
    "Chapters are set as pages you turn. Verse numbers and the translators\u2019 section headings sit where you expect them, set apart from the text itself.",
  readTranslationsTitle: "Several translations",
  readTranslationsBody:
    "In English: NIV, NKJV and the World English Bible. In Danish: Bibelen p\u00e5 hverdagsdansk. Your notes stay where you wrote them \u2014 switch translation and the verses you\u2019ve written about are still marked.",
  readLookTitle: "Paper or Clean, light or dark",
  readLookBody: "A warm printed page or a plain modern one — by day or by night.",
  readSizeTitle: "Text as large as you need",
  readSizeBody: "Turn the text size up to 200%; everything else grows with it.",
  readDevicesTitle: "Desk, tablet and phone",
  readDevicesBody:
    "Study at your desk, read in your armchair. Add it to your home screen and it opens like an app.",
  readKeysTitle: "Keyboard, if you like",
  readKeysBody:
    "Type a reference like “rom 8:28” to go straight there. Shortcuts for those who study a lot.",
  promiseEyebrow: "What we hold to",
  promiseTitle: "A few promises",
  promiseInterpretTitle: "Scripture stays Scripture",
  promiseInterpretBody:
    "The Bible text is shown unaltered, with its copyright. Your notes \u2014 and anything we add later \u2014 sit beside the text, never mixed into it.",
  promisePrivateTitle: "Yours, and private",
  promisePrivateBody:
    "Your notes are yours. No tracking, no ads, and we never sell your data. Delete everything whenever you want.",
  promiseFreeTitle: "Free",
  promiseFreeBody:
    "Reading, highlights, margin notes, notes and topics are free, and will stay free. No ads.",
  faqTitle: "Questions",
  madeBy: "Made by Marcus",
  faq: {
    who: {
      q: "Who is behind Well-Worn Bible?",
      a: "Hi, I\u2019m Marcus. I build and run Well-Worn Bible on my own, as a private person in Denmark \u2014 no company, no ads, nothing for sale. Follow along on Instagram, or write to marcus@jepsn.com.",
    },
    new: {
      q: "I\u2019m new to the Bible (or haven\u2019t read it in years). Is this for me?",
      a: "Yes. You don\u2019t need to know anything first. Many people begin with the Gospel of Mark \u2014 it\u2019s short and tells about Jesus from the start. Read a chapter at a time and mark what you notice.",
    },
    free: {
      q: "Does it cost anything?",
      a: "No. Reading, highlights, margin notes, notes and topics are free, and will stay free. No ads. Well-Worn Bible is built by one person in Denmark.",
    },
    translations: {
      q: "Which Bible translations can I read?",
      a: "In English: NIV, NKJV and the World English Bible. In Danish: Bibelen p\u00e5 hverdagsdansk, an easy-to-read translation in modern Danish. The authorised 1992 translation and Bibelen 2020 are not available yet \u2014 that needs an agreement with Bibelselskabet. The text comes from licensed sources and is shown unaltered, with its copyright notice.",
    },
    private: {
      q: "Who can see my notes?",
      a: "Only you. We store your email and what you write yourself, tied to your account so it follows you between devices. Other users can’t see it, and we never sell your data. If you photograph a page, the photo is sent to Anthropic in the US, where Claude reads it. We ask you first.",
    },
    phone: {
      q: "Does it work on my phone or iPad?",
      a: "Yes, in the browser. To get it on your home screen on iPhone or iPad: open wellwornbible.com in Safari, tap the Share button (the square with an arrow pointing up), and choose \u201cAdd to Home Screen\u201d. It then sits among your other apps and opens full-screen.",
    },
    group: {
      q: "Can we use it in a Bible study group?",
      a: "Yes \u2014 for now each on your own. Everyone reads the same passage with their own notes, and you share what you found when you meet \u2014 not through the app.",
    },
    password: {
      q: "How do I sign in?",
      a: "Type your email and we send you a code. There is no password to remember, unless you want one.",
    },
    danish: {
      q: "Is it in Danish?",
      a: "Yes. The whole app is in Danish and English \u2014 choose either, whichever Bible translation you read.",
    },
  },
  closeTitle: "Take up and read.",
  closeBody: "Open a chapter, mark what you notice, and let your study grow at your own pace.",
  vis: {
    tryColours: "Try a colour",
    marginNote: "every morning, before the news",
    noteTitle: "Still before God",
    noteBody: "Read beside 1 Kings 19:12 \u2014 God was not in the storm, but in the quiet.",
    diagramCaption: "One note, three passages. Open any of them and it\u2019s there.",
    looksCaption: "Paper or Clean, light or dark \u2014 whatever is restful for your eyes.",
    phoneCaption: "On your phone: one column at a time, big enough to read.",
  },
  mock: {
    margin: "begins now, not only someday \u2014 cf. v. 36",
    noteLabel: "Your note",
    noteTitle: "God gives first",
    noteBody:
      "Love here is not a feeling but a gift: he gave his Son. Paul says the same — while we were yet sinners.",
    topicsLabel: "Topics",
    topic1: "love",
    topic2: "grace",
  },
};

const da: typeof en = {
  metaTitle: "Well-Worn Bible — et stille sted at studere Bibelen",
  metaDescription:
    "Læs Skriften, fremhæv det der taler til dig, og gem dine noter ved de tekster de hører til. Gratis, privat, på dansk og engelsk.",
  eyebrow: "Til dig der læser Bibelen",
  heroTitleA: "Skriften først.",
  heroTitleB: "Dine noter ved siden af.",
  heroBody:
    "Well-Worn Bible er et stille sted at læse Bibelen, fremhæve det du lægger mærke til, og gemme dine tanker ved de tekster de hører til \u2014 så du kan finde dem igen.",
  ctaStart: "Begynd at læse",
  ctaHow: "Se hvordan det virker",
  ctaNote: "Gratis. Du logger ind med din e-mail \u2014 vi sender dig en kode. Ingen reklamer, ingen sporing.",
  whyVerse:
    "\u00bbYou search the Scriptures, because you think that in them you have eternal life; and these are they which testify about me. Yet you will not come to me, that you may have life.\u00ab",
  whyVerseRef: "Joh 5,39\u201340 \u00b7 WEB",
  whyBody1:
    "Målet er ikke at læse Bibelen for læsningens skyld, og heller ikke at samle noter. Skrifterne peger på Jesus Kristus \u2014 og i ham er livet.",
  whyBody2:
    "Derfor prøver Well-Worn Bible at holde sig i baggrunden. Teksten kommer først \u2014 med ro til at lytte, og et sted at gemme det du lærer.",
  howEyebrow: "Sådan læser du",
  howTitle: "Som med blyant og papir",
  howBody:
    "Vælg nogle ord, og bestem så hvor meget du vil skrive om dem — fra ingenting til en hel side.",
  howHighlightTitle: "Fremhæv med farve",
  howHighlightBody:
    "Træk en farve hen over de ord der fik dig til at stoppe op \u2014 som med en overstregningspen. Seks farver, ingen tekst nødvendig.",
  howMarginTitle: "Skriv i margenen",
  howMarginBody:
    "Sæt ring om et ord eller en streg ved et par vers, og skriv en kort tanke ved siden af \u2014 som en blyant i din Bibel.",
  howNoteTitle: "Skriv en note",
  howNoteBody:
    "En hel note til det der kræver mere plads: en prædiken, et spørgsmål, et studie. Den ligger ved siden af teksten, ikke et andet sted.",
  paperTitle: "Har du noter på papir?",
  paperBody: "Tag et billede af en side du har skrevet i hånden, så bliver den til en note, ord for ord. Du kan søge i den og rette den, og billedet bliver ved noten.",
  paperReader: "Claude fra Anthropic i USA læser din håndskrift. Vi spørger dig før det første billede.",
  paperMore: "Sådan passer vi på dine billeder",
  growEyebrow: "Det du lærer, bliver hos dig",
  growTitle: "Intet du lærer, går tabt",
  growBody:
    "Tekster kaster lys over hinanden. Dine noter kan følge tråden på tværs af bøgerne \u2014 og finde dig igen når du vender tilbage.",
  growLinkTitle: "Én note, mange tekster",
  growLinkBody:
    "Knyt en note til alle de tekster den handler om. Åbn en af dem, og noten er der.",
  growTopicTitle: "Emner",
  growTopicBody:
    "Giv noter og tekster emner \u2014 nåde, bøn, tilgivelse \u2014 og se alt om et emne samlet ét sted.",
  growReturnTitle: "Find det igen",
  growReturnBody:
    "Vend tilbage til et kapitel, og dine noter venter, sammen med hvor de ellers peger hen.",
  readEyebrow: "Lavet til at læse i",
  readTitle: "En side som i din Bibel",
  readBody:
    "Hele kapitlet sat op som en trykt Bibel så du læser teksten i sammenhæng i stedet for at bladre forbi enkelte vers.",
  readPagesTitle: "Vend siden",
  readPagesBody:
    "Kapitlerne er sat som sider du vender. Versnumre og oversætternes overskrifter står hvor du forventer dem, adskilt fra selve teksten.",
  readTranslationsTitle: "Oversættelser",
  readTranslationsBody:
    "På dansk: Bibelen på hverdagsdansk, en letlæst oversættelse i nutidigt sprog. På engelsk: NIV, NKJV og World English Bible. Dine noter bliver hvor du skrev dem \u2014 skifter du oversættelse, kan du stadig se de vers du har skrevet om.",
  readLookTitle: "Papir eller Enkel, lys eller mørk",
  readLookBody: "En varm trykt side eller en enkel moderne — om dagen eller om aftenen.",
  readSizeTitle: "Så stor tekst du har brug for",
  readSizeBody: "Skru tekststørrelsen op til 200 %; alt andet vokser med.",
  readDevicesTitle: "Computer, iPad og telefon",
  readDevicesBody:
    "Studér ved skrivebordet, læs i lænestolen. Læg den på hjemmeskærmen, så åbner den som en app.",
  readKeysTitle: "Tastatur hvis du vil",
  readKeysBody:
    "Skriv et bibelvers som »rom 8,28« og kom direkte derhen. Genveje til dem der studerer meget.",
  promiseEyebrow: "Det holder vi fast i",
  promiseTitle: "Et par løfter",
  promiseInterpretTitle: "Skriften forbliver Skriften",
  promiseInterpretBody:
    "Bibelteksten vises uændret, med ophavsretsoplysning. Dine noter \u2014 og det vi tilføjer senere \u2014 står ved siden af teksten, aldrig blandet ind i den.",
  promisePrivateTitle: "Dit, og privat",
  promisePrivateBody:
    "Dine noter er dine. Ingen sporing, ingen reklamer, og vi sælger aldrig dine data. Slet det hele når du vil.",
  promiseFreeTitle: "Gratis",
  promiseFreeBody:
    "Læsning, fremhævninger, annoteringer, noter og emner er gratis, og det bliver de ved med at være. Ingen reklamer.",
  faqTitle: "Spørgsmål",
  madeBy: "Lavet af Marcus",
  faq: {
    who: {
      q: "Hvem står bag Well-Worn Bible?",
      a: "Hej, jeg hedder Marcus. Jeg bygger og driver Well-Worn Bible selv, som privatperson i Danmark \u2014 intet firma, ingen reklamer, intet til salg. Følg med på Instagram, eller skriv til marcus@jepsn.com.",
    },
    new: {
      q: "Ny i Bibelen? Er det her for mig?",
      a: "Ja. Du behøver ikke vide noget på forhånd \u2014 heller ikke hvis du ikke har læst i Bibelen siden konfirmationen. Mange begynder med Markusevangeliet \u2014 det er kort, og det fortæller om Jesus fra begyndelsen. Læs et kapitel ad gangen, og fremhæv det du lægger mærke til.",
    },
    free: {
      q: "Koster det noget?",
      a: "Nej. Læsning, fremhævninger, annoteringer, noter og emner er gratis, og det bliver de ved med at være. Ingen reklamer. Well-Worn Bible er bygget af én person i Danmark.",
    },
    translations: {
      q: "Hvilke bibeloversættelser kan jeg læse?",
      a: "På dansk: Bibelen på hverdagsdansk, en letlæst oversættelse i nutidigt sprog. På engelsk: NIV, NKJV og World English Bible. Den autoriserede oversættelse fra 1992 og Bibelen 2020 er ikke med endnu \u2014 det kræver en aftale med Bibelselskabet. Teksten kommer fra licenserede kilder og vises uændret, med ophavsretsoplysning.",
    },
    private: {
      q: "Hvem kan se mine noter?",
      a: "Kun dig. Vi gemmer din e-mail og det du selv skriver, knyttet til din konto så det følger dig mellem enheder. Andre brugere kan ikke se det, og vi sælger aldrig dine data. Tager du et billede af en side, sendes billedet til Anthropic i USA, hvor Claude læser det. Vi spørger dig først.",
    },
    phone: {
      q: "Virker det på min telefon eller iPad?",
      a: "Ja, i browseren. Sådan lægger du den på hjemmeskærmen på iPhone eller iPad: åbn wellwornbible.com i Safari, tryk på Del-knappen (firkanten med en pil op), og vælg \u00bbFøj til hjemmeskærm\u00ab. Så ligger den sammen med dine andre apps og åbner i fuld skærm.",
    },
    group: {
      q: "Kan vi bruge det i en bibelkreds?",
      a: "Ja \u2014 indtil videre hver for sig. Alle læser den samme tekst med deres egne noter, og I deler det I har fundet når I mødes \u2014 ikke gennem appen.",
    },
    password: {
      q: "Hvordan logger jeg ind?",
      a: "Skriv din e-mail, så sender vi dig en kode. Der er ingen adgangskode at huske, medmindre du gerne vil have en.",
    },
    danish: {
      q: "Er det på dansk?",
      a: "Ja. Hele appen findes på dansk og engelsk \u2014 vælg frit uanset hvilken bibeloversættelse du læser.",
    },
  },
  closeTitle: "Tag og læs.",
  closeBody: "Åbn et kapitel, fremhæv det du lægger mærke til, og lad dit studie vokse i dit eget tempo.",
  vis: {
    tryColours: "Prøv en farve",
    marginNote: "hver morgen, før nyhederne",
    noteTitle: "Stille for Gud",
    noteBody: "Læs ved siden af 1 Kong 19,12 \u2014 Gud var ikke i stormen, men i stilheden.",
    diagramCaption: "Én note, tre tekster. Åbn en af dem, og noten er der.",
    looksCaption: "Papir eller Enkel, lys eller mørk \u2014 det der er roligt for dine øjne.",
    phoneCaption: "På telefonen: én spalte ad gangen, stor nok at læse.",
  },
  mock: {
    margin: "begynder nu, ikke kun en dag \u2014 jf. v. 36",
    noteLabel: "Din note",
    noteTitle: "Gud giver først",
    noteBody:
      "Kærlighed er her ikke en følelse, men en gave: han gav sin Søn. Paulus siger det samme — mens vi endnu var syndere.",
    topicsLabel: "Emner",
    topic1: "kærlighed",
    topic2: "nåde",
  },
};

i18n.addResourceBundle("en", "translation", { landing: en }, true, false);
i18n.addResourceBundle("da", "translation", { landing: da }, true, false);
