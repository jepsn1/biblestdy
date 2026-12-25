/**
 * What the editor reports, as the note's body. Opening a text, MDXEditor
 * reports it in its own spelling ("- a" becomes "* a") as a change; taken at
 * its word, autosave would rewrite a note nobody touched. That report, and
 * any later one that says the same (typed, then undone), is the body as it
 * was opened, byte for byte.
 */
export function openedBody(body: string) {
  let same = body.trim();
  return (markdown: string, opening: boolean): string => {
    if (opening) same = markdown;
    return markdown === same ? body : markdown;
  };
}
