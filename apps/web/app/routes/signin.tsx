import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useSearchParams } from "react-router";
import { ScanFace } from "lucide-react";
import { BackLink, PageTitle } from "~/components/page-header";
import { PasswordField } from "~/components/password-field";
import { ProviderButton } from "~/components/provider-button";
import { LogoRow, ShortPage } from "~/components/short-page";
import { TextField } from "~/components/text-field";
import { Button } from "~/components/ui/button";
import { operator } from "~/lib/app-info";
import { isNativeShell } from "~/lib/api-base";
import { authClient } from "~/lib/auth-client";
import i18n, { setUiLanguage } from "~/lib/i18n";
import { NativeAuthCancelled } from "~/lib/native-auth";
import { nextFromSearch, signinHref } from "~/lib/next-path";
import { signInWithPasskey } from "~/lib/passkey";
import { redirectIfAuthed } from "~/lib/require-auth";
import {
  lastWay,
  loadWays,
  orThrow,
  passwordProblem,
  problem,
  rememberWay,
  sendCode,
  signInWithCode,
  withProvider,
  type Provider,
  type Way,
} from "~/lib/sign-in";
import "../locales/sign-in";
import type { Route } from "./+types/signin";

export function meta() {
  return [{ title: i18n.t("signin.metaTitle") }];
}

export async function clientLoader({ request }: Route.ClientLoaderArgs) {
  // Together, so the first picture is the right one and no button drops in
  const [ways] = await Promise.all([loadWays(), redirectIfAuthed(nextFromSearch(new URL(request.url).search))]);
  return { ways, last: lastWay() };
}

/**
 * start:    Apple and Google, or an e-mail for a code; the rest one step away
 * password: e-mail and password
 * create / reset: a new password, proven by the code that follows
 * code:     the code from the e-mail
 */
type Step = "start" | "password" | "create" | "reset" | "code";

/** The app (#18) signs in by code only: a magic link opens the browser, not
 * the app (universal links are out of scope), so it isn't sent or promised. */
const codeOnly = isNativeShell();

/** A passkey by the name people know it by on their phone. */
const PASSKEY_WORD =
  typeof navigator === "undefined" ? "signin.usePasskey"
  : /iPhone/.test(navigator.userAgent) ? "signin.useFace"
  : /Android/.test(navigator.userAgent) ? "signin.useFinger"
  : "signin.usePasskey";

/** Google's or Apple's answer when they sent the reader back without one. */
function returnedError(error: string | null): string | null {
  if (!error || /denied|cancel/.test(error)) return null;
  return i18n.t(/not_verified/.test(error) ? "signin.unverified" : "signin.socialFailed");
}

