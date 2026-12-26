import {
  emailOTPClient,
  inferAdditionalFields,
  magicLinkClient,
} from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

import { apiBase } from "./api-base";
import { noteBusy } from "./session-busy";
import { authFetchOptions } from "./session-transport";

// Same-origin (/api proxied in dev) on the web; prod origin inside the
// Capacitor shell (see api-base.ts), with a bearer session instead of the
// cookie (session-transport.ts)
export const authClient = createAuthClient({
  baseURL: apiBase || undefined,
  fetchOptions: {
    ...authFetchOptions(),
    onError: ({ request, response }) => {
      if (response?.status === 429 && String(request.url).includes("/get-session")) noteBusy(response.headers);
    },
  },
  plugins: [
    // Mirrors the server user.additionalFields so session.user is typed
    inferAdditionalFields({
      user: { defaultHighlightColor: { type: "string" } },
    }),
    magicLinkClient(),
    emailOTPClient(),
  ],
});
