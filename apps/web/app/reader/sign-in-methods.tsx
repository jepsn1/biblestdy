import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Card } from "~/components/card";
import { PasswordField } from "~/components/password-field";
import { AppleMark, GoogleMark } from "~/components/provider-button";
import { TextField } from "~/components/text-field";
import { Button } from "~/components/ui/button";
import { authClient } from "~/lib/auth-client";
import { NativeAuthCancelled } from "~/lib/native-auth";
import { addPasskey, deviceName, listPasskeys, removePasskey } from "~/lib/passkey";
import {
  loadWays,
  orThrow,
  passwordProblem,
  problem,
  sendCode,
  SignInError,
  signInWithCode,
  withProvider,
  type Provider,
} from "~/lib/sign-in";
import { connecting, returnedFromConnecting } from "./connecting";
import "../locales/sign-in";

/**
 * Settings → Ways to sign in: password, Google, Apple, passkeys. The e-mailed
 * code always works and can't be taken away, so nothing removed here locks
 * anyone out; the one exception (an address that Apple lends) keeps its Apple.
 * Forms open inside the card, under their row.
 */
const KEY = ["sign-in-methods"] as const;
const NAME = { google: "Google", apple: "Apple" } as const;
const RELAY = /@privaterelay\.appleid\.com$/i;

async function load() {
  const [accounts, passkeys, ways] = await Promise.all([authClient.listAccounts().then(orThrow), listPasskeys(), loadWays()]);
  return { accounts: accounts ?? [], passkeys, ways };
}

/** What is open under a row: one at a time. */
type Open =
  | { row: "password"; how: "change" | "code" }
  | { row: "account"; id: string }
  | { row: "passkey"; id: string }
  /** Signed in for more than a day: a code first, then what was asked. */
  | { row: "confirm"; at: string; then: () => Promise<void> };

