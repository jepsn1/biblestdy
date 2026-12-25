import type { Note, NoteAbout } from "@biblestdy/shared";
import { useEffect, useMemo, useRef } from "react";
import type { PaperBridge } from "../paper/contracts";
import type { PaperTextHandle } from "./paper-bridge";

/** A page put into text that isn't in the rich editor (its download failed):
 * at the end, where it can split nothing. */
function plainText(body: () => string): PaperTextHandle {
  let last: { from: string; to: string } | null = null;
  return {
    insert(markdown) {
      if (!markdown.trim()) return null;
      const from = body();
      const to = from.trim() ? `${from.trimEnd()}\n\n${markdown.trim()}` : markdown.trim();
      last = { from, to };
      return to;
    },
    undoInsert() {
      const undone = last && body() === last.to ? last.from : null;
      last = null;
      return undone;
    },
    select: () => false,
    replace: () => null,
  };
}

/** What the bridge needs of the note panel; read when called, never stale. */
export type PaperBridgeHost = {
  body: () => string;
  /** The text now is this; saved like anything typed. */
  put: (body: string) => void;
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
    /** The editor tells the panel by itself; the text is put again, so a
     * change it kept quiet about is still seen and saved. */
    const put = (body: string | null) => {
      if (body !== null) now.current.put(body);
      return body;
    };
    return {
      insert: (markdown) => put(hands.insert(markdown)),
      undoInsert: () => put(hands.undoInsert()) !== null,
      select: hands.select,
      replace: (check, markdown) => put(hands.replace(check, markdown)) !== null,
      save: () => now.current.save(),
      setAbout: (about) => now.current.setAbout(about),
      pickAbout: () => now.current.pickAbout(),
    };
  }, [text, plain]);
}
