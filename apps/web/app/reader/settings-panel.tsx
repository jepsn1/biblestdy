import { useQueryClient } from "@tanstack/react-query";
import { Fragment, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router";
import { HIGHLIGHT_COLORS, READER_STYLES, TEXT_SIZES } from "@biblestdy/shared";
import { ChevronRight, LogIn, LogOut, Monitor, MonitorDown, Moon, Share, SquarePlus, Sun } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "~/components/ui/alert-dialog";
import { Button, buttonVariants } from "~/components/ui/button";
import { usePwaInstall } from "~/hooks/use-pwa-install";
import { API_BIBLE_URL, appChannel, appVersion } from "~/lib/app-info";
import { authClient } from "~/lib/auth-client";
import { clearAllDrafts } from "~/lib/note-drafts";
import { forgetSession } from "~/lib/session";
import { setUiLanguage } from "~/lib/i18n";
import { signinHref } from "~/lib/next-path";
import { useLiveShortcut } from "~/lib/shortcuts";
import { signedInUser } from "~/lib/signed-in";
import { applyReaderStyle, saveReaderStyle, useReaderStyle } from "~/lib/reader-style";
import { applyTextSize, saveTextSize, useTextSize } from "~/lib/text-size";
import { setThemePref, THEME_PREFS, useThemePref } from "~/lib/theme";
import { notifyError } from "~/lib/notify";
import i18n from "~/lib/i18n";
import { Card } from "~/components/card";
import { InlineNotice } from "~/components/inline-notice";
import { Segmented } from "~/components/segmented";
import { TextField } from "~/components/text-field";
import { cn, focusRing } from "~/lib/utils";
import { api } from "~/lib/query";
import { HIGHLIGHT_SWATCH } from "./highlight-colors";
import { SingleKeysSwitch } from "./shortcuts-dialog";
import { SignInMethods } from "./sign-in-methods";
import { SupportLinks } from "./support-links";
import { replayTours } from "../notes/tour-memory";
import { showToursAgain } from "../notes/tour-replay";
import { useTabPhone } from "../tabs/bar-state";
import { forgetTabs } from "../tabs/use-tab-spot";
import { clearHeldPages } from "../paper/held-pages";
import { PAPER_READINGS_KEY, PAPER_STATUS_KEY, usePaperStatus } from "../paper/open-paper";
import { PushRow } from "../paper/push-row";
import "../locales/trust";

/*
 * The settings' rows and two confirms, for the reader's popover and drawer
 * (account-settings.tsx) and the phone's Settings page (routes/settings.tsx).
 * Code-split: it loads when the reader is idle or reaches for the chip, or
 * with the page, never in the reader's first paint (bundle budget).
 */

/** One card of the settings under its small name. */
function Group({ title, as: Heading = "h3", children }: { title: string; /** `h2` right under a page's title. */ as?: "h2" | "h3"; children: React.ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id}>
      <Heading id={id} className="label px-[20px] pb-[10px]">
        {title}
      </Heading>
      <Card className="gap-0.5">{children}</Card>
    </section>
  );
}

/** One settings row (#62): label left, control right. The control goes under
 * its label when it doesn't fit beside it (large text). */
function SettingRow({
  label,
  labelId,
  under = false,
  children,
}: {
  label: string;
  labelId: string;
  /** Always under its label, as wide as the row. */
  under?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="panel-row flex-wrap gap-y-2">
      <span id={labelId} className={cn("grow-[999]", under && "basis-full")}>
        {label}
      </span>
      {children}
    </div>
  );
}

/** Style/size apply locally at once; a failed account save says so (#64)
 * — otherwise the next load would quietly revert it. Signed out there is no
 * account to save to: this device keeps them. */
function saveStyle(style: Parameters<typeof saveReaderStyle>[0]) {
  if (!signedInUser()) return applyReaderStyle(style);
  saveReaderStyle(style).catch((e: unknown) =>
    notifyError(e, {
      place: "settings",
      // What's in effect (#257 panel D7): this device has it, the account not
      message: i18n.t("notice.styleNotSaved", { value: i18n.t(`readerStyle.${style}`) }),
      retry: () => saveStyle(style),
    }),
  );
}
function saveSize(size: Parameters<typeof saveTextSize>[0]) {
  if (!signedInUser()) return applyTextSize(size);
  saveTextSize(size).catch((e: unknown) =>
    notifyError(e, { place: "settings", message: i18n.t("notice.sizeNotSaved", { value: `${size}%` }), retry: () => saveSize(size) }),
  );
}

