/**
 * Areas of each custom map (from the organiser's image pack) used to make every match's intro look
 * different: shot 1 plays a reel of area photos behind the map name, shot 2 locks the drop onto
 * one area. Custom AT never plays Đảo Bình Minh or Đảo Mặt Trời, so only the four custom maps are here.
 */
import areas from "./map-areas.json";
import type { TodayMap } from "./today-maps";

export interface MapArea { name: string; image: string; zoom: string }

const BY_MAP = areas as Record<string, { name: string; map: string; areas: MapArea[] }>;

export const areasOf = (map: Pick<TodayMap, "en">): MapArea[] => BY_MAP[map.en]?.areas ?? [];

/** Small stable hash so the same match on the same day always gets the same picks (SSR-safe). */
function hash(text: string) {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

/**
 * The areas one intro shows: `reel` (up to 4 different areas for shot 1) and `drop` (the area the
 * drop-zone shot locks onto, never one of the first two reel pictures so the shots do not repeat).
 * Seeded by date, slot and match number, so each match of the day differs.
 */
export function introAreas(map: Pick<TodayMap, "en" | "no">, seed: string): { reel: MapArea[]; drop: MapArea | null } {
  const list = areasOf(map);
  if (!list.length) return { reel: [], drop: null };
  const start = hash(`${seed}|${map.no}`) % list.length;
  const step = list.length > 4 ? 1 + (hash(seed) % (list.length - 1)) : 1;
  const order: MapArea[] = [];
  for (let i = 0, j = start; order.length < list.length && i < list.length * 2; i++, j = (j + step) % list.length) {
    if (!order.includes(list[j]!)) order.push(list[j]!);
  }
  for (const a of list) if (!order.includes(a)) order.push(a);
  const reel = order.slice(0, Math.min(4, order.length));
  const drop = order[Math.min(order.length - 1, 4)] ?? order[order.length - 1]!;
  return { reel, drop };
}
