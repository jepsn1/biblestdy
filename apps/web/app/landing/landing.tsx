import {
  BookOpen,
  Highlighter,
  Keyboard,
  Languages,
  Lock,
  NotebookPen,
  PenLine,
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
import { cn } from "~/lib/utils";
import { Logo } from "~/components/logo";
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

export function Landing() {
  const { t, i18n } = useTranslation();
  const howRef = useRef<HTMLElement>(null);
  const isDa = i18n.language.startsWith("da");

  return (
    // Safe areas (#251): clear of the status bar and a landscape notch; the
    // page scrolls on under the home indicator and ends above it
    <main className="h-dvh overflow-hidden pt-(--safe-top) pr-(--safe-right) pl-(--safe-left)">
      {/* @container: columns by the room there is for the text, not by the
          screen. Side padding in px, so 200% text doesn't double it */}
      <ScrollArea className="@container h-full" viewportClassName="pb-(--corner-bottom)">
        <div className="relative isolate">
          {/* Warm lamplight behind the hero: fades out on every side, up under
              the header too, inside its own box */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 top-0 -z-10 mx-auto h-[36rem] max-w-5xl bg-[radial-gradient(closest-side,var(--hl-gold),transparent)] opacity-40"
          />
          {/* Header */}
          <header className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-[24px] py-5">
            <Link to="/" className="flex select-none items-baseline gap-1.5">
              <Logo className="text-reading" />
            </Link>
            <nav className="flex items-center gap-1">
              <button
                type="button"
                aria-label={t("nav.language")}
                onClick={() => setUiLanguage(isDa ? "en" : "da")}
                className={buttonVariants({ variant: "ghost" })}
              >
                {isDa ? "English" : "Dansk"}
              </button>
              <Link to="/signin" className={cn(buttonVariants({ variant: "outline" }))}>
                {t("landing.signIn")}
              </Link>
            </nav>
          </header>

          {/* Hero */}
          <section className="mx-auto max-w-5xl px-[24px] pt-10 pb-16 @min-[40rem]:pt-16">
            <div className="mx-auto max-w-2xl text-center">
              <p className="eyebrow">{t("landing.eyebrow")}</p>
              <h1 className="mt-4 font-serif text-display font-medium text-balance @min-[40rem]:text-hero">
                {t("landing.heroTitleA")}{" "}
                <InkUnderline>{t("landing.heroTitleB")}</InkUnderline>
              </h1>
              <p className="mx-auto mt-5 max-w-xl text-reading text-pretty text-muted-foreground">
                {t("landing.heroBody")}
              </p>
              <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                <Link
                  to="/signin"
                  className={cn(buttonVariants({ size: "lg" }), "h-auto min-h-11 max-w-full shrink px-5 py-1.5 text-phone whitespace-normal")}
                >
                  {t("landing.ctaStart")}
                </Link>
                <button
                  type="button"
                  onClick={() => howRef.current?.scrollIntoView({ behavior: "smooth" })}
                  className={cn(buttonVariants({ variant: "ghost", size: "lg" }), "h-auto min-h-11 max-w-full shrink px-4 py-1.5 text-phone whitespace-normal")}
                >
                  {t("landing.ctaHow")}
                </button>
              </div>
              <p className="mx-auto mt-4 max-w-sm text-control text-muted-foreground">{t("landing.ctaNote")}</p>
            </div>

            <div className="mt-14">
              <StudyMock />
            </div>
          </section>
        </div>

        {/* Why — Christ first */}
        <section className="border-y border-border bg-card">
          <div className="mx-auto max-w-2xl px-[24px] py-16 text-center">
            <blockquote>
              <p className="font-serif text-title text-balance italic">
                {t("landing.whyVerse")}
              </p>
              <footer className="mt-3 font-mono text-meta text-muted-foreground">
                {/* Every page showing Bible text links its copyright (ToS §7.2) */}
                <Link to="/copyright#WEB" className="underline-offset-2 hover:text-foreground hover:underline">
                  {t("landing.whyVerseRef")}
                  <span className="sr-only"> — {t("copyright.linkFor", { abbr: "WEB" })}</span>
                </Link>
              </footer>
            </blockquote>
            <p className="mt-8 text-reading text-pretty text-muted-foreground">
              {t("landing.whyBody1")}
            </p>
            <p className="mt-4 text-reading text-pretty text-muted-foreground">
              {t("landing.whyBody2")}
            </p>
          </div>
        </section>

        {/* How you study */}
        <section ref={howRef} className="mx-auto max-w-5xl scroll-mt-6 px-[24px] py-20">
          <SectionHead eyebrow={t("landing.howEyebrow")} title={t("landing.howTitle")} body={t("landing.howBody")} />
          <div className="mt-12 grid grid-cols-1 gap-4 @min-[40rem]:grid-cols-3">
            <Feature art={<HighlightDemo />} icon={Highlighter} title={t("landing.howHighlightTitle")} body={t("landing.howHighlightBody")} />
            <Feature art={<MarginDemo />} icon={PenLine} title={t("landing.howMarginTitle")} body={t("landing.howMarginBody")} />
            <Feature art={<NoteDemo />} icon={NotebookPen} title={t("landing.howNoteTitle")} body={t("landing.howNoteBody")} />
          </div>
        </section>

        {/* Study that stays */}
        <section className="mx-auto max-w-5xl px-[24px] pb-20">
          <SectionHead eyebrow={t("landing.growEyebrow")} title={t("landing.growTitle")} body={t("landing.growBody")} />
          <div className="mt-12">
            <ConnectionsDiagram />
          </div>
          <ul className="mx-auto mt-14 grid max-w-4xl grid-cols-1 gap-x-10 gap-y-6 @min-[40rem]:grid-cols-3">
            <Point icon={Waypoints} title={t("landing.growLinkTitle")} body={t("landing.growLinkBody")} />
            <Point icon={Tags} title={t("landing.growTopicTitle")} body={t("landing.growTopicBody")} />
            <Point icon={BookOpen} title={t("landing.growReturnTitle")} body={t("landing.growReturnBody")} />
          </ul>
        </section>

        {/* Made for reading */}
        <section className="border-y border-border bg-card">
          <div className="mx-auto max-w-5xl px-[24px] py-20">
            <SectionHead
              eyebrow={t("landing.readEyebrow")}
              title={t("landing.readTitle")}
              body={t("landing.readBody")}
            />
            <div className="mx-auto mt-12 grid max-w-4xl grid-cols-1 items-center gap-10 @min-[40rem]:grid-cols-[1fr_auto]">
              <div>
                <LooksRow />
                <p className="mt-4 text-center text-control text-muted-foreground">
                  {t("landing.vis.looksCaption")}
                </p>
              </div>
              <PhoneMock />
            </div>
            <ul className="mx-auto mt-14 grid max-w-3xl grid-cols-1 gap-x-10 gap-y-6 @min-[40rem]:grid-cols-2">
              <Point icon={BookOpen} title={t("landing.readPagesTitle")} body={t("landing.readPagesBody")} />
              <Point icon={Languages} title={t("landing.readTranslationsTitle")} body={t("landing.readTranslationsBody")} />
              <Point icon={Sun} title={t("landing.readLookTitle")} body={t("landing.readLookBody")} />
              <Point icon={Type} title={t("landing.readSizeTitle")} body={t("landing.readSizeBody")} />
              <Point icon={Smartphone} title={t("landing.readDevicesTitle")} body={t("landing.readDevicesBody")} />
              <Point className="hidden @min-[40rem]:flex" icon={Keyboard} title={t("landing.readKeysTitle")} body={t("landing.readKeysBody")} />
            </ul>
          </div>
        </section>

        {/* Promises */}
        <section className="mx-auto max-w-5xl px-[24px] py-20">
          <SectionHead eyebrow={t("landing.promiseEyebrow")} title={t("landing.promiseTitle")} />
          <div className="mt-12 grid grid-cols-1 gap-4 @min-[40rem]:grid-cols-3">
            <Feature icon={BookOpen} title={t("landing.promiseInterpretTitle")} body={t("landing.promiseInterpretBody")} />
            <Feature icon={Lock} title={t("landing.promisePrivateTitle")} body={t("landing.promisePrivateBody")} />
            <Feature icon={Highlighter} title={t("landing.promiseFreeTitle")} body={t("landing.promiseFreeBody")} />
          </div>
        </section>

        {/* FAQ */}
        <section className="mx-auto max-w-2xl px-[24px] pb-20">
          <h2 className="text-center font-serif text-title font-medium">{t("landing.faqTitle")}</h2>
          <div className="mt-8 divide-y divide-border border-y border-border">
            {(["who", "new", "free", "translations", "private", "phone", "group", "password", "danish"] as const).map((k) => (
              <details key={k} className="group py-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-phone font-medium [&::-webkit-details-marker]:hidden">
                  <span className="min-w-0 break-words @max-[20rem]:hyphens-auto">{t(`landing.faq.${k}.q`)}</span>
                  <span
                    aria-hidden
                    className="text-muted-foreground transition-transform group-open:rotate-45"
                  >
                    +
                  </span>
                </summary>
                <p className="mt-2 text-phone leading-relaxed text-muted-foreground">
                  {t(`landing.faq.${k}.a`)}
                </p>
                {k === "who" && (
                  <a
                    href={INSTAGRAM_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-2 inline-block text-phone text-primary hover:underline"
                  >
                    Instagram: @marcusjepsn
                  </a>
                )}
              </details>
            ))}
          </div>
        </section>

        {/* Closing */}
        <section className="border-t border-border bg-card">
          <div className="mx-auto max-w-2xl px-[24px] py-20 text-center">
            <h2 className="font-serif text-display font-medium text-balance">
              {t("landing.closeTitle")}
            </h2>
            <p className="mx-auto mt-4 max-w-md text-reading text-pretty text-muted-foreground">
              {t("landing.closeBody")}
            </p>
            <Link
              to="/signin"
              className={cn(buttonVariants({ size: "lg" }), "mt-8 h-auto min-h-11 max-w-full shrink px-5 py-1.5 text-phone whitespace-normal")}
            >
              {t("landing.ctaStart")}
            </Link>
          </div>
        </section>

        {/* Footer */}
        <footer className="mx-auto flex max-w-5xl flex-col items-center gap-3 px-[24px] py-10 text-meta text-muted-foreground @min-[40rem]:flex-row @min-[40rem]:justify-between">
          <p>
            <a
              href={INSTAGRAM_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-foreground"
            >
              {t("landing.madeBy")}
            </a>
            {" · "}
            {t("signin.operatedBy", operator)}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
            <Link to="/privacy" className="hover:text-foreground">
              {t("settings.privacy")}
            </Link>
            <Link to="/copyright" className="hover:text-foreground">
              {t("copyright.link")}
            </Link>
            <a href={API_BIBLE_URL} target="_blank" rel="noopener noreferrer" className="hover:text-foreground">
              {t("copyright.via")}
              <span className="sr-only"> {t("copyright.newTab")}</span>
            </a>
            <a href={COFFEE_URL} target="_blank" rel="noopener noreferrer" className="hover:text-foreground">
              <span aria-hidden>☕ </span>
              {t("support.coffee")}
              <span className="sr-only"> {t("copyright.newTab")}</span>
            </a>
            <a href={`mailto:${SUPPORT_EMAIL}`} className="hover:text-foreground">
              {SUPPORT_EMAIL}
            </a>
            <button
              type="button"
              aria-label={t("nav.language")}
              onClick={() => setUiLanguage(isDa ? "en" : "da")}
              className="hover:text-foreground"
            >
              {isDa ? "English" : "Dansk"}
            </button>
          </div>
        </footer>
      </ScrollArea>
    </main>
  );
}

function SectionHead({ eyebrow, title, body }: { eyebrow: string; title: string; body?: string }) {
  return (
    <div className="mx-auto max-w-2xl text-center">
      <p className="eyebrow">{eyebrow}</p>
      <h2 className="mt-3 font-serif text-display font-medium text-balance">{title}</h2>
      {body && <p className="mt-4 text-reading text-pretty text-muted-foreground">{body}</p>}
    </div>
  );
}

type IconType = React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;

function Feature({
  icon: Icon,
  title,
  body,
  art,
}: {
  icon: IconType;
  title: string;
  body: string;
  /** A small live illustration above the title (replaces the icon). */
  art?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col min-w-0 rounded-lg border border-border bg-background p-[24px]">
      {art ? (
        <div className="-mx-2 mb-2 min-h-36 rounded-md bg-card p-[16px]">{art}</div>
      ) : (
        <Icon aria-hidden className="size-5 text-primary" />
      )}
      <h3 className="mt-4 font-serif text-reading font-medium break-words @max-[20rem]:hyphens-auto">{title}</h3>
      <p className="mt-2 text-phone leading-relaxed break-words @max-[20rem]:hyphens-auto text-muted-foreground">{body}</p>
    </div>
  );
}

function Point({
  icon: Icon,
  title,
  body,
  className,
}: {
  icon: IconType;
  title: string;
  body: string;
  className?: string;
}) {
  return (
    <li className={cn("flex gap-4", className)}>
      <Icon aria-hidden className="mt-1 size-5 shrink-0 text-primary" />
      <div className="min-w-0 break-words @max-[20rem]:hyphens-auto">
        <h3 className="text-phone font-medium">{title}</h3>
        <p className="mt-1 text-phone leading-relaxed text-muted-foreground">{body}</p>
      </div>
    </li>
  );
}
