import * as MDX from "@mdxeditor/editor";
import { markdown$, Realm, rootEditor$ } from "@mdxeditor/editor";
import type { LexicalEditor } from "lexical";
import { notePlugins } from "./note-plugins";

type Plugin = { init?: (r: Realm) => void; postInit?: (r: Realm) => void };

/** For tests: a note's editor without a DOM, with every plugin the real one
 * has. `changes` is what it told onChange, as the note panel hears it. */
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
