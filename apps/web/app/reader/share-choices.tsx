import { useState } from "react";
import { Check, Link2, Mail, MessageCircle, Share2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { shareLinks, type ShareTarget } from "~/lib/share";
import { cn } from "~/lib/utils";
import { nativeShare, useCopy, useShare } from "./share-menu";

/** ↑/↓ between the choices (Tab works too). */
function arrows(e: React.KeyboardEvent<HTMLElement>) {
  if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
  const list = e.currentTarget.closest("ul");
  if (!list) return;
  const all = [...list.querySelectorAll<HTMLElement>("a, button")];
  const at = all.indexOf(e.currentTarget);
  e.preventDefault();
  all[(at + (e.key === "ArrowDown" ? 1 : all.length - 1)) % all.length]!.focus();
}

/**
 * Copy link, Facebook or Messenger, WhatsApp, Email: real buttons and links
 * (Tab, or the arrow keys, between them). Copy link stays put and says
 * "Copied" where the reader is looking (and reads it out).
 */
export function ShareChoices({
  copy,
  copied,
  target,
  itemClassName,
  firstRef,
  id,
}: {
  copy: () => Promise<void>;
  copied: boolean;
  target: ShareTarget;
  itemClassName: string;
  firstRef?: React.Ref<HTMLButtonElement>;
  id?: string;
}) {
  const { t } = useTranslation();
  const links = shareLinks(target);
  const choices = [
    [links.facebook, <Share2 key="f" aria-hidden />, t("share.facebook")],
    [links.whatsapp, <MessageCircle key="w" aria-hidden />, t("share.whatsapp")],
    [links.email, <Mail key="e" aria-hidden />, t("share.email")],
  ] as const;
  return (
    <ul
      id={id}
      aria-label={t("share.menuTitle")}
      className="flex flex-col"
    >
      <li>
        <button ref={firstRef} type="button" className={itemClassName} onKeyDown={arrows} onClick={() => void copy()}>
          {copied ? <Check aria-hidden /> : <Link2 aria-hidden />}
          {copied ? t("share.copied") : t("share.copy")}
        </button>
      </li>
      {choices.map(([href, icon, label]) => {
        const mail = href.startsWith("mailto:");
        return (
          <li key={label}>
            <a href={href} className={itemClassName} onKeyDown={arrows} {...(mail ? {} : { target: "_blank", rel: "noopener noreferrer" })}>
              {icon}
              {label}
              {!mail && <span className="sr-only"> {t("copyright.newTab")}</span>}
            </a>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * The More panel's share rows: the share sheet where there is one, else the
 * same choices inline under the row (a disclosure — no menu over a panel).
 */
export function ShareRows({ rowClassName, onShared }: { rowClassName: string; onShared: () => void }) {
  const { t } = useTranslation();
  const { target, native } = useShare();
  const { copied, copy, live } = useCopy(target.url);
  const [open, setOpen] = useState(false);
  const hint = target.place ? t("share.hintChapter", { place: target.place }) : t("share.hintHome");
  const sub = cn(rowClassName, "pl-11");
  return (
    <div>
      <button
        type="button"
        aria-expanded={native ? undefined : open}
        aria-controls={native ? undefined : "more-share-options"}
        className={cn(rowClassName, open && "bg-wash-current")}
        onClick={() => {
          if (!native) return setOpen((o) => !o);
          void nativeShare(target).then((ok) => (ok ? onShared() : void copy()));
        }}
      >
        <Share2 />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-phone">{t("share.friend")}</span>
          <span className="text-control text-muted-foreground">{hint}</span>
        </span>
      </button>
      {!native && open && <ShareChoices id="more-share-options" copy={copy} copied={copied} target={target} itemClassName={sub} />}
      {live}
    </div>
  );
}
