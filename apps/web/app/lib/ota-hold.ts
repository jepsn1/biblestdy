/**
 * Holds app updates back (lib/ota-native): switching to a new bundle reloads
 * the page, which would lose a photo that is not uploaded yet. Held while any
 * hold is out.
 */
let holds = 0;

/** Holds updates until the returned release runs (more than once is fine). */
export function holdUpdates(): () => void {
  holds++;
  let held = true;
  return () => {
    if (held) holds--;
    held = false;
  };
}

export function updatesHeld(): boolean {
  return holds > 0;
}