/** Taking back the yes to reading paper pages: one press, as easy as giving it
 * was. Only there once given; the yes itself is asked for where a page is
 * scanned, with its full wording. Still there when no reader is on. */
function PaperConsentRow({ from }: { from?: BackTo }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const id = useId();
  const consented = usePaperStatus()?.consented === true;
  const [state, setState] = useState<"idle" | "stopping" | "stopped" | "failed">("idle");
  const box = useRef<HTMLDivElement>(null);

  async function stop() {
    setState("stopping");
    try {
      await api("/api/paper/consent", { method: "DELETE" });
    } catch (e) {
      console.error("[paper consent]", e);
      setState("failed");
      return;
    }
    // The button goes: the focus waits here, not at the top of the settings
    box.current?.focus();
    setState("stopped");
    void qc.invalidateQueries({ queryKey: PAPER_STATUS_KEY });
    void qc.invalidateQueries({ queryKey: PAPER_READINGS_KEY });
  }

  if (!consented && state !== "stopped") return null;
  return (
    <div ref={box} tabIndex={-1} className="outline-none">
      <p role="status" className="panel-row empty:hidden">
        {state === "stopped" ? t("trust.setting.stopped") : ""}
      </p>
      {state !== "stopped" && (
        <div className="panel-row flex-wrap gap-y-2">
          <span className="flex min-w-0 flex-1 basis-[11rem] flex-col">
            <span id={`${id}-label`}>{t("trust.setting.label")}</span>
            <span id={`${id}-hint`}>
              {t("trust.setting.hint")}{" "}
              <Link to="/privacy#paper" state={from} className={cn("rounded-chip underline underline-offset-4 hover:text-foreground", focusRing)}>
                {t("trust.setting.more")}
              </Link>
            </span>
          </span>
          <Button
            variant="soft"
            size="compact"
            aria-describedby={`${id}-label ${id}-hint`}
            aria-disabled={state === "stopping"}
            onClick={() => state !== "stopping" && void stop()}
          >
            {t(state === "stopping" ? "trust.setting.stopping" : "trust.setting.stop")}
          </Button>
        </div>
      )}
      {state === "failed" && (
        <p role="alert" className="px-[12px] pb-2 text-control text-destructive">
          {t("trust.setting.failed")}
        </p>
      )}
    </div>
  );
}

/** Install the app: the browser's own question, or the way there in Safari,
 * which has none to ask. Nothing when it can't be installed, or already is. */
function InstallCard() {
  const { t } = useTranslation();
  const pwa = usePwaInstall();
  if (pwa.kind === "unavailable") return null;
  if (pwa.kind === "prompt") {
    return (
      <Card>
        <button type="button" className="panel-row row-answers" onClick={() => void pwa.install()}>
          <MonitorDown aria-hidden />
          <span className="flex min-w-0 flex-1 flex-col">
            <span>{t("nav.install")}</span>
            <span>{t("nav.installIosWhy")}</span>
          </span>
        </button>
      </Card>
    );
  }
  const steps = [
    [<Share key="s" aria-hidden />, t("nav.installIosStep1")],
    [<SquarePlus key="a" aria-hidden />, t("nav.installIosStep2")],
  ] as const;
  return (
    <Card>
      <div className="panel-row">
        <MonitorDown aria-hidden />
        <span className="flex-1">{t("nav.installIosTitle")}</span>
      </div>
      <ol className="flex flex-col gap-2 pr-[12px] pb-[12px] pl-[calc(1.25rem+24px)] text-control text-muted-foreground">
        {steps.map(([icon, step]) => (
          <li key={step} className="flex items-center gap-2 [&>svg]:size-4 [&>svg]:shrink-0">
            {icon}
            {step}
          </li>
        ))}
      </ol>
    </Card>
  );
}

