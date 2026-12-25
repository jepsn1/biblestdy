import { APP_NAME } from "~/lib/app-info";
import { loadHighlightLabels } from "~/lib/highlight-labels";
import i18n from "~/lib/i18n";
import { loadReaderStyle } from "~/lib/reader-style";
import { pathOf, requireAuth } from "~/lib/require-auth";
import { loadTextSize } from "~/lib/text-size";
import { zoomLockHandle } from "~/lib/viewport";
import "../locales/tabs";
import { SearchPage } from "../palette/search-page";
import type { Route } from "./+types/search";

// App route: zoom locked (#61) — the in-app Text size setting enlarges text
export const handle = zoomLockHandle;

export function meta() {
  return [{ title: `${i18n.t("tabs.search")} — ${APP_NAME}` }];
}

export async function clientLoader({ request }: Route.ClientLoaderArgs) {
  const session = await requireAuth({ cached: true, next: pathOf(request.url) });
  await Promise.all([loadReaderStyle(session.user.id), loadTextSize(session.user.id), loadHighlightLabels(session.user.id)]);
  return null;
}

export default SearchPage;
