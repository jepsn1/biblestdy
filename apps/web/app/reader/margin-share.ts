import { useId, useLayoutEffect, useRef, useState } from "react";
import { sameData } from "./use-measure";

type Room = { items: Map<string, unknown[]>; changed: Set<() => void> };
const rooms = new WeakMap<Element, Room>();

/**
 * A page can carry two chapters, each with its own ink layer over the same
 * margins. Each says what it has there (`mine`) and gets what the others
 * have, so one rule can place them all.
 */
export function useMarginShare<T>(host: Element | null, mine: T[]): T[] {
  const id = useId();
  const [others, setOthers] = useState<T[]>([]);
  const said = useRef<T[]>([]);
  useLayoutEffect(() => {
    if (!host) return;
    const room: Room = rooms.get(host) ?? { items: new Map(), changed: new Set() };
    rooms.set(host, room);
    const read = () =>
      setOthers((prev) => {
        const next = [...room.items].flatMap(([k, v]) => (k === id ? [] : (v as T[])));
        return sameData(prev, next) ? prev : next;
      });
    room.changed.add(read);
    read();
    return () => {
      room.changed.delete(read);
      room.items.delete(id);
      said.current = [];
      room.changed.forEach((f) => f());
    };
  }, [host, id]);
  useLayoutEffect(() => {
    const room = host && rooms.get(host);
    if (!room || sameData(said.current, mine)) return;
    said.current = mine;
    room.items.set(id, mine);
    room.changed.forEach((f) => f());
  });
  return others;
}