export default function SignIn({ loaderData: { ways, last } }: Route.ComponentProps) {
  const { t, i18n: i18next } = useTranslation();
  const navigate = useNavigate();
  // Where to go once signed in: the page that sent the reader here (an
  // expired session, a deep link) — same-origin paths only
  const [params] = useSearchParams();
  const next = nextFromSearch(params.toString());
  // Who used a password here last meets it first
  const [step, setStep] = useState<Step>(last === "password" ? "password" : "start");
  /** The code form's error is the field's; the big buttons have their own line. */
  const [above, setAbove] = useState(true);
  /** The step the code belongs to: where "back" goes from it. */
  const [asked, setAsked] = useState<"start" | "create" | "reset">("start");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(() => returnedError(params.get("error")));
  const [notice, setNotice] = useState<string | null>(null);
  const about = useId();
  const providers = (["apple", "google"] as const).filter((p) => ways[p]);

  function go(to: Step) {
    setStep(to);
    setError(null);
    setNotice(null);
    setCode("");
    if (to !== "code") setPassword("");
  }

  /** One thing at a time; closing the system's sheet is not an error. */
  async function run(what: string, otherwise: string, action: () => Promise<Way | null>) {
    if (busy) return;
    setBusy(what);
    setAbove(["apple", "google", "passkey"].includes(what));
    setError(null);
    setNotice(null);
    try {
      const way = await action();
      if (!way) return;
      rememberWay(way);
      await navigate(next, { replace: true });
    } catch (e) {
      if (!(e instanceof NativeAuthCancelled)) setError(problem(e, otherwise));
    } finally {
      setBusy(null);
    }
  }

  const withCode = (e: React.FormEvent) => {
    e.preventDefault();
    void run("send", t("signin.sendError"), async () => {
      await sendCode(email, codeOnly ? undefined : { next });
      setAsked("start");
      go("code");
      return null;
    });
  };

  const withNewPassword = (e: React.FormEvent) => {
    e.preventDefault();
    const wrong = passwordProblem(password);
    if (wrong) return setError(wrong);
    void run("send", t("signin.sendError"), async () => {
      // No link: it would sign in without the password
      await sendCode(email);
      setAsked(step === "reset" ? "reset" : "create");
      go("code");
      return null;
    });
  };

  const verify = (e: React.FormEvent) => {
    e.preventDefault();
    void run("verify", t("signin.codeError"), async () => {
      const chosen = asked === "start" ? undefined : password;
      await signInWithCode(email, code, chosen);
      return chosen === undefined ? "code" : "password";
    });
  };

  const again = () =>
    void run("again", t("signin.sendError"), async () => {
      await sendCode(email, asked === "start" && !codeOnly ? { next } : undefined);
      setCode("");
      setNotice(t("signin.sentAgain"));
      return null;
    });

  const withPassword = (e: React.FormEvent) => {
    e.preventDefault();
    void run("password", t("signin.wrong"), async () => {
      const answer = await authClient.signIn.email({ email, password });
      // Too many tries: the other ways in still work
      if (answer.error?.status === 429) {
        setError(t("signin.passwordRests"));
        return null;
      }
      orThrow(answer);
      return "password";
    });
  };

  const passkey = () =>
    void run("passkey", t("signin.passkeyFailed"), async () => {
      await signInWithPasskey();
      return "passkey";
    });

  const provider = (p: Provider) =>
    void run(p, t("signin.socialFailed"), async () => {
      // On the web the browser leaves here; it comes back signed in, to
      // /signin, which sends it on to `next`
      if (await withProvider(p, { returnTo: signinHref(next) })) return p;
      rememberWay(p);
      return null;
    });

  const passkeyButton = (
    <Button variant="soft" size="touch" className={HALF} aria-disabled={!!busy} onClick={passkey}>
      <ScanFace aria-hidden />
      {busy === "passkey" ? t("signin.waiting") : t(PASSKEY_WORD)}
    </Button>
  );
  const passkeyFirst = ways.passkey && last === "passkey";

  const emailField = (props: { error?: React.ReactNode; autoFocus?: boolean }) => (
    <TextField
      type="email"
      name="email"
      // With a password beside it this is the user name managers fill in
      autoComplete="username"
      inputMode="email"
      autoCapitalize="none"
      required
      label={t("signin.email")}
      placeholder={t("signin.emailPlaceholder")}
      value={email}
      onChange={(e) => setEmail(e.target.value)}
      {...props}
    />
  );

  const sub: Record<Step, React.ReactNode> = {
    start: t("signin.subtitle"),
    password: null,
    create: t("signin.proof"),
    reset: t("signin.proof"),
    code: (
      <>
        {t("signin.sentTo")} <span className="wrap-anywhere text-foreground">{email}</span>.{" "}
        {t(codeOnly || asked !== "start" ? "signin.typeCodeApp" : "signin.typeCode")}
      </>
    ),
  };

  return (
    <ShortPage>
      {/* The way back takes the logo's place, so nothing moves */}
      {step === "start" ? (
        <LogoRow />
      ) : (
        <BackLink swipe={false} onBack={() => go(step === "code" ? asked : step === "password" ? "start" : "password")}>
          {t(step === "code" ? "signin.differentEmail" : step === "password" ? "signin.otherWays" : "signin.passwordTitle")}
        </BackLink>
      )}
      <div className="mt-1">
        <PageTitle
          count={
            sub[step] && (
              <span id={about} className="block text-pretty">
                {sub[step]}
              </span>
            )
          }
        >
          {t(`signin.${step === "start" || step === "password" ? "title" : (`${step}Title` as const)}`)}
        </PageTitle>
      </div>

      {/* Each step has its own form (`key`): React would otherwise keep the
          first one's field, and the code's would never get the focus */}
      {step === "start" && (
        <div className={CARD}>
          {error && above && (
            <p role="alert" className="text-control text-destructive">
              {error}
            </p>
          )}
          {(providers.length > 0 || passkeyFirst) && (
            <>
              <div className="flex flex-col gap-3">
                {passkeyFirst && <div className="flex">{passkeyButton}</div>}
                {providers.map((p) => (
                  <ProviderButton key={p} provider={p} busy={!!busy} onClick={() => provider(p)} />
                ))}
              </div>
              <p className="text-center text-control text-muted-foreground">{t("signin.or")}</p>
            </>
          )}
          <form key="start" onSubmit={withCode} className="flex flex-col gap-5">
            {/* Buttons above it: no keyboard over them before it's asked for */}
            {emailField({ error: !above && error, autoFocus: providers.length === 0 && !passkeyFirst })}
            <Button type="submit" variant="paper" size="touch" aria-disabled={!!busy}>
              {busy === "send" ? t("signin.sending") : t("signin.send")}
            </Button>
          </form>
          <div className="flex flex-wrap gap-3">
            <Button variant="soft" size="touch" className={HALF} onClick={() => go("password")}>
              {t("signin.usePassword")}
            </Button>
            {ways.passkey && !passkeyFirst && passkeyButton}
          </div>
        </div>
      )}

      {step === "password" && (
        <form key="password" onSubmit={withPassword} className={CARD}>
          {emailField({ autoFocus: !email })}
          <PasswordField
            label={t("signin.password")}
            name="password"
            autoComplete="current-password"
            required
            // eslint-disable-next-line jsx-a11y/no-autofocus -- the address is filled in already
            autoFocus={!!email}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={error}
          />
          <Button type="submit" variant="paper" size="touch" aria-disabled={!!busy}>
            {busy ? t("signin.signingIn") : t("signin.signIn")}
          </Button>
          <div className="flex flex-wrap gap-3">
            <Button variant="soft" size="touch" className={HALF} onClick={() => go("reset")}>
              {t("signin.forgot")}
            </Button>
            <Button variant="soft" size="touch" className={HALF} onClick={() => go("create")}>
              {t("signin.create")}
            </Button>
          </div>
        </form>
      )}

      {(step === "create" || step === "reset") && (
        <form key={step} onSubmit={withNewPassword} className={CARD}>
          {emailField({ autoFocus: !email })}
          <PasswordField
            label={t(step === "create" ? "signin.password" : "signin.newPassword")}
            name="new-password"
            autoComplete="new-password"
            required
            // eslint-disable-next-line jsx-a11y/no-autofocus -- the address is filled in already
            autoFocus={!!email}
            hint={t("signin.rule")}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={error}
          />
          <Button type="submit" variant="paper" size="touch" aria-disabled={!!busy}>
            {busy ? t("signin.sending") : t("signin.send")}
          </Button>
        </form>
      )}

      {step === "code" && (
        <form key="code" onSubmit={verify} className={CARD}>
          <TextField
            inputMode="numeric"
            autoComplete="one-time-code"
            required
            // eslint-disable-next-line jsx-a11y/no-autofocus -- code step replaces the form before it; move focus to its only field
            autoFocus
            label={t("signin.code")}
            placeholder="123456"
            aria-describedby={about}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            error={error}
          />
          <Button type="submit" variant="paper" size="touch" aria-disabled={!!busy}>
            {busy === "verify" ? t("signin.verifying") : t("signin.verify")}
          </Button>
          <Button variant="soft" size="touch" aria-disabled={!!busy} onClick={again}>
            {busy === "again" ? t("signin.sending") : t("signin.again")}
          </Button>
          <p role="status" className="text-control text-muted-foreground empty:hidden">
            {notice}
          </p>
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

/** One card, its fields and its buttons: the same on phone and desktop. */
const CARD = "mt-7 flex flex-col gap-5 surface-card p-[20px] **:data-[slot=input]:tabular-nums";
/** Two quiet ways on, side by side while their words fit. */
const HALF = "flex-1 basis-[8.5rem] px-[10px]";
