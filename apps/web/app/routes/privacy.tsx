import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation } from "react-router";
import { ScrollArea } from "~/components/ui/scroll-area";
import { operator } from "~/lib/app-info";
import i18n from "~/lib/i18n";
import { Logo } from "~/components/logo";
import "../locales/trust";

/** Public privacy policy (issue #17) — NO auth: the App Store listing and
 * curious visitors read it signed out. Support contact = the same mailto. */

export function meta() {
  return [{ title: i18n.t("privacy.metaTitle") }];
}

/** How long a photo is kept, one promise a line (locales/trust.ts). */
const KEPT = ["note", "trash", "unread", "device", "backup", "count"] as const;

const SUPPORT_EMAIL = "marcus@jepsn.com";

export default function Privacy() {
  const { t } = useTranslation();
  // From the paper sheet's consent or Settings: straight to that part, where
  // a screen reader starts too
  const { hash } = useLocation();
  const paperTitle = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (hash !== "#paper") return;
    paperTitle.current?.scrollIntoView({ block: "start" });
    paperTitle.current?.focus({ preventScroll: true });
  }, [hash]);

  return (
    // Safe areas (#251): clear of the status bar and a landscape notch; the
    // page scrolls on under the home indicator and ends above it
    <main className="h-dvh overflow-hidden pt-(--safe-top) pr-(--safe-right) pl-(--safe-left)">
      <ScrollArea className="h-full" viewportClassName="pb-(--corner-bottom)">
        <div className="mx-auto max-w-xl px-6 py-12">
          <Link to="/" className="mb-10 flex select-none items-baseline gap-1.5">
            <Logo className="text-reading" />
          </Link>

          <h1 className="font-serif text-title font-medium">{t("privacy.title")}</h1>
          <p className="mt-1 font-mono text-meta text-muted-foreground">
            {t("privacy.updated")} 2026-12-25
          </p>

          <section className="mt-8">
            <h2 className="font-serif text-reading font-medium">{t("privacy.storeTitle")}</h2>
            <p className="mt-2 text-control leading-relaxed text-muted-foreground">
              {t("trust.storeBody")}
            </p>
          </section>

          <section className="mt-8">
            <h2 className="font-serif text-reading font-medium">{t("privacy.trackTitle")}</h2>
            <p className="mt-2 text-control leading-relaxed text-muted-foreground">
              {t("trust.trackBody")}
            </p>
          </section>

          <section className="mt-8">
            <h2 ref={paperTitle} tabIndex={-1} className="scroll-mt-6 font-serif text-reading font-medium outline-none">
              {t("trust.paper.title")}
            </h2>
            <p className="mt-2 text-control leading-relaxed text-foreground">{t("trust.paper.lead")}</p>
            <p className="mt-2 text-control leading-relaxed text-muted-foreground">{t("trust.paper.consent")}</p>
            <p className="mt-2 text-control leading-relaxed text-muted-foreground">{t("trust.paper.sent")}</p>
            <h3 className="mt-4 text-control font-medium">{t("trust.paper.keptTitle")}</h3>
            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-control leading-relaxed text-muted-foreground">
              {KEPT.map((k) => (
                <li key={k}>{t(`trust.paper.kept.${k}`)}</li>
              ))}
            </ul>
          </section>

          <section className="mt-8">
            <h2 className="font-serif text-reading font-medium">{t("privacy.fumsTitle")}</h2>
            <p className="mt-2 text-control leading-relaxed text-foreground">{t("privacy.fumsLead")}</p>
            <p className="mt-2 text-control leading-relaxed text-muted-foreground">{t("privacy.fumsWhy")}</p>
            <p className="mt-2 text-control leading-relaxed text-muted-foreground">{t("privacy.fumsBody")}</p>
            <Link to="/copyright" className="mt-2 inline-block text-control text-primary hover:underline">
              {t("copyright.title")} →
            </Link>
          </section>

          <section className="mt-8">
            <h2 className="font-serif text-reading font-medium">{t("privacy.deleteTitle")}</h2>
            <p className="mt-2 text-control leading-relaxed text-muted-foreground">
              {t("trust.deleteBody")}
            </p>
          </section>

          <section className="mt-8">
            <h2 className="font-serif text-reading font-medium">{t("privacy.operatorTitle")}</h2>
            <p className="mt-2 text-control leading-relaxed text-muted-foreground">
              {t("privacy.operatorBody", operator)}
            </p>
          </section>

          <section className="mt-8">
            <h2 className="font-serif text-reading font-medium">{t("privacy.contactTitle")}</h2>
            <p className="mt-2 text-control leading-relaxed text-muted-foreground">
              {t("privacy.contactBody")}
            </p>
            <a
              href={`mailto:${SUPPORT_EMAIL}`}
              className="mt-1 inline-block text-control text-primary hover:underline"
            >
              {SUPPORT_EMAIL}
            </a>
          </section>

          <Link
            to="/"
            className="mt-12 block text-meta text-muted-foreground hover:text-foreground"
          >
            ← {t("privacy.backToApp")}
          </Link>
        </div>
      </ScrollArea>
    </main>
  );
}