export function SignInMethods({ email, as: Heading = "h3" }: { email: string; as?: "h2" | "h3" }) {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const heading = useId();
  const status = useRef<HTMLParagraphElement>(null);
  const { data, isError, refetch } = useQuery({ queryKey: KEY, queryFn: load });
  const [open, setOpen] = useState<Open | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<{ at: string; text: string } | null>(() => {
    // Back from Google's or Apple's page (web)
    const back = returnedFromConnecting();
    if (!back?.error) return null;
    const name = NAME[back.provider];
    return {
      at: back.provider,
      text: t(/already_linked/.test(back.error) ? "signin.ways.taken" : "signin.ways.connectFailed", { name }),
    };
  });

  const refresh = () => qc.invalidateQueries({ queryKey: KEY });

  /** What went well is said above the rows, where the focus goes too: the
   * button that did it may be gone. */
  function done(text: string | null) {
    setOpen(null);
    setNotice(text);
    status.current?.focus();
    return refresh();
  }

  /** Runs one thing from row `at`; `otherwise` = the sentence when it fails. */
  async function run(at: string, otherwise: string, action: () => Promise<void>) {
    if (busy) return;
    setBusy(at);
    setError(null);
    setNotice(null);
    try {
      await action();
    } catch (e) {
      if (e instanceof NativeAuthCancelled) return;
      if (e instanceof SignInError && e.code === "SESSION_NOT_FRESH") {
        try {
          await sendCode(email);
          setOpen({ row: "confirm", at, then: action });
        } catch (failed) {
          setError({ at, text: problem(failed, t("signin.sendError")) });
        }
        return;
      }
      const known: Record<string, string> = {
        PASSKEY_EXISTS: t("signin.ways.addExists"),
        LAST_WAY_IN: t("signin.ways.relay"),
        LINKING_FAILED: at in NAME ? t("signin.ways.taken", { name: NAME[at as Provider] }) : otherwise,
      };
      setError({ at, text: (e instanceof SignInError && known[e.code]) || problem(e, otherwise) });
    } finally {
      setBusy(null);
    }
  }

  const connect = (p: Provider) =>
    void run(p, t("signin.ways.connectFailed", { name: NAME[p] }), async () => {
      if (await withProvider(p, { link: true, returnTo: connecting(p) })) await done(null);
    });
  const disconnect = (providerId: string, accountId: string) =>
    void run(providerId, t("signin.ways.failed"), async () => {
      orThrow(await authClient.unlinkAccount({ providerId, accountId }));
      await done(null);
    });
  const add = () =>
    void run("passkeys", t("signin.ways.addFailed"), async () => {
      await addPasskey(deviceName());
      await done(t("signin.ways.addedNow"));
    });
  const remove = (id: string) =>
    void run(id, t("signin.ways.failed"), async () => {
      await removePasskey(id);
      await done(null);
    });

  const errorAt = (at: string) =>
    error?.at === at && (
      <p role="alert" className="px-[12px] pb-2 text-control text-destructive">
        {error.text}
      </p>
    );
  const confirmAt = (at: string) =>
    open?.row === "confirm" &&
    open.at === at && (
      <ConfirmForm
        email={email}
        onCancel={() => setOpen(null)}
        onConfirmed={() => {
          const { then } = open;
          setOpen(null);
          void run(at, t("signin.ways.failed"), then);
        }}
      />
    );

  if (!data)
    return (
      <section aria-labelledby={heading}>
        <Heading id={heading} className="label px-[20px] pb-[10px]">
          {t("signin.ways.title")}
        </Heading>
        <Card>
          <div className="panel-row flex-wrap gap-y-2 text-muted-foreground" role="status">
            {isError ? (
              <>
                <span className="grow">{t("signin.ways.loadFailed")}</span>
                <Button variant="soft" size="compact" onClick={() => void refetch()}>
                  {t("notice.retry")}
                </Button>
              </>
            ) : (
              t("settings.loading")
            )}
          </div>
        </Card>
      </section>
    );

  const { accounts, passkeys, ways } = data;
  const hasPassword = accounts.some((a) => a.providerId === "credential");
  const date = (value: string | Date) => new Intl.DateTimeFormat(i18n.language, { dateStyle: "medium" }).format(new Date(value));

  return (
    <section aria-labelledby={heading}>
      <Heading id={heading} className="label px-[20px] pb-[10px]">
        {t("signin.ways.title")}
      </Heading>
      <Card className="gap-0.5">
        <p ref={status} role="status" tabIndex={-1} className="panel-row outline-none empty:hidden">
          {notice}
        </p>

        <Row label={t("signin.ways.code")} hint={t("signin.ways.codeHint")} />

        <Row
          label={t("signin.ways.password")}
          hint={t(hasPassword ? "signin.ways.on" : "signin.ways.none")}
          action={
            open?.row !== "password" && {
              text: t(hasPassword ? "signin.ways.change" : "signin.ways.set"),
              onClick: () => {
                setNotice(null);
                setError(null);
                setOpen({ row: "password", how: hasPassword ? "change" : "code" });
              },
            }
          }
        />
        {open?.row === "password" && (
          <PasswordForm
            key={open.how}
            how={open.how}
            email={email}
            onForgot={() => setOpen({ row: "password", how: "code" })}
            onCancel={() => setOpen(null)}
            onSaved={() => void done(t(hasPassword ? "signin.ways.savedOut" : "signin.ways.saved"))}
          />
        )}

        {(["apple", "google"] as const).map((p) => {
          const mine = accounts.filter((a) => a.providerId === p);
          if (!mine.length && !ways[p]) return null;
          // Apple's mark is black or white, never our grey
          const mark = p === "apple" ? <AppleMark className="text-foreground" /> : <GoogleMark />;
          const stays = p === "apple" && RELAY.test(email);
          if (!mine.length)
            return (
              <div key={p}>
                <Row
                  icon={mark}
                  label={NAME[p]}
                  hint={t("signin.ways.notConnected")}
                  action={{
                    text: t(busy === p ? "signin.ways.connecting" : "signin.ways.connect"),
                    onClick: () => connect(p),
                    busy: !!busy,
                  }}
                />
                {errorAt(p)}
                {confirmAt(p)}
              </div>
            );
          return mine.map((a) => (
            <div key={a.id}>
              <Row
                icon={mark}
                label={NAME[p]}
                hint={t(stays ? "signin.ways.relay" : "signin.ways.connected")}
                action={
                  !stays &&
                  !(open?.row === "account" && open.id === a.id) && {
                    text: t("signin.ways.disconnect"),
                    onClick: () => setOpen({ row: "account", id: a.id }),
                  }
                }
              />
              {open?.row === "account" && open.id === a.id && (
                <Question
                  text={t("signin.ways.disconnectAsk", { name: NAME[p], email })}
                  yes={t("signin.ways.disconnect")}
                  busy={!!busy}
                  onYes={() => disconnect(p, a.accountId)}
                  onNo={() => setOpen(null)}
                />
              )}
              {errorAt(p)}
              {confirmAt(p)}
            </div>
          ));
        })}

        {passkeys.map((k) => (
          <div key={k.id}>
            <Row
              label={[t("signin.ways.passkey"), k.name].filter(Boolean).join(" · ")}
              hint={k.createdAt ? t("signin.ways.added", { date: date(k.createdAt) }) : undefined}
              action={
                !(open?.row === "passkey" && open.id === k.id) && {
                  text: t("signin.ways.remove"),
                  onClick: () => setOpen({ row: "passkey", id: k.id }),
                }
              }
            />
            {open?.row === "passkey" && open.id === k.id && (
              <Question
                text={t("signin.ways.removeAsk", { email })}
                yes={t("signin.ways.remove")}
                busy={!!busy}
                onYes={() => remove(k.id)}
                onNo={() => setOpen(null)}
              />
            )}
            {errorAt(k.id)}
          </div>
        ))}
        {ways.passkey && (
          <div>
            <Row
              label={t("signin.ways.passkeys")}
              hint={t("signin.ways.passkeysHint")}
              action={{ text: t(busy === "passkeys" ? "signin.ways.adding" : "signin.ways.add"), onClick: add, busy: !!busy }}
            />
            {errorAt("passkeys")}
            {confirmAt("passkeys")}
          </div>
        )}
      </Card>
    </section>
  );
}

