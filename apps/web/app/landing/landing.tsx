import "../locales/landing";
import {
  BookOpen,
  ChevronDown,
  Coffee,
  Highlighter,
  Keyboard,
  Languages,
  Lock,
  Smartphone,
  Sun,
  Tags,
  Type,
  Waypoints,
} from "lucide-react";
import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { buttonVariants } from "~/components/ui/button";
import { ScrollArea } from "~/components/ui/scroll-area";
import { API_BIBLE_URL, operator } from "~/lib/app-info";
import { COFFEE_URL } from "~/lib/support";
import { setUiLanguage } from "~/lib/i18n";
import { cn, focusRing } from "~/lib/utils";
import { Card } from "~/components/card";
import { Logo } from "~/components/logo";
import { PaperDrawing } from "~/notes/paper-drawing";
import { StudyMock } from "./study-mock";
import {
  ConnectionsDiagram,
  HighlightDemo,
  InkUnderline,
  LooksRow,
  MarginDemo,
  NoteDemo,
  PhoneMock,
} from "./visuals";

/** Public front door (signed-out web visitors). Tone: Scripture first, the app
 * second — say plainly what it is and get out of the way. No hype, no
 * urgency, no conversion tricks. All copy in locales (`landing.*`). */

const SUPPORT_EMAIL = "marcus@jepsn.com";
const INSTAGRAM_URL = "https://www.instagram.com/marcusjepsn/";

/** One column for the whole page; its side padding in px, so 200% text doesn't
 * double it. */
const COLUMN = "mx-auto w-full max-w-[calc(64rem+80px)] px-[min(1.25rem,24px)] @min-[60rem]:px-[40px]";
/** Between sections: space, no lines and no bands. */
const SECTION = cn(COLUMN, "pt-[64px] @min-[40rem]:pt-[96px]");
/** Muted text with an underline of its own, in running text. */
const TEXT_LINK = cn("rounded-chip underline underline-offset-4 hover:text-foreground active:text-foreground", focusRing);

