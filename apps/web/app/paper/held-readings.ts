import type { NewPaperReading } from "@biblestdy/shared";
import { useQuery } from "@tanstack/react-query";
import { useSignedInUser } from "~/lib/signed-in";
import { deviceHeldPages, HELD_DAYS, type HeldPage, type HeldPages } from "./held-pages";
import { PAPER_HELD_KEY } from "./open-paper";
import { problemOf, type PaperApi } from "./paper-api";

/** Photos on this device that the server doesn't have, as Notes lists them.
 * Not those for a computer that asked: they go to it, or nowhere. */
export interface HeldReading {
  reading: NewPaperReading;
  pages: number;
  /** When the first of them is deleted (ISO time). */
  expiresAt: string;
}

export function heldReadings(pages: readonly HeldPage[]): HeldReading[] {
  const out = new Map<string, HeldReading>();
  for (const { reading, at } of pages) {
    if (reading.asked) continue;
    const expiresAt = new Date(at + HELD_DAYS * 86_400_000).toISOString();
    const known = out.get(reading.id);
    if (!known) out.set(reading.id, { reading, pages: 1, expiresAt });
    else {
      known.pages++;
      if (expiresAt < known.expiresAt) known.expiresAt = expiresAt;
    }
  }
  return [...out.values()];
}

/** The reading to go on with: the same one, or a new note when the server
 * won't take the photos there any more (the note they were for is deleted,
 * the reading was finished without them). */
export async function continueHeld(api: PaperApi, held: HeldPages, reading: NewPaperReading, uuid: () => string): Promise<NewPaperReading> {
  try {
    await api.create(reading);
    const { status } = await api.reading(reading.id);
    if (status === "collecting" || status === "attention" || reading.asked) return reading;
  } catch (e) {
    if (problemOf(e) !== "gone" || reading.asked) return reading; // the sheet says what is wrong
  }
  const { translationId, locale, place } = reading;
  const fresh: NewPaperReading = { id: uuid(), target: "new", ...(place && { place }), translationId, locale };
  await held.move(reading.id, fresh);
  return fresh;
}

const NONE: HeldReading[] = [];

/** This user's; asked again whenever something was sent or put aside. */
export function useHeldReadings(): HeldReading[] {
  const user = useSignedInUser();
  const { data = NONE } = useQuery({
    queryKey: [...PAPER_HELD_KEY, user],
    // Storage may be blocked: then none are held
    queryFn: () => deviceHeldPages.of(user!).then(heldReadings, () => NONE),
    enabled: !!user,
    staleTime: 0,
    networkMode: "always",
  });
  return data;
}
