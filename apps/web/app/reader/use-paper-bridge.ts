import type { Note, NoteAbout } from "@biblestdy/shared";
import { useEffect, useMemo, useRef } from "react";
import type { PaperBridge } from "../paper/contracts";
import type { PaperTextHandle } from "./paper-bridge";

/** A page put into text that isn't in the rich editor (its download failed):
 * at the end, where it can split nothing. */
function plainText(body: () => string): PaperTextHandle {
  let last: { from: string; to: string } | null = null;
  const insert = (markdown: string) => {
    if (!markdown.trim()) return null;
    const from = body();
    const to = from.trim() ? `${from.trimEnd()}\n\n${markdown.trim()}` : markdown.trim();
    last = { from, to };
    return to;
  };
  return {
    insert,
    insertAt: insert,
    mark: (_told, at = null) => at,
    inserted: () => (last && body() === last.to ? "whole" : "edited"),
    undoInsert() {
      const undone = last && body() === last.to ? last.from : null;
      last = null;
      return undone;
    },
    select: () => false,
    replace: () => null,
  };
}

/** The stand-in is a field React fills again: its caret would go to the end. */
function keepCaret() {
  const field = document.activeElement;
  if (!(field instanceof HTMLTextAreaElement)) return;
  const { selectionStart, selectionEnd } = field;
  requestAnimationFrame(() => document.activeElement === field && field.setSelectionRange(selectionStart, selectionEnd));
}

/** What the bridge needs of the note panel; read when called, never stale. */
export type PaperBridgeHost = {
  title: () => string;
  body: () => string;
  /** The text (and title, when given) now is this; saved like anything typed. */
  put: (body: string, title?: string) => void;
  save: () => Promise<Note>;
  setAbout: (about: NoteAbout | null) => Promise<Note>;
  pickAbout: () => Promise<NoteAbout | null | undefined>;
};

/** The open note as its paper parts use it: null until there is a text to
 * work in (`text`: the editor's; `plain`: only the stand-in will come). */
export function usePaperBridge(text: PaperTextHandle | null, plain: boolean, host: PaperBridgeHost): PaperBridge | null {
  const now = useRef(host);
  useEffect(() => {
    now.current = host;
  });
  return useMemo(() => {
    const hands = text ?? (plain ? plainText(() => now.current.body()) : null);
    if (!hands) return null;
    /** The title the last page gave a blank note, and whether it had text. */
    let named: { title: string; words: boolean } | null = null;
    /** The editor tells the panel by itself; the text is put again, so a
     * change it kept quiet about is still seen and saved. */
    const put = (body: string | null, title?: string) => {
      if (body !== null) now.current.put(body, title);
      return body;
    };
    return {
      insert(markdown, title, how) {
        // A page of nothing but a heading: the title is all there is
        const words = !!markdown.trim();
        if (how && !text) keepCaret();
        const body = words ? (how ? hands.insertAt(markdown, how.at) : hands.insert(markdown)) : now.current.body();
        if (body !== null) named = title === undefined ? null : { title, words };
        return put(body, title);
      },
      undoInsert() {
        const given = named;
        named = null;
        const body = given && !given.words ? now.current.body() : hands.undoInsert();
        // The title goes too, unless it was changed since
        return put(body, given && now.current.title() === given.title ? "" : undefined) !== null;
      },
      mark: hands.mark,
      inserted: hands.inserted,
      select: hands.select,
      replace: (check, markdown) => put(hands.replace(check, markdown)) !== null,
      text: () => ({ title: now.current.title(), body: now.current.body() }),
      save: () => now.current.save(),
      setAbout: (about) => now.current.setAbout(about),
      pickAbout: () => now.current.pickAbout(),
    };
  }, [text, plain]);
}
