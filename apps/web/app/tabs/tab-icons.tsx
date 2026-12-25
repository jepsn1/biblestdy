import type { ReactNode } from "react";
import { BookOpen, NotebookText, Search, Settings, type LucideIcon } from "lucide-react";
import type { Tab } from "./tabs";

const LINE: Record<Tab, LucideIcon> = { read: BookOpen, notes: NotebookText, settings: Settings, search: Search };

/** The same drawing, solid, with its details cut out. */
const SOLID: Record<Exclude<Tab, "search">, { shape: ReactNode; cut: ReactNode }> = {
  read: {
    shape: <path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z" />,
    cut: <path strokeWidth="1.7" strokeLinecap="butt" d="M12 3v20" />,
  },
  notes: {
    shape: (
      <>
        <path d="M2 6h4M2 10h4M2 14h4M2 18h4" />
        <rect width="16" height="20" x="4" y="2" rx="2" />
      </>
    ),
    cut: <path d="M9.5 8h5M9.5 12H16M9.5 16H14" />,
  },
  settings: {
    shape: (
      <path
        strokeWidth=".9"
        d="M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915"
      />
    ),
    cut: <circle cx="12" cy="12" r="3.7" fill="#000" stroke="none" />,
  },
};

/** A tab's icon: a line drawing, or, where you are, the same one filled. */
export function TabIcon({ tab, current }: { tab: Tab; current: boolean }) {
  const Line = LINE[tab];
  if (!current || tab === "search") return <Line aria-hidden strokeWidth={current ? 2.75 : 1.75} />;
  const { shape, cut } = SOLID[tab];
  const id = `tab-cut-${tab}`;
  return (
    <svg aria-hidden viewBox="0 0 24 24" strokeLinecap="round" strokeLinejoin="round">
      <mask id={id} maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24">
        <path fill="#fff" d="M0 0h24v24H0z" />
        <g fill="none" stroke="#000" strokeWidth="1.6">
          {cut}
        </g>
      </mask>
      <g mask={`url(#${id})`} fill="currentColor" stroke="currentColor" strokeWidth="1.75">
        {shape}
      </g>
    </svg>
  );
}
