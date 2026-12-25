import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useSearchParams } from "react-router";
import { BackLink, PageTitle } from "~/components/page-header";
import { LogoRow, ShortPage } from "~/components/short-page";
import { TextField } from "~/components/text-field";
import { Button } from "~/components/ui/button";
import { operator } from "~/lib/app-info";
import { isNativeShell } from "~/lib/api-base";
import { authClient } from "~/lib/auth-client";
import i18n, { setUiLanguage } from "~/lib/i18n";
import { nextFromSearch } from "~/lib/next-path";
import { redirectIfAuthed } from "~/lib/require-auth";
import type { Route } from "./+types/signin";

export function meta() {
  return [{ title: i18n.t("signin.metaTitle") }];
}

export async function clientLoader({ request }: Route.ClientLoaderArgs) {
  await redirectIfAuthed(nextFromSearch(new URL(request.url).search));
  return null;
}

type Step = "email" | "code";

/** The app (#18) signs in by code only: a magic link opens the browser, not
 * the app (universal links are out of scope), so it isn't sent or promised. */
const codeOnly = isNativeShell();

export default function SignIn() {
  const { t, i18n: i18next } = useTranslation();
  const navigate = useNavigate();
  // Where to go once signed in: the page that sent the reader here (an
  // expired session, a deep link) — same-origin paths only
  const [params] = useSearchParams();
  const next = nextFromSearch(params.toString());
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const about = useId();

  async function sendCode(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    // Send both: OTP code (typed here) and a magic link (clickable in email)
    // — the code alone in the app. The email is written in the UI language,
    // not the browser's (api email.ts)
    const fetchOptions = { headers: { "Accept-Language": i18next.language } };
    const [otp] = await Promise.all([
      authClient.emailOtp.sendVerificationOtp({ email, type: "sign-in", fetchOptions }),
      !codeOnly && authClient.signIn.magicLink({ email, callbackURL: next, fetchOptions }),
    ]);
    setBusy(false);
    if (otp.error) {
      setError(t("signin.sendError"));
      return;
    }
    setStep("code");
  }

  async function verifyCode(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    const { error } = await authClient.signIn.emailOtp({ email, otp: code });
    setBusy(false);
    if (error) {
      setError(t(codeOnly ? "signin.codeErrorApp" : "signin.codeError"));
      return;
    }
    navigate(next, { replace: true });
  }

  return (
    <ShortPage>
      {/* The way back takes the logo's place, so nothing moves */}
      {step === "email" ? (
        <LogoRow />
      ) : (
        <BackLink
          onBack={() => {
            setStep("email");
            setCode("");
            setError(null);
          }}
        >
          {t("signin.differentEmail")}
        </BackLink>
      )}
      <div className="mt-1">
        {step === "email" ? (
          <PageTitle count={<span id={about} className="block text-pretty">{t("signin.subtitle")}</span>}>{t("signin.title")}</PageTitle>
        ) : (
          <PageTitle
            count={
              <span id={about} className="block text-pretty">
                {t("signin.sentTo")} <span className="break-words text-foreground">{email}</span>.{" "}
                {t(codeOnly ? "signin.typeCodeApp" : "signin.typeCode")}
              </span>
            }
          >
            {t("signin.codeTitle")}
          </PageTitle>
        )}
      </div>

      {/* Each step has its own form (`key`): React would otherwise keep the
          first one's field, and the code's would never get the focus */}
      {step === "email" ? (
        <form key="email" onSubmit={sendCode} className={FORM}>
          <TextField
            type="email"
            required
            // eslint-disable-next-line jsx-a11y/no-autofocus -- sign-in page's only field
            autoFocus
            label={t("signin.email")}
            placeholder={t("signin.emailPlaceholder")}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={error}
          />
          <Button type="submit" variant="paper" size="touch" aria-disabled={busy}>
            {busy ? t("signin.sending") : t("signin.send")}
          </Button>
        </form>
      ) : (
        <form key="code" onSubmit={verifyCode} className={FORM}>
          <TextField
            inputMode="numeric"
            autoComplete="one-time-code"
            required
            // eslint-disable-next-line jsx-a11y/no-autofocus -- code step replaces the email form; move focus to its only field
            autoFocus
            label={t("signin.code")}
            placeholder="123456"
            aria-describedby={about}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            error={error}
          />
          <Button type="submit" variant="paper" size="touch" aria-disabled={busy}>
            {busy ? t("signin.verifying") : t("signin.verify")}
          </Button>
        </form>
      )}

      <div className="mt-5 flex flex-wrap gap-x-6">
        <button
          type="button"
          aria-label={t("nav.language")}
          onClick={() => setUiLanguage(i18next.language.startsWith("da") ? "en" : "da")}
          className="foot-link"
        >
          {i18next.language.startsWith("da") ? "English" : "Dansk"}
        </button>
        <Link to="/privacy" className="foot-link">
          {t("settings.privacy")}
        </Link>
      </div>
      <p className="text-control text-muted-foreground">{t("signin.operatedBy", operator)}</p>
    </ShortPage>
  );
}

/** One card, its field and its button: the same on phone and desktop. */
const FORM = "mt-7 flex flex-col gap-5 surface-card p-[20px] **:data-[slot=input]:tabular-nums";
