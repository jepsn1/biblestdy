/**
 * The version of the installed app (not of its web bundle, which updates over
 * the air), told by lib/ota-native at launch. Unknown on the web, and until
 * the updater answers.
 */
let version: string | null = null;
const listeners = new Set<() => void>();

export function setShellVersion(v: string | null): void {
  version = v;
  listeners.forEach((l) => l());
}

export function onShellVersion(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** The first build with the camera permission text (Info.plist,
 * NSCameraUsageDescription; .github/workflows/ios.yml keeps the two together). */
const CAMERA_SINCE = [1, 1];

/** This installed app may open the camera. iOS ends one that opens it without
 * the permission text, so an unknown version means no. */
export function shellHasCamera(): boolean {
  const m = /^(\d+)\.(\d+)(\.\d+)*$/.exec(version ?? "");
  if (!m) return false;
  const [major, minor] = [Number(m[1]), Number(m[2])];
  return major > CAMERA_SINCE[0] || (major === CAMERA_SINCE[0] && minor >= CAMERA_SINCE[1]);
}
