/** Whether the filter's line is to be posted now. `shown`: the message on the
 * line, `last`: the one before it, `mine`: the filter's own, once posted. */
export function noticeStep({ on, shown, mine, last }: { on: boolean; shown: number | null; mine: number | null; last: number | null }): "post" | "wait" {
  if (!on || shown !== null) return "wait"; // off, or another message has the line
  return mine !== null && last === mine ? "wait" : "post"; // its own × was pressed
}
