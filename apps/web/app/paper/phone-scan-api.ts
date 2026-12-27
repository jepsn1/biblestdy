import type { PhoneScanState, ScanRequest } from "@biblestdy/shared";
import { api } from "~/lib/query";

/** What the phone asks about a computer's request for pages. */
export interface PhoneScanApi {
  /** Those still waiting, newest first. */
  requests(): Promise<ScanRequest[]>;
  /** Says what the view is doing; 404 once nobody waits any more. */
  phone(id: string, state: PhoneScanState): Promise<ScanRequest>;
}

export const phoneScanApi: PhoneScanApi = {
  requests: () => api<ScanRequest[]>("/api/paper/requests"),
  phone: (id, state) =>
    api<ScanRequest>(`/api/paper/requests/${id}/phone`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ state }),
    }),
};
