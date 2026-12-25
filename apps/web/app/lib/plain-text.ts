/** An escaped character, kept out of the stripping below. */
const HELD = 0xe000;
const hold = (c: string) => String.fromCharCode(HELD + c.charCodeAt(0));
const ENTITIES: Record<string, string> = { "&#x20;": " ", "&nbsp;": " ", "&lt;": "<", "&gt;": ">", "&amp;": "&" };

/** Markdown → plain text, enough for matching and snippets: marks, bullets,
 * underline tags and escapes go, the words stay. Its own module: the note
 * list (first paint) uses it, and importing it from the palette's results
 * module pulled all of that into /read's first load. */
export function plainText(md: string): string {
  return md
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/\\([!-/:-@[-`{-~])/g, (_, c: string) => hold(c))
    .replace(/&(?:#x20|nbsp|lt|gt|amp);/g, (e) => hold(ENTITIES[e]))
    .replace(/\\$/gm, " ")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/<\/?u>|<br\s*\/?>/gi, (tag) => (/u/i.test(tag) ? "" : " "))
    .replace(/^[\s>]*(?:[-+*] (?:\[[ xX]\] )?|[-*_]{3,}\s*$)/gm, "")
    .replace(/[*_~`>#]+/g, "")
    .replace(/[\ue000-\ue07f]/g, (c) => String.fromCharCode(c.charCodeAt(0) - HELD))
    .replace(/\s+/g, " ")
    .trim();
}
