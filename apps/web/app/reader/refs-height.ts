/** The row that stands for the verses and topics, and the topics under them. */
const ROW_PX = 48;
const TOPICS_PX = 56;

/**
 * How high the desktop's verses pane is until it is dragged: what its list
 * needs, never more than 40% of what it shares with the text. Beside the
 * note's photo it is one row until opened. 0: not known yet.
 */
export function refsHeight({ natural, room, besidePhoto, open }: { natural: number; room: number; besidePhoto: boolean; open: boolean }): number {
  if (besidePhoto && !open) return ROW_PX;
  if (!natural) return 0;
  return Math.min(besidePhoto ? ROW_PX + natural + TOPICS_PX : natural, room * 0.4);
}
