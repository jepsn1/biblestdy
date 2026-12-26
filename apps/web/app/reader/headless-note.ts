import * as MDX from "@mdxeditor/editor";
import { markdown$, Realm, rootEditor$ } from "@mdxeditor/editor";
import { $getSelection, type LexicalEditor } from "lexical";
import { notePlugins } from "./note-plugins";
import type { NotePlace } from "./note-place";
import { $caretTo, $insertVerse, $placeOf } from "./verse-insert";

type Plugin = { init?: (r: Realm) => void; postInit?: (r: Realm) => void };

/** A note's editor without a screen, with every plugin the real one has: it
 * writes in a note that isn't open, and stands in for the editor in tests.
 * `changes` is what it told onChange, as the note panel hears it. */
export async function headlessNote(markdown: string) {
  const realm = new Realm();
  const changes: { markdown: string; opening: boolean }[] = [];
  const errors: unknown[] = [];
  const { corePlugin } = MDX as unknown as { corePlugin: (p: object) => Plugin };
  const plugins: Plugin[] = [
    // corePlugin isn't in MDXEditor's typings, but is its first plugin
    corePlugin({
      initialMarkdown: markdown,
      trim: true,
      onChange: (md: string, opening: boolean) => changes.push({ markdown: md, opening }),
      onBlur: () => {},
      onError: (e: unknown) => errors.push(e),
      toMarkdownOptions: { listItemIndent: "one" },
      translation: (_k: string, d: string) => d,
      iconComponentFor: () => null,
      placeholder: "",
      contentEditableClassName: "",
      suppressHtmlProcessing: false,
      additionalLexicalNodes: [],
    }),
    ...(notePlugins() as Plugin[]),
  ];
  for (const p of plugins) p.init?.(realm);
  for (const p of plugins) p.postInit?.(realm);
  const editor = realm.getValue(rootEditor$) as LexicalEditor;
  await new Promise((r) => setTimeout(r, 0)); // Lexical's queued import commits
  return { realm, editor, changes, errors, markdown: () => realm.getValue(markdown$) };
}

export type VerseIn = { body: string; place: NotePlace | null };

/** `body` with the verse in it where the writer stopped, and the place after it;
 * null: it was the last thing put there. A text the editor can't read gets it
 * at its end, as it stands. */
export async function verseInto(body: string, place: NotePlace | null, chip: { href: string; text: string; markdown: string }): Promise<VerseIn | null> {
  const { editor, errors, markdown } = await headlessNote(body);
  let added = false;
  let next: NotePlace | null = null;
  if (!errors.length)
    editor.update(
      () => {
        $caretTo(place);
        added = $insertVerse($getSelection(), chip);
        next = $placeOf($getSelection());
      },
      { discrete: true },
    );
  if (errors.length) return { body: [body.trimEnd(), chip.markdown].filter(Boolean).join("\n\n"), place: null };
  return added ? { body: markdown(), place: next } : null;
}
