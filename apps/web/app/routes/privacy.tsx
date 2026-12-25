import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation, useNavigate } from "react-router";
import { BackLink, PageTitle } from "~/components/page-header";
import { ProsePage } from "~/components/prose-page";
import { operator } from "~/lib/app-info";
import i18n from "~/lib/i18n";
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
  const { hash, state } = useLocation();
  const paperTitle = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (hash !== "#paper") return;
    paperTitle.current?.scrollIntoView({ block: "start" });
    paperTitle.current?.focus({ preventScroll: true });
  }, [hash]);

  // Followed from Settings' page: back there, named (as on /copyright)
  const navigate = useNavigate();
  const from = (state as { from?: unknown } | null)?.from;

  return (
    <ProsePage
      back={
        typeof from === "string" ? (
          <BackLink onBack={() => void navigate(-1)}>{t("copyright.backTo", { ref: from })}</BackLink>
        ) : (
          <BackLink to="/">{t("privacy.backToApp")}</BackLink>
        )
      }
      title={<PageTitle count={`${t("privacy.updated")} 2026-12-26`}>{t("privacy.title")}</PageTitle>}
    >
      <section className="prose-part">
        <h2>{t("privacy.storeTitle")}</h2>
        <p>{t("trust.storeBody")}</p>
      </section>

      <section className="prose-part">
        <h2>{t("trust.signIn.title")}</h2>
        <p>{t("trust.signIn.lead")}</p>
        <ul className="flex list-disc flex-col gap-2 pl-5 marker:text-muted-foreground">
          {(["password", "google", "apple", "passkey"] as const).map((way) => (
            <li key={way}>{t(`trust.signIn.ways.${way}`)}</li>
          ))}
        </ul>
        <p>{t("trust.signIn.end")}</p>
      </section>

      <section className="prose-part">
        <h2>{t("privacy.trackTitle")}</h2>
        <p>{t("trust.trackBody")}</p>
      </section>

      <section className="prose-part">
        <h2 ref={paperTitle} tabIndex={-1} className="scroll-mt-6">
          {t("trust.paper.title")}
        </h2>
        <p>{t("trust.paper.lead")}</p>
        <p>{t("trust.paper.consent")}</p>
        <p>{t("trust.paper.sent")}</p>
        <h3 className="font-medium">{t("trust.paper.keptTitle")}</h3>
        <ul className="flex list-disc flex-col gap-2 pl-5 marker:text-muted-foreground">
          {KEPT.map((k) => (
            <li key={k}>{t(`trust.paper.kept.${k}`)}</li>
          ))}
        </ul>
      </section>

      <section className="prose-part">
        <h2>{t("privacy.fumsTitle")}</h2>
        <p>{t("privacy.fumsLead")}</p>
        <p>{t("privacy.fumsWhy")}</p>
        <p>{t("privacy.fumsBody")}</p>
        <Link to="/copyright" className="self-start">
          {t("copyright.title")}
        </Link>
      </section>

      <section className="prose-part">
        <h2>{t("privacy.deleteTitle")}</h2>
        <p>{t("trust.deleteBody")}</p>
      </section>

      <section className="prose-part">
        <h2>{t("privacy.operatorTitle")}</h2>
        <p>{t("privacy.operatorBody", operator)}</p>
      </section>

      <section className="prose-part">
        <h2>{t("privacy.contactTitle")}</h2>
        <p>{t("privacy.contactBody")}</p>
        <a href={`mailto:${SUPPORT_EMAIL}`} className="self-start">
          {SUPPORT_EMAIL}
        </a>
      </section>
    </ProsePage>
  );
}
