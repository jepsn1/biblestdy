import { Layers, MonitorDown, NotebookTabs, NotebookText, Settings, Share, SquarePlus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Card } from "~/components/card";
import { ScrollArea } from "~/components/ui/scroll-area";
import { useIsMobile } from "~/hooks/use-mobile";
import type { PwaInstall } from "~/hooks/use-pwa-install";
import { authClient } from "~/lib/auth-client";
import { ShareRows } from "./share-choices";
import { SheetRow } from "./sheet-row";

/** What More holds (more-sheet.tsx has its button and frame). */
export function MoreRows({
  connectionsOpen,
  onToggleConnections,
  annotationBoxesOpen,
  onToggleAnnotationBoxes,
  marginToggle,
  pwa,
  onSettings,
  onClose,
}: {
  connectionsOpen: boolean;
  onToggleConnections: () => void;
  annotationBoxesOpen: boolean;
  onToggleAnnotationBoxes: () => void;
  marginToggle: boolean;
  pwa: PwaInstall;
  onSettings: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const isMobile = useIsMobile();
  const { data: session } = authClient.useSession();
  const email = session?.user.email;

  return (
    <ScrollArea className="min-h-0 flex-1 rounded-[inherit]" viewportClassName="md:max-h-(--available-height)">
    <div className="flex flex-col sheet-end gap-[20px] px-[20px] pt-2 md:p-[12px]">
      {email && (
        <p className="-mb-[10px] px-[20px] text-control wrap-anywhere text-muted-foreground md:pt-2">
          {t("settings.signedInAs")} <span className="text-foreground">{email}</span>
        </p>
      )}
      <Card className="gap-0.5">
      <SheetRow
        icon={<NotebookText />}
        label={t("nav.connectionsToggle")}
        hint={t("nav.connectionsHint")}
        pressed={connectionsOpen}
        toggle
        shortcut={isMobile ? undefined : "mod+."}
        onClick={() => {
          onClose();
          onToggleConnections();
        }}
      />
      {marginToggle && (
        <SheetRow
          icon={<Layers />}
          label={t("nav.annotationsToggle")}
          hint={t("nav.annotationsHint")}
          pressed={annotationBoxesOpen}
          toggle
          onClick={onToggleAnnotationBoxes}
        />
      )}
      <SheetRow
        icon={<NotebookTabs />}
        label={t("nav.allNotes")}
        hint={t("nav.allNotesHint")}
        to="/notes"
        onClick={() => onClose()}
      />
      </Card>
      <Card className="gap-0.5">
      {isMobile && pwa.kind === "prompt" && (
        <SheetRow
          icon={<MonitorDown />}
          label={t("nav.install")}
          hint={t("nav.installIosWhy")}
          onClick={() => {
            onClose();
            void pwa.install();
          }}
        />
      )}
      {isMobile && pwa.kind === "ios-instructions" && (
        <div className="flex flex-col gap-2 px-[12px] py-[12px]">
          <p className="flex items-center gap-[12px] text-phone">
            <MonitorDown className="size-5 shrink-0 text-muted-foreground" />
            {t("nav.installIosTitle")}
          </p>
          <ol className="flex flex-col gap-2 pl-[calc(1.25rem+12px)] text-control text-muted-foreground">
            <li className="flex items-center gap-2">
              <Share className="size-4 shrink-0" />
              {t("nav.installIosStep1")}
            </li>
            <li className="flex items-center gap-2">
              <SquarePlus className="size-4 shrink-0" />
              {t("nav.installIosStep2")}
            </li>
          </ol>
        </div>
      )}
      {/* A row the reader chooses: the share sheet, or the choices under it */}
      <ShareRows rowClassName="panel-row row-answers" onShared={() => onClose()} />
      {/* The settings take over; closing them lands on More */}
      <SheetRow
        icon={<Settings />}
        label={t("settings.title")}
        hint={t("nav.settingsHint")}
        opensDialog
        onClick={onSettings}
      />
      </Card>
    </div>
    </ScrollArea>
  );
}
