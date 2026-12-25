import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { buttonVariants } from "~/components/ui/button";
import { signinHref } from "~/lib/next-path";
import "../locales/notes-home";
import { TabPage } from "../tabs/tab-page";

/** A phone's Notes tab, signed out: what stands here, and the way in. */
export function SignedOutNotes({ next }: { next: string }) {
  const { t } = useTranslation();
  return (
    <TabPage title={t("notes.title")}>
      <p className="max-w-[36rem] font-serif text-reading text-pretty text-muted-foreground">{t("notesHome.signedOut")}</p>
      <Link to={signinHref(next)} className={buttonVariants({ variant: "paper", size: "xl" })}>
        {t("landing.signIn")}
      </Link>
    </TabPage>
  );
}
