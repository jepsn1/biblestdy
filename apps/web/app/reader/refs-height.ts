/** The topics under the verses. */
const TOPICS_PX = 56;

/**
 * How high the desktop's verses pane is until it is dragged: what its list
 * needs, never more than 45% of what it shares with the text. Where it folds
 * (beside the note's photo, or with large text) it is one `row` until opened.
 * 0: not known yet.
 */
export function refsHeight({ natural, room, folds, open, row = 48 }: { natural: number; room: number; folds: boolean; open: boolean; /** That row as laid out. */ row?: number }): number {
  if (folds && !open) return row;
  if (!natural) return 0;
  return Math.min(folds ? row + natural + TOPICS_PX : natural, room * 0.45);
}
