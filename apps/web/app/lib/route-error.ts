import { isRouteErrorResponse } from "react-router";
import { ApiError } from "./query";
import { SessionBusy } from "./session-busy";

/**
 * What a route error means to the reader. The error pages show a
 * localized title per kind and never the router's own text ("No route
 * matches URL …" is developer English).
 * - offline: the device says it has no connection
 * - unreachable: online, yet a fetch/module load never got an answer — the
 *   server is down or refused us at the network level (a CORS refusal looks
 *   exactly like this: the app shell before #18 said "offline" forever)
 * - notFound: a 404 (unknown page, chapter the API doesn't have)
 * - limit: the reading quota (#29) — the loader already wrote the message
 * - busy: too many asked who they are from this network (lib/session-busy)
 * - unexpected: anything else
 * `detail` is a message one of our loaders threw (already localized), when
 * there is one.
 */
export type RouteErrorKind = "offline" | "unreachable" | "notFound" | "limit" | "busy" | "unexpected";

export type RouteErrorInfo = { kind: RouteErrorKind; detail?: string };

/** fetch() / import() rejections when the network is gone (Chrome, Firefox, Safari). */
const NETWORK_FAILURE = /failed to fetch|networkerror|load failed|network request failed|importing a module script failed|dynamically imported module/i;

export function describeRouteError(error: unknown, online: boolean): RouteErrorInfo {
  if (isRouteErrorResponse(error)) {
    // `internal` = the router's own (e.g. no matching route): never shown
    const ours = !(error as { internal?: boolean }).internal;
    const detail = ours && typeof error.data === "string" && error.data ? error.data : undefined;
    if (error.status === 404) return { kind: "notFound", detail };
    if (error.status === 429) return { kind: "limit", detail };
    if (!online) return { kind: "offline" };
    return { kind: "unexpected", detail };
  }
  // An api() call a loader let through (#127): same meaning by status
  if (error instanceof ApiError) {
    if (error.status === 404) return { kind: "notFound" };
    if (error.status === 429) return { kind: "limit" };
    if (!online) return { kind: "offline" };
    return { kind: "unexpected" };
  }
  if (!online) return { kind: "offline" };
  if (error instanceof SessionBusy) return { kind: "busy" };
  if (error instanceof TypeError && NETWORK_FAILURE.test(error.message)) return { kind: "unreachable" };
  return { kind: "unexpected" };
}