/** What privacy and copyright call their way back (`location.state`). */
type BackTo = { from: string };

/** A row that opens a dialog hands over its button: the focus comes back. */
type Ask = (e: React.MouseEvent<HTMLElement>) => void;

export function SettingsContent({
  email,
  page = false,
  onSignOut,
  onDelete,
  onColorNames,
  onShortcuts,
  onReplayTour,
}: {
  /** null = signed out (the page only): sign-in, and what this device keeps. */
  email: string | null;
  /** The phone's Settings page, not the reader's panel: Install, text size
   * first, and no row to the notes (they have a tab). */
  page?: boolean;
  onSignOut: Ask;
  onDelete: Ask;
  onColorNames: Ask;
  /** Keyboard users only (desktop): opens the shortcuts list. */
  onShortcuts?: () => void;
  /** Before the notes tours start again (#162): the settings close. */
  onReplayTour?: () => void;
}) {
  const { t, i18n } = useTranslation();
  const ids = useId();
  const theme = useThemePref();
  const style = useReaderStyle();
  const textSize = useTextSize();
  const lang = i18n.language.startsWith("da") ? "da" : "en";
  const helpKey = useLiveShortcut()("?");
  const phone = useTabPhone();
  const heading = page ? "h2" : "h3";
  const from = page ? { from: t("settings.title") } : undefined;
  const themeIcon = { light: <Sun />, dark: <Moon />, system: <Monitor /> };

  /* Text size (#61): applies live (the page re-lays out), saved to the account */
  const sizeRow = (
    <SettingRow label={t("settings.textSize")} labelId={`${ids}-size`} under={page}>
      <Segmented
        value={String(textSize)}
        labelledBy={`${ids}-size`}
        onChange={(s) => saveSize(Number(s) as typeof textSize)}
        options={TEXT_SIZES.map((s) => ({ value: String(s), label: `${s}%` }))}
      />
    </SettingRow>
  );

  const foot = page ? PAGE_FOOT_LINK : FOOT_LINK;
  const footLinks = [
    <Link to="/privacy" state={from} className={foot}>
      {t("settings.privacy")}
    </Link>,
    <Link to="/copyright" state={from} className={foot}>
      {t("copyright.link")}
    </Link>,
    <a href={API_BIBLE_URL} target="_blank" rel="noopener noreferrer" className={foot}>
      {t("copyright.via")}
      <span className="sr-only"> {t("copyright.newTab")}</span>
    </a>,
  ];

  return (
    // Large text on a small phone: a long word breaks, the page never scrolls sideways
    <div className={cn("@container text-control", page && "*:@max-[18rem]:hyphens-auto *:wrap-anywhere")}>
      {/* A setting that didn't save says so here (#257), naming what's in effect.
          On a phone's long page this may be far away: the line over the tabs has it */}
      {!(page && phone) && (
        <InlineNotice place="settings" lineClassName="mb-5 min-h-[48px] justify-start surface-card rounded-field px-[20px] py-[10px] text-left" />
      )}
      <div className="flex flex-col gap-[32px]">
        <Group as={heading} title={t("trust.groups.account")}>
          {email === null ? (
            <div className="flex flex-col items-start gap-[12px] p-[12px]">
              <p className="text-phone text-pretty">{t("trust.signedOut")}</p>
              <Link to={signinHref("/settings")} className={buttonVariants({ variant: "paper", size: "touch" })}>
                <LogIn aria-hidden />
                {t("landing.signIn")}
              </Link>
            </div>
          ) : (
            <div className="panel-row flex-wrap gap-y-2">
              <span className="min-w-0 grow">
                <span className="block text-control text-muted-foreground">{t("settings.signedInAs")}</span>
                <span className="block wrap-anywhere">{email}</span>
              </span>
              <Button variant="soft" size="compact" aria-haspopup="dialog" onClick={onSignOut}>
                <LogOut aria-hidden />
                {t("settings.signOut")}
              </Button>
            </div>
          )}
        </Group>

        {page && <InstallCard />}

        {email !== null && <SignInMethods email={email} as={heading} />}

        <Group as={heading} title={t("trust.groups.reading")}>
          {page && sizeRow}
          <SettingRow label={t("settings.theme")} labelId={`${ids}-theme`}>
            <Segmented
              value={theme}
              labelledBy={`${ids}-theme`}
              onChange={setThemePref}
              options={THEME_PREFS.map((p) => ({
                value: p,
                label: t(`theme.${p}`),
                icon: themeIcon[p],
              }))}
            />
          </SettingRow>

          <SettingRow label={t("settings.style")} labelId={`${ids}-style`}>
            <Segmented
              value={style}
              labelledBy={`${ids}-style`}
              onChange={saveStyle}
              options={READER_STYLES.map((s) => ({ value: s, label: t(`readerStyle.${s}`) }))}
            />
          </SettingRow>

          {!page && sizeRow}

          <SettingRow label={t("settings.language")} labelId={`${ids}-lang`}>
            {/* Each language named in itself: findable whatever the UI language */}
            <Segmented
              value={lang}
              labelledBy={`${ids}-lang`}
              onChange={(l) => setUiLanguage(l)}
              options={[
                { value: "en", label: "English" },
                { value: "da", label: "Dansk" },
              ]}
            />
          </SettingRow>
        </Group>

        {/* Signed out: no notes yet, and no reader for the tour and the keys */}
        {email !== null && (
          <>
          <Group as={heading} title={t("trust.groups.notes")}>
            {/* Highlight colours: the reader's own names ("blue = God speaking") */}
            <SettingRow label={t("colorNames.setting")} labelId={`${ids}-colors`}>
              <Button
                variant="soft"
                size="compact"
                aria-describedby={`${ids}-colors`}
                aria-haspopup="dialog"
                onClick={onColorNames}
              >
                <span aria-hidden className="flex -space-x-1">
                  {HIGHLIGHT_COLORS.map((c) => (
                    <span
                      key={c}
                      className="size-3 rounded-full ring-1 ring-raised"
                      style={{ background: HIGHLIGHT_SWATCH[c] }}
                    />
                  ))}
                </span>
                {t("colorNames.edit")}
              </Button>
            </SettingRow>

            <PaperConsentRow from={from} />
            <PushRow />

            {/* Every note, all in one place (was the sidebar's "Notes" link) —
                never just "Notes": that's the panel for this chapter */}
            {!page && (
              <Link to="/notes" className="panel-row row-answers">
                <span className="flex-1">{t("palette.allNotes")}</span>
                <ChevronRight aria-hidden />
              </Link>
            )}
          </Group>

          <Group as={heading} title={t("trust.groups.help")}>
            {onShortcuts && (
              <button type="button" className="panel-row row-answers" onClick={onShortcuts}>
                <span className="flex-1">{t("nav.shortcuts")}</span>
                {helpKey && (
                  <kbd data-slot="kbd" className="font-sans text-control text-muted-foreground">
                    {helpKey}
                  </kbd>
                )}
                <ChevronRight aria-hidden />
              </button>
            )}

            {/* The notes tours (#162): note + Notes page, from the start. From
                the page it leads there: nothing here to show */}
            {page ? (
              <Link to="/notes" className="panel-row row-answers" onClick={() => void replayTours()}>
                <span className="flex-1">{t("tour.replay")}</span>
                <ChevronRight aria-hidden />
              </Link>
            ) : (
              <button
                type="button"
                className="panel-row row-answers"
                onClick={() => {
                  onReplayTour?.();
                  showToursAgain();
                }}
              >
                <span className="flex-1">{t("tour.replay")}</span>
                {/* A row that goes somewhere in the app: › (#262 D7) */}
                <ChevronRight aria-hidden />
              </button>
            )}

            {/* WCAG 2.1.4 (#145): every device — an iPad with a keyboard fires them too */}
            <SingleKeysSwitch />
          </Group>
          </>
        )}

        {/* Support: quiet links, found when looked for (Non-Commercial Agreement) */}
        <Group as={heading} title={t("support.settings")}>
          <SupportLinks />
        </Group>

        {email !== null && (
          <Card>
            <button type="button" className="panel-row row-answers text-destructive active:text-foreground" onClick={onDelete}>
              {t("settings.deleteAccount")}
            </button>
          </Card>
        )}
      </div>

      {/* Muted footer line (#62); real bundle version + channel arrive with OTA (#19) */}
      {page ? (
        <div className="pt-[20px] text-control text-muted-foreground">
          <p className="px-[20px]">
            {t("settings.version")} {appVersion} · {appChannel}
          </p>
          <ul className="flex flex-wrap px-[8px]">
            {footLinks.map((link, i) => (
              <li key={i}>{link}</li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="pt-5 text-meta text-muted-foreground">
          {t("settings.version")} {appVersion} · {appChannel}
          {footLinks.map((link, i) => (
            <Fragment key={i}> · {link}</Fragment>
          ))}
        </p>
      )}
    </div>
  );
}

/** Settings' muted footer links: whole items, real targets on phones. */
const FOOT_LINK = cn("rounded-sm whitespace-nowrap underline-offset-2 hover:text-foreground hover:underline max-sm:inline-block max-sm:py-1.5", focusRing);
/** On the page: each a target of its own, 48 high. */
const PAGE_FOOT_LINK = cn("inline-flex min-h-[48px] items-center rounded-control px-[12px] answers hover:bg-wash hover:text-foreground active:bg-wash-press active:text-foreground", focusRing);

/** Delete account (App Store 5.1.1(v)), #62: an AlertDialog that keeps the
 * typed confirm — DELETE /api/account → sign out → /signin. Focus starts in
 * the confirm field and returns to `returnFocus` on cancel. */
export function DeleteAccountDialog({
  open,
  onOpenChange,
  returnFocus,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  returnFocus: () => HTMLElement | null;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [word, setWord] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const confirmWord = t("settings.deleteConfirmWord");
  const armed = word.trim().toLowerCase() === confirmWord;

  function change(next: boolean) {
    if (busy) return;
    if (!next) {
      setWord("");
      setError(false);
    }
    onOpenChange(next);
  }

  async function deleteAccount() {
    setBusy(true);
    setError(false);
    try {
      await api("/api/account", { method: "DELETE" });
    } catch {
      setBusy(false);
      setError(true);
      return;
    }
    // The server already revoked every session; clear the cookie client-side
    await authClient.signOut().catch(() => undefined);
    forgetSession();
    clearAllDrafts();
    forgetTabs();
    void clearHeldPages();
    void navigate("/signin");
  }

  return (
    <AlertDialog open={open} onOpenChange={change}>
      <AlertDialogContent finalFocus={returnFocus}>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("settings.deleteTitle")}</AlertDialogTitle>
          <AlertDialogDescription>{t("settings.deleteWarning")}</AlertDialogDescription>
        </AlertDialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (armed && !busy) void deleteAccount();
          }}
        >
          <TextField
            label={t("settings.deleteTypeToConfirm", { word: confirmWord })}
            error={error && t("settings.deleteError")}
            autoComplete="off"
            placeholder={confirmWord}
            value={word}
            onChange={(e) => setWord(e.target.value)}
          />
        </form>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>{t("settings.deleteCancel")}</AlertDialogCancel>
          <Button
            variant="destructive"
            size="touch"
            disabled={!armed || busy}
            onClick={() => void deleteAccount()}
          >
            {busy ? t("settings.deleteBusy") : t("settings.deleteConfirm")}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** Log out, confirmed (#64; moved from the books sidebar). Unsaved note drafts stay with their owner. */
export function SignOutDialog({
  open,
  onOpenChange,
  returnFocus,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  returnFocus: () => HTMLElement | null;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent finalFocus={returnFocus}>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("settings.signOutTitle")}</AlertDialogTitle>
          <AlertDialogDescription>{t("settings.signOutWarning")}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t("settings.signOutCancel")}</AlertDialogCancel>
          <AlertDialogAction
            onClick={() =>
              void authClient
                .signOut()
                .then(() => {
                  forgetSession();
                  clearAllDrafts();
                  forgetTabs();
                  void clearHeldPages();
                  return navigate("/signin");
                })
                .catch((e: unknown) => notifyError(e, { place: "settings", message: t("notice.signOutFailed") }))
            }
          >
            {t("settings.signOut")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
