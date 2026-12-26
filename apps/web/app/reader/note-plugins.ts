import {
  codeBlockPlugin,
  codeMirrorPlugin,
  headingsPlugin,
  linkDialogPlugin,
  linkPlugin,
  listsPlugin,
  markdownShortcutPlugin,
  quotePlugin,
  tablePlugin,
  thematicBreakPlugin,
} from "@mdxeditor/editor";
import { LinkDialog } from "./link-dialog";
import { clippingPlugin } from "./clipping-node";
import { scriptureRefPlugin } from "./scripture-ref-node";

/** What a note's text can hold: every plugin that reads or writes markdown.
 * Shared with the headless tests, so they open a body as the editor does. */
export function notePlugins() {
  return [
    headingsPlugin(),
    listsPlugin(),
    quotePlugin(),
    clippingPlugin(),
    // Before linkPlugin: `bible:` links become chips, not blanked links
    scriptureRefPlugin(),
    linkPlugin(),
    linkDialogPlugin({ LinkDialog }),
    tablePlugin(),
    thematicBreakPlugin(),
    codeBlockPlugin({ defaultCodeBlockLanguage: "" }),
    codeMirrorPlugin({ codeBlockLanguages: { "": "Plain", js: "JavaScript" } }),
    markdownShortcutPlugin(),
  ];
}