function Row({
  icon,
  label,
  hint,
  action,
}: {
  icon?: React.ReactNode;
  label: string;
  hint?: string;
  action?: false | { text: string; onClick: () => void; busy?: boolean };
}) {
  const id = useId();
  return (
    <div className="panel-row flex-wrap gap-y-2">
      {icon}
      <span className="flex min-w-0 flex-1 basis-[9rem] flex-col">
        <span id={id}>{label}</span>
        {hint && <span className="text-control text-muted-foreground">{hint}</span>}
      </span>
      {action && (
        <Button variant="soft" size="compact" aria-describedby={id} aria-disabled={action.busy} onClick={() => !action.busy && action.onClick()}>
          {action.text}
        </Button>
      )}
    </div>
  );
}

/** "Remove this?" under its row. The focus starts on the way out. */
function Question({ text, yes, busy, onYes, onNo }: { text: string; yes: string; busy: boolean; onYes: () => void; onNo: () => void }) {
  const { t } = useTranslation();
  return (
    <div role="group" aria-label={text} className={FORM}>
      <p className="text-phone text-pretty">{text}</p>
      <div className={BUTTONS}>
        {/* eslint-disable-next-line jsx-a11y/no-autofocus -- it takes the place of the button just pressed */}
        <Button variant="soft" size="touch" autoFocus onClick={onNo}>
          {t("signin.ways.keep")}
        </Button>
        <Button variant="destructive" size="touch" aria-disabled={busy} onClick={onYes}>
          {yes}
        </Button>
      </div>
    </div>
  );
}

/** A new password: with the current one, or (none yet, or forgotten) with a
 * code from the e-mail, exactly as on the sign-in page. */
