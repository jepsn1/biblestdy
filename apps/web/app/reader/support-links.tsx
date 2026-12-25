import { AtSign, ChevronRight, Coffee, ExternalLink, MessageCircle, Share2 } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { COFFEE_URL, GROUP_CHAT_URL, INSTAGRAM_HANDLE, INSTAGRAM_URL } from "~/lib/support";
import { ShareMenu } from "./share-menu";

/** Plain muted words (docs/LICENSING.md), never a button that asks. */
const ROW = "panel-row row-answers text-muted-foreground hover:text-foreground active:text-foreground";

/** "Support Well-Worn Bible" in Settings: quiet rows (new tab — the reading
 * page stays) and Share with a friend (#182). Found when looked for, never
 * pushed. */
export function SupportLinks() {
  const { t } = useTranslation();
  const away = (href: string, icon: ReactNode, label: string) => (
    <a href={href} target="_blank" rel="noopener noreferrer" className={ROW}>
      {icon}
      <span className="min-w-0 flex-1 wrap-anywhere">
        {label}
        <span className="sr-only"> {t("copyright.newTab")}</span>
      </span>
      <ExternalLink aria-hidden />
    </a>
  );
  return (
    <>
      {away(COFFEE_URL, <Coffee aria-hidden />, t("support.coffee"))}
      <ShareMenu align="start" side="bottom" className={ROW}>
        <Share2 aria-hidden />
        <span className="flex-1">{t("share.friend")}</span>
        <ChevronRight aria-hidden />
      </ShareMenu>
      {away(INSTAGRAM_URL, <AtSign aria-hidden />, t("support.follow", { handle: INSTAGRAM_HANDLE }))}
      {away(GROUP_CHAT_URL, <MessageCircle aria-hidden />, t("support.chat"))}
    </>
  );
}