export function Landing() {
  const { t, i18n } = useTranslation();
  const howRef = useRef<HTMLElement>(null);
  const isDa = i18n.language.startsWith("da");
  const start = (
    <Link to="/signin" className={cn(buttonVariants({ variant: "paper", size: "xl" }))}>
      {t("landing.ctaStart")}
    </Link>
  );

  return (
    // Safe areas (#251): clear of the status bar and a landscape notch; the
    // page scrolls on under the home indicator and ends above it
    <main className="h-dvh overflow-hidden bg-page pt-(--safe-top) pr-(--safe-right) pl-(--safe-left)">
      {/* @container: columns by the room there is for the text, not by the
          screen */}
      <ScrollArea className="@container h-full" viewportClassName="pb-(--corner-bottom)">
        <header className={cn(COLUMN, "flex flex-wrap items-center justify-between gap-x-2 pt-2 @min-[60rem]:pt-4")}>
          <Link to="/" className={cn("rounded-chip select-none", focusRing)}>
            <Logo className="text-reading" />
          </Link>
          <nav className="flex flex-wrap items-center gap-[2px]">
            <button
              type="button"
              onClick={() => setUiLanguage(isDa ? "en" : "da")}
              className={cn(buttonVariants({ variant: "ghost", size: "touch" }), "px-[10px] text-muted-foreground")}
            >
              <span className="sr-only">{t("nav.language")}: </span>
              {isDa ? "English" : "Dansk"}
            </button>
            <Link to="/signin" className={cn(buttonVariants({ variant: "raised", size: "touch" }))}>
              {t("landing.signIn")}
            </Link>
          </nav>
        </header>

        {/* Hero */}
        <section className={cn(COLUMN, "pt-[40px] @min-[40rem]:pt-[64px]")}>
          <div className="mx-auto max-w-[42rem] text-center">
            <p className="label">{t("landing.eyebrow")}</p>
            <h1 className="mt-2 font-serif text-display font-medium text-balance @min-[40rem]:text-hero">
              {t("landing.heroTitleA")} <InkUnderline>{t("landing.heroTitleB")}</InkUnderline>
            </h1>
            <p className="mx-auto mt-5 max-w-[36rem] text-reading text-pretty text-muted-foreground">{t("landing.heroBody")}</p>
            <div className="mt-7 flex flex-col justify-center gap-3 @min-[40rem]:flex-row @min-[40rem]:flex-wrap">
              {start}
              <button
                type="button"
                onClick={() => howRef.current?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" })}
                className={cn(buttonVariants({ variant: "raised", size: "xl" }))}
              >
                {t("landing.ctaHow")}
              </button>
            </div>
            <p className="mx-auto mt-5 max-w-[26rem] text-control text-pretty text-muted-foreground">{t("landing.ctaNote")}</p>
          </div>
          <div className="mt-[40px] @min-[40rem]:mt-[56px]">
            <StudyMock />
          </div>
        </section>

        {/* Why — Christ first */}
        <section className={cn(SECTION, "text-center")}>
          <div className="mx-auto max-w-[40rem]">
            <blockquote>
              <p className="font-serif text-title text-balance italic">{t("landing.whyVerse")}</p>
              <footer className="mt-3 text-control text-muted-foreground">
                {/* Every page showing Bible text links its copyright (ToS §7.2) */}
                <Link to="/copyright#WEB" className={TEXT_LINK}>
                  {t("landing.whyVerseRef")}
                  <span className="sr-only"> — {t("copyright.linkFor", { abbr: "WEB" })}</span>
                </Link>
              </footer>
            </blockquote>
            <p className="mt-8 text-reading text-pretty text-muted-foreground">{t("landing.whyBody1")}</p>
            <p className="mt-4 text-reading text-pretty text-muted-foreground">{t("landing.whyBody2")}</p>
          </div>
        </section>

        {/* How you study */}
        <section ref={howRef} className={SECTION}>
          <SectionHead label={t("landing.howEyebrow")} title={t("landing.howTitle")} body={t("landing.howBody")} />
          <div className="mt-7 grid grid-cols-1 gap-4 @min-[48rem]:grid-cols-3">
            <Feature art={<HighlightDemo />} title={t("landing.howHighlightTitle")} body={t("landing.howHighlightBody")} />
            <Feature art={<MarginDemo />} title={t("landing.howMarginTitle")} body={t("landing.howMarginBody")} />
            <Feature art={<NoteDemo />} title={t("landing.howNoteTitle")} body={t("landing.howNoteBody")} />
          </div>
          {/* From paper: the look its card has in Notes. Its foot cuts the
              drawing off; where text is large or the room small it goes first */}
          <div className="relative mt-4 overflow-hidden surface-card bg-door px-[24px] py-[32px] @min-[60rem]:px-[40px]">
            <div className="max-w-[36rem] @min-[48rem]:max-w-[min(36rem,60%)]">
              <h3 className="font-serif text-title font-medium text-balance">{t("landing.paperTitle")}</h3>
              <p className="mt-1 text-phone text-pretty">{t("landing.paperBody")}</p>
              <p className="mt-3 text-control text-pretty text-muted-foreground">
                {t("landing.paperReader")}{" "}
                <Link to="/privacy#paper" className={TEXT_LINK}>
                  {t("landing.paperMore")}
                </Link>
              </p>
            </div>
            <PaperDrawing className="absolute right-14 bottom-[calc(var(--w)*-0.5)] hidden [--w:14rem] @min-[48rem]:block" />
          </div>
        </section>

        {/* Study that stays */}
        <section className={SECTION}>
          <SectionHead label={t("landing.growEyebrow")} title={t("landing.growTitle")} body={t("landing.growBody")} />
          <div className="mt-7">
            <ConnectionsDiagram />
          </div>
          <ul className="mt-[40px] grid grid-cols-1 gap-x-8 gap-y-6 @min-[48rem]:grid-cols-3">
            <Point icon={Waypoints} title={t("landing.growLinkTitle")} body={t("landing.growLinkBody")} />
            <Point icon={Tags} title={t("landing.growTopicTitle")} body={t("landing.growTopicBody")} />
            <Point icon={BookOpen} title={t("landing.growReturnTitle")} body={t("landing.growReturnBody")} />
          </ul>
        </section>

        {/* Made for reading */}
        <section className={SECTION}>
          <SectionHead label={t("landing.readEyebrow")} title={t("landing.readTitle")} body={t("landing.readBody")} />
          <div className="mt-7 grid grid-cols-1 items-center gap-x-[64px] gap-y-10 @min-[48rem]:grid-cols-[1fr_auto]">
            <LooksRow />
            <PhoneMock />
          </div>
          <ul className="mt-[40px] grid grid-cols-1 gap-x-8 gap-y-6 @min-[40rem]:grid-cols-2 @min-[60rem]:grid-cols-3">
            <Point icon={BookOpen} title={t("landing.readPagesTitle")} body={t("landing.readPagesBody")} />
            <Point icon={Languages} title={t("landing.readTranslationsTitle")} body={t("landing.readTranslationsBody")} />
            <Point icon={Sun} title={t("landing.readLookTitle")} body={t("landing.readLookBody")} />
            <Point icon={Type} title={t("landing.readSizeTitle")} body={t("landing.readSizeBody")} />
            <Point icon={Smartphone} title={t("landing.readDevicesTitle")} body={t("landing.readDevicesBody")} />
            <Point className="hidden @min-[40rem]:flex" icon={Keyboard} title={t("landing.readKeysTitle")} body={t("landing.readKeysBody")} />
          </ul>
        </section>

        {/* Promises: one card, they belong together */}
        <section className={SECTION}>
          <SectionHead label={t("landing.promiseEyebrow")} title={t("landing.promiseTitle")} />
          <ul className="mt-7 grid grid-cols-1 gap-x-8 gap-y-6 surface-card p-[20px] @min-[48rem]:grid-cols-3 @min-[48rem]:p-[24px]">
            <Point icon={BookOpen} title={t("landing.promiseInterpretTitle")} body={t("landing.promiseInterpretBody")} />
            <Point icon={Lock} title={t("landing.promisePrivateTitle")} body={t("landing.promisePrivateBody")} />
            <Point icon={Highlighter} title={t("landing.promiseFreeTitle")} body={t("landing.promiseFreeBody")} />
          </ul>
        </section>

        {/* FAQ */}
        <section className={SECTION}>
          <SectionHead title={t("landing.faqTitle")} />
          <Card className="mt-7 gap-[2px]">
            {(["who", "new", "free", "translations", "private", "phone", "group", "password", "danish"] as const).map((k) => (
              <details key={k} className="group">
                <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 rounded-control px-[12px] py-[12px] text-phone font-medium row-answers active:bg-wash-press [&::-webkit-details-marker]:hidden">
                  <span className="min-w-0 break-words @max-[20rem]:hyphens-auto">{t(`landing.faq.${k}.q`)}</span>
                  <ChevronDown aria-hidden className="size-4 shrink-0 text-muted-foreground transition-[rotate] duration-[180ms] group-open:rotate-180 motion-reduce:transition-none" />
                </summary>
                <div className="max-w-[calc(40rem+12px)] px-[12px] pt-[4px] pb-[20px] text-phone text-pretty text-muted-foreground">
                  <p>{t(`landing.faq.${k}.a`)}</p>
                  {k === "who" && (
                    <p className="mt-2">
                      <a href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer" className={TEXT_LINK}>
                        Instagram: @marcusjepsn
                        <span className="sr-only"> {t("copyright.newTab")}</span>
                      </a>
                    </p>
                  )}
                </div>
              </details>
            ))}
          </Card>
        </section>

        {/* Closing */}
        <section className={cn(SECTION, "text-center")}>
          <h2 className="font-serif text-display font-medium text-balance">{t("landing.closeTitle")}</h2>
          <p className="mx-auto mt-3 max-w-[28rem] text-reading text-pretty text-muted-foreground">{t("landing.closeBody")}</p>
          <div className="mt-7 flex flex-col justify-center @min-[40rem]:flex-row">{start}</div>
        </section>

        {/* Footer */}
        <footer className={cn(SECTION, "pb-6 text-control text-muted-foreground")}>
          <div className="flex flex-wrap items-center gap-x-6">
            <Link to="/privacy" className="foot-link">
              {t("settings.privacy")}
            </Link>
            <Link to="/copyright" className="foot-link">
              {t("copyright.link")}
            </Link>
            <a href={API_BIBLE_URL} target="_blank" rel="noopener noreferrer" className="foot-link">
              {t("copyright.via")}
              <span className="sr-only"> {t("copyright.newTab")}</span>
            </a>
            <a href={COFFEE_URL} target="_blank" rel="noopener noreferrer" className="foot-link gap-[6px]">
              <Coffee aria-hidden className="size-4" />
              {t("support.coffee")}
              <span className="sr-only"> {t("copyright.newTab")}</span>
            </a>
            <a href={`mailto:${SUPPORT_EMAIL}`} className="foot-link">
              {SUPPORT_EMAIL}
            </a>
            <button type="button" onClick={() => setUiLanguage(isDa ? "en" : "da")} className="foot-link">
              <span className="sr-only">{t("nav.language")}: </span>
              {isDa ? "English" : "Dansk"}
            </button>
          </div>
          <p className="mt-1">
            <a href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer" className={cn("rounded-chip hover:text-foreground active:text-foreground", focusRing)}>
              {t("landing.madeBy")}
              <span className="sr-only"> {t("copyright.newTab")}</span>
            </a>
            {" · "}
            {t("signin.operatedBy", operator)}
          </p>
        </footer>
      </ScrollArea>
    </main>
  );
}

/** What a section is called: on the edge line, as every page's title. */
function SectionHead({ label, title, body }: { label?: string; title: string; body?: string }) {
  return (
    <div className="max-w-[40rem]">
      {label && <p className="label">{label}</p>}
      <h2 className={cn("font-serif text-display font-medium text-balance break-words", label && "mt-1")}>{title}</h2>
      {body && <p className="mt-3 text-reading text-pretty text-muted-foreground">{body}</p>}
    </div>
  );
}

/** A way to study: a small working picture of it, and what it is. */
function Feature({ title, body, art }: { title: string; body: string; art: React.ReactNode }) {
  return (
    <Card className="min-w-0">
      <div className="flex min-h-44 flex-col justify-center rounded-control bg-page p-[16px]">{art}</div>
      <div className="px-[12px] pt-[16px] pb-[12px]">
        <h3 className="font-serif text-reading font-semibold break-words @max-[20rem]:hyphens-auto">{title}</h3>
        <p className="mt-1 text-phone text-pretty break-words text-muted-foreground @max-[20rem]:hyphens-auto">{body}</p>
      </div>
    </Card>
  );
}

function Point({
  icon: Icon,
  title,
  body,
  className,
}: {
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  title: string;
  body: string;
  className?: string;
}) {
  return (
    <li className={cn("flex gap-3", className)}>
      <Icon aria-hidden className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
      <div className="min-w-0 break-words @max-[20rem]:hyphens-auto">
        <h3 className="text-phone font-semibold">{title}</h3>
        <p className="mt-1 text-phone text-pretty text-muted-foreground">{body}</p>
      </div>
    </li>
  );
}
