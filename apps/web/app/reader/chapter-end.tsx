import { ChevronRight } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Hint } from "~/components/hint";
import { Button } from "~/components/ui/button";
import { useLiveShortcut } from "~/lib/shortcuts";
import { cn } from "~/lib/utils";

/** The chapter before or after this one, as the end of the chapter offers it. */
export type EndStep = {
  /** "John 4" */
  ref: string;
  /** It starts another book. */
  newBook: boolean;
  /** Its key ("]"); "" = none now. */
  hintKey: string;
  onClick: () => void;
};

/** What a step is doing: its chapter is on its way, or it didn't come. */
export type EndState = { dir: "prev" | "next"; failed: boolean } | null;

/** How long the end must stay near the screen before the next chapter is asked
 * for: flipping through short chapters fetches nothing extra. */
const NEAR_MS = 300;

/**
 * The end of a chapter that scrolls (docs/phone-tabs-spec.md): Next, the main
 * button, with the chapter before it as a quiet one at its left; under it (32)
 * whatever the chapter ends with (`children`: copyright, source, support).
 * It stands in the text's own column and scrolls with it. Where the two don't
 * fit beside each other Next comes first, the other under it. `onNear`: the
 * reader is less than a screen from it.
 */
export function ChapterEnd({
  label,
  prev,
  next,
  state,
  onNear,
  children,
}: {
  /** Landmark name. */
  label: string;
  prev: EndStep | null;
  next: EndStep | null;
  state: EndState;
  onNear: () => void;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const ref = useRef<HTMLElement>(null);
  const near = useRef(onNear);
  useEffect(() => {
    near.current = onNear;
  });
  const nextRef = next?.ref;
  useEffect(() => {
    const el = ref.current;
    const root = el?.closest('[data-slot="scroll-area-viewport"]');
    if (!el || !root) return;
    let timer = 0;
    const seen = new IntersectionObserver(
      ([entry]) => {
        window.clearTimeout(timer);
        if (entry.isIntersecting) timer = window.setTimeout(() => near.current(), NEAR_MS);
      },
      { root, rootMargin: "0px 0px 100% 0px" },
    );
    seen.observe(el);
    return () => {
      window.clearTimeout(timer);
      seen.disconnect();
    };
  }, [nextRef]);

  const at = state && (state.dir === "next" ? next : prev);
  return (
    <>
      <nav ref={ref} aria-label={label} className="mt-[40px] flex flex-row-reverse flex-wrap gap-[8px]">
        {next && <Step step={next} dir="next" state={state} />}
        {prev && <Step step={prev} dir="prev" state={state} />}
        <p role="status" className="sr-only">
          {at ? t(state!.failed ? "reader.openFailedSay" : "reader.opening", { ref: at.ref }) : ""}
        </p>
      </nav>
      <div className="mt-[32px]">{children}</div>
    </>
  );
}

function Step({ step, dir, state }: { step: EndStep; dir: "prev" | "next"; state: EndState }) {
  const { t } = useTranslation();
  const live = useLiveShortcut();
  const mine = state?.dir === dir ? state : null;
  const opening = mine?.failed === false;
  const full = t(dir === "next" ? "reader.nextInto" : "reader.prevChapterTo", { ref: step.ref });
  const words = mine ? t(mine.failed ? "reader.openFailed" : "reader.opening", { ref: step.ref }) : dir === "next" ? full : step.ref;
  // The small line under it: what a tap does now, or that a new book begins
  const small = mine?.failed ? t("error.tryAgain") : step.newBook && dir === "next" ? t("reader.newBook") : null;
  return (
    <Hint label={full} shortcut={step.hintKey} side="top">
      <Button
        variant={dir === "next" ? "paper" : "soft"}
        size="touch"
        // Keeps the focus while its chapter is on its way
        aria-disabled={opening || undefined}
        aria-label={mine || dir === "next" ? undefined : full}
        aria-keyshortcuts={live(step.hintKey) || undefined}
        data-chapter-step={dir}
        // A spotlight lasts over a chapter step, as on the paged foot
        data-foot-end
        onClick={() => !opening && step.onClick()}
        className={cn("min-h-[56px] basis-[max-content] font-sans font-semibold wrap-anywhere aria-disabled:opacity-100 @max-[14rem]:px-2 @max-[14rem]:text-control @max-[14rem]:[&_svg]:hidden", dir === "next" ? "grow-[999] justify-between pl-5 text-left" : "min-w-[96px] grow")}
      >
        <span className="flex min-w-0 flex-col">
          <span>{words}</span>
          {small && <span className="text-control font-medium">{small}</span>}
        </span>
        {dir === "next" && !opening && <ChevronRight aria-hidden />}
      </Button>
    </Hint>
  );
}
