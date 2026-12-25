import { ChevronDown, Ellipsis, Eraser, FileText, Highlighter, MousePointer2, NotebookText, PenLine, Search, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { HIGHLIGHT_BG, NOTE_INK, NOTE_INK_TEXT } from "~/reader/highlight-colors";
import { scribblePath } from "~/reader/scribble";
import { Logo } from "~/components/logo";
import { PASSAGES, TopicMark } from "./visuals";

/** Static picture of the study surface for the landing page: a page of
 * Scripture with a marker highlight, a pen circle + margin scribble, and the
 * note that belongs to it. Real reader tokens + the real scribble geometry,
 * no data. Scripture is the World English Bible (public domain) in every UI
 * language; only the reader's own notes are localized. Decorative — the
 * page copy says the same in words, so it's hidden from screen readers.
 * Inks itself once on load (app.css landing-*; static under reduced motion). */

const LOOP = scribblePath(0, 0, 100, 20, "landing-eternal-life");

export function StudyMock() {
  const { t } = useTranslation();

  return (
    <div aria-hidden className="mx-auto max-w-[64rem] overflow-hidden rounded-card bg-background shadow-float select-none forced-colors:border">
      {/* The reader's header */}
      <div className="flex min-h-[46px] items-center gap-[16px] border-b border-hair bg-page px-[16px] text-control">
        <Logo className="hidden text-control @min-[48rem]:inline" />
        <span className="flex items-center gap-[4px] font-serif font-semibold whitespace-nowrap">
          John 3 <ChevronDown className="size-4 text-muted-foreground" />
        </span>
        <span className="text-muted-foreground">WEB</span>
        <span className="ml-auto hidden h-8 w-56 items-center gap-2 rounded-control bg-wash px-2.5 text-muted-foreground @min-[56rem]:flex">
          <Search className="size-4" />
          <span className="truncate">{t("palette.open")}</span>
        </span>
        <span className="flex items-center gap-1.5 font-medium @max-[56rem]:ml-auto">
          <NotebookText className="size-4" />
          <span className="@max-[24rem]:hidden">{t("nav.connectionsToggle")}</span>
        </span>
      </div>

      <div className="grid grid-cols-1 @min-[48rem]:grid-cols-[minmax(0,1fr)_21rem]">
        {/* The page */}
        <div className="flex gap-[20px] px-[20px] py-[24px] @min-[48rem]:pl-[16px]">
          {/* The tools */}
          <div className="tool-strip hidden shrink-0 flex-col items-center self-start text-muted-foreground @min-[48rem]:flex">
            {[MousePointer2, PenLine, FileText, Eraser, Highlighter].map((Tool, i) => (
              <span key={i} className={i === 1 ? "rounded-control bg-wash-current p-[10px] text-foreground" : "p-[10px]"}>
                <Tool className="size-4" />
              </span>
            ))}
          </div>
          <div className="min-w-0 flex-1 font-serif text-reading leading-[1.9]">
            <p>
              <Sup n={14} />
              As Moses lifted up the serpent in the wilderness, even so must the Son of Man be
              lifted up, <Sup n={15} />
              that whoever believes in him should not perish, but have eternal life.{" "}
              <Sup n={16} />
              <span
                className="landing-hl rounded-[3px] px-0.5 box-decoration-clone"
                style={{
                  backgroundImage: `linear-gradient(${HIGHLIGHT_BG.gold}, ${HIGHLIGHT_BG.gold})`,
                }}
              >
                For God so loved the world, that he gave his only born Son,
              </span>{" "}
              that whoever believes in him should not perish, but have{" "}
              <span className="relative inline-block">
                eternal life.
                <svg
                  viewBox="0 0 100 20"
                  preserveAspectRatio="none"
                  className="pointer-events-none absolute inset-0 size-full overflow-visible"
                >
                  <path
                    d={LOOP}
                    pathLength={1}
                    className="landing-ink"
                    fill="none"
                    stroke={NOTE_INK}
                    strokeWidth={1.6}
                    strokeLinecap="round"
                    vectorEffect="non-scaling-stroke"
                  />
                </svg>
              </span>
              {/* Clear of the pen's ring */}
              <span className="pl-[10px]"> </span>
              <Sup n={17} />
              For God didn’t send his Son into the world to judge the world, but that the world
              should be saved through him.
            </p>
          </div>
          {/* The margin: a thought beside its words, a note's chip */}
          <div className="hidden w-[7.5rem] shrink-0 @min-[60rem]:block">
            <span className="mt-[9.5rem] landing-late inline-flex h-6 note-chip text-meta font-medium">
              <FileText className="size-3" />
              {t("landing.mock.noteLabel")}
            </span>
            <p className="mt-[1.5rem] -rotate-2 landing-late font-serif text-list leading-snug italic" style={{ color: NOTE_INK_TEXT }}>
              {t("landing.mock.margin")}
            </p>
          </div>
        </div>

        {/* The note beside it, its verses and topics at its foot */}
        <div className="landing-later flex flex-col border-hair @max-[48rem]:border-t @min-[48rem]:border-l">
          <div className="flex-1 px-[20px] pt-[12px] pb-[24px]">
            <div className="flex items-center justify-between text-control font-medium">
              <span className="flex items-center gap-[6px]">
                <X className="size-4" />
                {t("note.closeShort")}
              </span>
              <span className="flex items-center gap-[6px]">
                <Ellipsis className="size-4" />
                {t("note.more")}
              </span>
            </div>
            <p className="mt-3 font-serif text-title font-medium">{t("landing.mock.noteTitle")}</p>
            <p className="mt-3 font-serif text-phone">{t("landing.mock.noteBody")}</p>
          </div>
          <div className="bg-pane px-[20px] pt-[12px] pb-[20px]">
            <ul>
              {PASSAGES.map(({ ref, text }) => (
                <li key={ref} className="flex min-h-9 flex-wrap items-center gap-x-[12px] text-control">
                  <span className="w-[5.5rem] shrink-0 font-medium" style={{ color: NOTE_INK_TEXT }}>
                    {ref}
                  </span>
                  <span className="line-clamp-2 min-w-0 font-serif text-muted-foreground">{text}</span>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex flex-wrap gap-[8px]">
              <TopicMark>{t("landing.mock.topic1")}</TopicMark>
              <TopicMark>{t("landing.mock.topic2")}</TopicMark>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Sup({ n }: { n: number }) {
  return (
    <sup className="mr-1 font-sans text-[0.6em] font-semibold text-muted-foreground">{n}</sup>
  );
}
