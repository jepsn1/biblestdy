import { lazyModule } from "~/lib/lazy-module";

/** Where the desktop's margin notes stand and how their arrows run. */
export const marginLayout = lazyModule(() => import("./margin-layout"));
