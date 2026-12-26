import { parseScriptureHref, scriptureLinkMarkdown, type Note, type PaperCheck, type PaperDetails, type ScriptureRef } from "@biblestdy/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { firstOpen, type Answer } from "./checks";
import type { PaperBridge } from "./contracts";
import { plainMarkdown } from "./insert-text";
import { checkDone } from "./note-cache";
import { finishCheck } from "./paper-api";

/** What an answer still needs from the reader. */
export type Asking = "word" | "verse" | null;

/**
 * One round of a note's checks: the questions open when it began, one at a
 * time; answered ones stay in their place, and nothing moves on by itself.
 */
export function useChecks(note: Pick<Note, "id" | "about" | "refs">, details: PaperDetails | undefined, bridge: PaperBridge | null) {
  const qc = useQueryClient();
  const noteId = note.id;
  const [round, setRound] = useState<string[] | null>(null);
  const [at, setAt] = useState(0);
  /** The check whose words are no longer in the text. */
  const [lost, setLost] = useState<string | null>(null);
  const [asking, setAsking] = useState<Asking>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const checks = (round ?? []).flatMap((id) => details?.checks.find((c) => c.id === id) ?? []);
  const check: PaperCheck | undefined = checks[Math.min(at, checks.length - 1)];
  const found = check?.id !== lost;

  // Shows its words in the text
  const shown = check && !check.done && check.kind !== "book" ? check : undefined;
  const latest = useRef(shown);
  latest.current = shown;
  const checkId = shown?.id;
  useEffect(() => {
    const c = latest.current;
    if (!c || !bridge) return;
    setLost(bridge.select(c) ? null : c.id);
  }, [checkId, bridge]);

  const finishing = useRef(new Map<string, Promise<void>>());
  const finish = useCallback(
    (id: string) => {
      const all = finishing.current;
      const under = all.get(id) ?? finishCheck(noteId, id).then(() => checkDone(qc, noteId, id));
      all.set(id, under);
      under.catch(() => all.delete(id));
      return under;
    },
    [qc, noteId],
  );

  // It stands somewhere, by a book chosen elsewhere or a verse in it: nothing
  // left to ask
  const bookCheck = note.about || note.refs.length ? details?.checks.find((c) => c.kind === "book" && !c.done)?.id : undefined;
  useEffect(() => {
    if (bookCheck) finish(bookCheck).catch((e: unknown) => console.error("[paper check]", e));
  }, [bookCheck, finish]);

  /** `work`: what the answer changes first; false = not after all. */
  async function settle(c: PaperCheck, work?: () => boolean | Promise<boolean>) {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      if (work && !(await work())) return;
      await finish(c.id);
    } catch (e) {
      console.error("[paper check]", e);
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  function put(c: PaperCheck, markdown: string | null) {
    void settle(c, () => {
      const done = !!markdown && !!bridge?.replace(c, markdown);
      if (!done) setLost(c.id);
      return done;
    });
  }
  const link = (c: PaperCheck, ref: ScriptureRef | null) => put(c, ref && scriptureLinkMarkdown(ref, c.quote, { written: true }));

  function answer(a: Answer) {
    const c = check;
    if (!c || c.done) return;
    switch (a.kind) {
      case "yes":
      case "leave":
      case "done":
      case "noBook":
        return void settle(c);
      case "alternative":
        return put(c, plainMarkdown(a.text));
      case "link":
        return link(c, parseScriptureHref(a.href));
      case "fix":
      case "write":
        return setAsking("word");
      case "otherVerse":
      case "pickVerse":
        return setAsking("verse");
      case "book":
        return void settle(c, async () => !!(await bridge?.setAbout({ book: a.book })));
      case "otherBook":
      case "pickBook":
        return void settle(c, async () => (await bridge?.pickAbout()) !== undefined);
    }
  }

  const start = () => {
    const open = (details?.checks ?? []).filter((c) => !c.done);
    setRound(open.map((c) => c.id));
    setAt(firstOpen(open));
  };
  return {
    open: round !== null && checks.length > 0,
    checks,
    check,
    at: Math.min(at, Math.max(0, checks.length - 1)),
    found,
    busy,
    failed,
    asking,
    /** The text can be worked on. */
    ready: bridge !== null,
    start,
    close: () => setRound(null),
    go: (to: number) => {
      setFailed(false);
      setAt(Math.max(0, Math.min(checks.length - 1, to)));
    },
    answer,
    /** The word typed, the verse picked; none = changed their mind. */
    giveWord: (text?: string) => {
      setAsking(null);
      if (check && text?.trim()) put(check, plainMarkdown(text));
    },
    giveVerse: (ref?: ScriptureRef) => {
      setAsking(null);
      if (check && ref) link(check, ref);
    },
  };
}
export type Checks = ReturnType<typeof useChecks>;
