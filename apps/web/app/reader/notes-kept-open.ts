/** Whether Notes comes back once an open note closes, and on the next visit.
 * Beside the text that is a wide screen's choice, and kept. On a phone Notes is
 * a drawer: open for now only, and it leaves the wide screen's choice alone. */
const KEY = "connectionsOpen";
const phone = () => window.matchMedia("(width < 640px)").matches;
let drawer = false;

export const notesKeptOpen = (): boolean => (phone() ? drawer : localStorage.getItem(KEY) === "1");

export function keepNotesOpen(open: boolean) {
  if (phone()) drawer = open;
  else localStorage.setItem(KEY, open ? "1" : "0");
}

/** As Read opens: never a drawer over it by itself. */
export function notesOpenAtStart(): boolean {
  drawer = false;
  return notesKeptOpen();
}
