import {
  activeEditor$,
  cancelLinkEdit$,
  linkDialogState$,
  onWindowChange$,
  removeLink$,
  switchFromPreviewToLinkEdit$,
  updateLink$,
  useCellValues,
  usePublisher,
  useTranslation as useEditorTranslation,
} from "@mdxeditor/editor";
import { Check, Copy, ExternalLink, Link2Off, Pencil, type LucideIcon } from "lucide-react";
import { useContext, useEffect, useRef, useState } from "react";
import { ScriptureRefContext } from "./ref-context";

/**
 * A web link in the note: where it goes, and the form that changes it. The
 * editor's own, in our popover: it stands at the words it is about (theirs
 * was placed by the panel's corner where a browser measures from the
 * window's), stays on the screen and scrolls inside at large text, and every
 * field has its label.
 */
export function LinkDialog() {
  const [state, editor] = useCellValues(linkDialogState$, activeEditor$);
  const windowChanged = usePublisher(onWindowChange$);
  useEffect(() => {
    const update = () => editor?.getEditorState().read(() => windowChanged(true));
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, [editor, windowChanged]);
  if (state.type === "inactive") return <></>;
  return <LinkPopover key={state.linkNodeKey} state={state} element={editor?.getElementByKey(state.linkNodeKey) ?? null} />;
}

type LinkState = Exclude<ReturnType<typeof useLinkState>, { type: "inactive" }>;
const useLinkState = () => useCellValues(linkDialogState$)[0];

/** The link itself, else the words selected for one, else the caret's line:
 * read before the form takes the focus. */
function placeOf(link: HTMLElement | null): { getBoundingClientRect: () => DOMRect } | undefined {
  if (link) return link;
  const sel = window.getSelection();
  if (!sel?.rangeCount) return undefined;
  const range = sel.getRangeAt(0).cloneRange();
  const at = range.startContainer;
  const line = at instanceof Element ? at : at.parentElement;
  return {
    getBoundingClientRect: () => {
      const r = range.getBoundingClientRect();
      return r.height || !line ? r : line.getBoundingClientRect();
    },
  };
}

function LinkPopover({ state, element }: { state: LinkState; element: HTMLElement | null }) {
  const tr = useEditorTranslation();
  const { kit } = useContext(ScriptureRefContext);
  const { Popover, PopoverContent, ScrollArea } = kit;
  const [anchor] = useState(() => placeOf(element));
  const cancel = usePublisher(cancelLinkEdit$);
  const editing = state.type === "edit";
  const url = useRef<HTMLInputElement>(null);
  // From the preview it is the same popover: its field takes the focus itself
  useEffect(() => {
    if (editing) url.current?.focus({ preventScroll: true });
  }, [editing]);
  return (
    <Popover
      open
      // The preview goes with the caret, as the editor has it; the form when
      // something else is pressed, which then keeps the focus
      onOpenChange={(open, { reason }) => {
        if (open || !editing || reason !== "outside-press") return;
        const pressed = document.activeElement;
        cancel();
        if (pressed instanceof HTMLElement && pressed !== document.body && !pressed.closest("[data-link-form]"))
          requestAnimationFrame(() => pressed.focus({ preventScroll: true }));
      }}
    >
      <PopoverContent
        anchor={anchor}
        side="bottom"
        align="start"
        initialFocus={editing ? url : false}
        finalFocus={false}
        // The form's keys are its own: the panel's Esc would close the note
        onKeyDown={(e) => {
          if (e.key !== "Escape" || !editing) return;
          e.preventDefault();
          e.stopPropagation();
          cancel();
        }}
        aria-label={editing ? tr("toolbar.link", "Create link") : state.url}
        className={editing ? "block w-[22rem] max-w-[calc(100vw-32px)] p-0" : "w-max max-w-[calc(100vw-32px)] flex-row items-center gap-1 rounded-field p-[6px]"}
      >
        {editing ? (
          <ScrollArea viewportClassName="max-h-(--available-height)">
            <LinkForm key="form" state={state} urlRef={url} onCancel={cancel} />
          </ScrollArea>
        ) : (
          <LinkPreview url={state.url} />
        )}
      </PopoverContent>
    </Popover>
  );
}

function LinkForm({ state, urlRef, onCancel }: { state: Extract<LinkState, { type: "edit" }>; urlRef: React.Ref<HTMLInputElement>; onCancel: () => void }) {
  const tr = useEditorTranslation();
  const { kit } = useContext(ScriptureRefContext);
  const { Button, TextField } = kit;
  const save = usePublisher(updateLink$);
  const [url, setUrl] = useState(state.url);
  const [text, setText] = useState(state.text);
  const [title, setTitle] = useState(state.title);
  return (
    <form
      data-link-form=""
      className="flex flex-col gap-5 p-[20px]"
      onSubmit={(e) => {
        e.preventDefault();
        e.stopPropagation();
        save({ url, text, title });
      }}
    >
      <TextField
        ref={urlRef}
        label={tr("createLink.url", "URL")}
        placeholder={tr("createLink.urlPlaceholder", "Select or paste an URL")}
        value={url}
        onChange={(e) => setUrl(e.target.value)}
        inputMode="url"
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
      />
      {state.withAnchorText && <TextField label={tr("createLink.text", "Anchor text")} value={text} onChange={(e) => setText(e.target.value)} autoComplete="off" />}
      <TextField label={tr("createLink.title", "Link title")} value={title} onChange={(e) => setTitle(e.target.value)} autoComplete="off" />
      <div className="flex flex-wrap justify-end gap-3">
        <Button type="button" variant="ghost" size="touch" onClick={onCancel}>
          {tr("dialogControls.cancel", "Cancel")}
        </Button>
        <Button type="submit" variant="paper" size="touch">
          {tr("dialogControls.save", "Save")}
        </Button>
      </div>
    </form>
  );
}

function LinkPreview({ url }: { url: string }) {
  const tr = useEditorTranslation();
  const edit = usePublisher(switchFromPreviewToLinkEdit$);
  const remove = usePublisher(removeLink$);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1500);
    return () => window.clearTimeout(timer);
  }, [copied]);
  const external = url.startsWith("http");
  return (
    <>
      <a href={url} title={url} {...(external && { target: "_blank", rel: "noreferrer" })} className="note-tool row-answers min-w-0">
        <span className="max-w-[14rem] truncate underline underline-offset-4">{url}</span>
        {external && <ExternalLink aria-hidden />}
      </a>
      <LinkAction icon={Pencil} label={tr("linkPreview.edit", "Edit link URL")} onClick={() => edit()} />
      <LinkAction
        icon={copied ? Check : Copy}
        label={copied ? tr("linkPreview.copied", "Copied!") : tr("linkPreview.copyToClipboard", "Copy to clipboard")}
        onClick={() => void navigator.clipboard.writeText(url).then(() => setCopied(true))}
      />
      <LinkAction icon={Link2Off} label={tr("linkPreview.remove", "Remove link")} onClick={() => remove()} />
    </>
  );
}

function LinkAction({ icon: Icon, label, onClick }: { icon: LucideIcon; label: string; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} className="note-tool row-answers">
      <Icon aria-hidden />
    </button>
  );
}
