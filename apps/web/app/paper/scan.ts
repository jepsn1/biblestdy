import { useCallback } from "react";
import { choosePhotos } from "./camera";
import { canScan, openPaper, usePaperStatus, type PaperRequest } from "./open-paper";

/**
 * "Scan paper note", from anywhere: the camera opens in the tap itself (a
 * browser opens none later), and the sheet once there is a photo. Closing the
 * camera leaves you where you were. Someone who hasn't said yes yet is asked
 * first, in the sheet.
 */
export function useScan(): (request: PaperRequest) => void {
  const consented = usePaperStatus()?.consented === true;
  return useCallback(
    (request) => {
      if (request.files || !consented || !canScan()) return openPaper(request);
      void choosePhotos().then((files) => files.length && openPaper({ ...request, files }));
    },
    [consented],
  );
}
