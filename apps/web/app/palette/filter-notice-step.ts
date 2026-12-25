/** What the filter's line does now. `shown`: the message on the line, `last`: the
 * one before it, `mine`: the filter's own, once posted. "closed": its own × was
 * just pressed, and from then on (`closed`) it stays away. */
export function noticeStep({ on, shown, mine, last, closed }: { on: boolean; shown: number | null; mine: number | null; last: number | null; closed: boolean }): "post" | "wait" | "closed" {
  if (!on || shown !== null || closed) return "wait"; // off, or another message has the line
  return mine !== null && last === mine ? "closed" : "post";
}