function PasswordForm({
  how,
  email,
  onForgot,
  onCancel,
  onSaved,
}: {
  how: "change" | "code";
  email: string;
  onForgot: () => void;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const { t } = useTranslation();
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ on: "current" | "new" | "code"; text: string } | null>(null);

  async function save() {
    const wrong = passwordProblem(password);
    if (wrong) return setError({ on: "new", text: wrong });
    setBusy(true);
    setError(null);
    try {
      if (how === "change") {
        orThrow(await authClient.changePassword({ currentPassword: current, newPassword: password, revokeOtherSessions: true }));
        onSaved();
      } else if (!sent) {
        await sendCode(email);
        setSent(true);
      } else {
        await signInWithCode(email, code, password);
        onSaved();
      }
    } catch (e) {
      const on = how === "change" ? "current" : sent ? "code" : "new";
      setError({
        on,
        text: problem(e, t(({ current: "signin.ways.wrongCurrent", code: "signin.codeError", new: "signin.sendError" } as const)[on])),
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      className={FORM}
      onSubmit={(e) => {
        e.preventDefault();
        if (!busy) void save();
      }}
    >
      {/* So a password manager knows whose it is */}
      <input type="text" name="username" autoComplete="username" value={email} readOnly hidden />
      {how === "change" && (
        <PasswordField
          label={t("signin.ways.current")}
          autoComplete="current-password"
          required
          // eslint-disable-next-line jsx-a11y/no-autofocus -- it opened under the button just pressed
          autoFocus
          value={current}
          onChange={(e) => setCurrent(e.target.value)}
          error={error?.on === "current" && error.text}
        />
      )}
      {how === "change" && (
        <Button variant="soft" size="compact" className="-mt-2 self-start" onClick={onForgot}>
          {t("signin.ways.lost")}
        </Button>
      )}
      {!sent && (
        <PasswordField
          label={t("signin.newPassword")}
          autoComplete="new-password"
          required
          // eslint-disable-next-line jsx-a11y/no-autofocus -- it opened under the button just pressed
          autoFocus={how === "code"}
          hint={how === "code" ? `${t("signin.rule")} ${t("signin.proof")}` : t("signin.rule")}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={error?.on === "new" && error.text}
        />
      )}
      {sent && (
        <CodeField
          lead={
            <>
              {t("signin.sentTo")} <span className="wrap-anywhere">{email}</span>. {t("signin.typeCodeApp")}
            </>
          }
          value={code}
          onChange={setCode}
          error={error?.on === "code" && error.text}
        />
      )}
      <div className={BUTTONS}>
        <Button variant="ghost" size="touch" onClick={onCancel}>
          {t("signin.ways.cancel")}
        </Button>
        <Button type="submit" variant="paper" size="touch" aria-disabled={busy}>
          {how === "code" && !sent ? t(busy ? "signin.sending" : "signin.send") : t(busy ? "signin.ways.saving" : "signin.ways.save")}
        </Button>
      </div>
    </form>
  );
}

function CodeField({ lead, value, onChange, error }: { lead: React.ReactNode; value: string; onChange: (v: string) => void; error: React.ReactNode }) {
  const { t } = useTranslation();
  const id = useId();
  return (
    <>
      <p id={id} className="text-phone text-pretty wrap-anywhere">
        {lead}
      </p>
      <TextField
        label={t("signin.code")}
        inputMode="numeric"
        autoComplete="one-time-code"
        required
        // eslint-disable-next-line jsx-a11y/no-autofocus -- it takes the place of the field just sent
        autoFocus
        className="**:data-[slot=input]:tabular-nums"
        aria-describedby={id}
        placeholder="123456"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        error={error}
      />
    </>
  );
}

/** The session is old: a code makes a fresh one, and then what was asked runs. */
function ConfirmForm({ email, onConfirmed, onCancel }: { email: string; onConfirmed: () => void; onCancel: () => void }) {
  const { t } = useTranslation();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      await signInWithCode(email, code);
      onConfirmed();
    } catch (e) {
      setError(problem(e, t("signin.codeError")));
      setBusy(false);
    }
  }
  return (
    <form
      className={FORM}
      onSubmit={(e) => {
        e.preventDefault();
        if (!busy) void confirm();
      }}
    >
      <CodeField lead={t("signin.ways.confirm", { email })} value={code} onChange={setCode} error={error} />
      <div className={BUTTONS}>
        <Button variant="ghost" size="touch" onClick={onCancel}>
          {t("signin.ways.cancel")}
        </Button>
        <Button type="submit" variant="paper" size="touch" aria-disabled={busy}>
          {t(busy ? "signin.verifying" : "signin.ways.confirmButton")}
        </Button>
      </div>
    </form>
  );
}

/** Opened under its row: the text on the rows' line. */
const FORM = "flex flex-col gap-5 px-[12px] pt-2 pb-[12px]";
const BUTTONS = "flex flex-wrap justify-end gap-3";
