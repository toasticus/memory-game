import type { Journey, Tile } from './journey';
import { readMap } from './journeyEditor';
import { TILES, axeWays, checkMap } from './journeySolver';

/**
 * The boards of Hero's Journey. They were made ahead of time (tools/journey), because good ones take too long to make on
 * a phone. Each is a line of 64 letters, and he gets every one of them once before any comes back. A line like "= 2.0" says
 * which version the maps below it came with.
 */
export function readMaps(text: string): Map<string, string> {
  const maps = new Map<string, string>();
  let made = '';
  for (const line of text.trim().split('\n')) if (line.startsWith('= ')) made = line.slice(2); else maps.set(line, made);
  return maps;
}
/** The maps where he needs his axe are a set of their own. */
const load = (axe: boolean) => (axe ? import('./journeyAxeMaps.txt?raw') : import('./journeyMaps.txt?raw')).then((m) => readMaps(m.default));

const seenKey = (axe: boolean) => `herosJourney.${axe ? 'axeSeen' : 'seen'}`;
/** A short name for a map, which still fits when maps are added or taken out. */
function nameOf(map: string): string {
  let h = 2166136261;
  for (let i = 0; i < map.length; i++) h = Math.imul(h ^ map.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}
function savedSeen(axe: boolean): string[] {
  try {
    const seen = JSON.parse(localStorage.getItem(seenKey(axe)) ?? '[]');
    return Array.isArray(seen) ? seen : [];
  } catch { return []; }
}
function saveSeen(seen: string[], axe: boolean) {
  try { localStorage.setItem(seenKey(axe), JSON.stringify(seen)); } catch { /* private mode */ }
}

/** Picks a map he hasn't had yet, or starts over once he has had them all. Gives the names of those he has had by now too. */
export function pickMap(maps: string[], seen: string[], rand: () => number = Math.random): { map: string; seen: string[] } {
  const had = new Set(seen), fresh = maps.filter((m) => !had.has(nameOf(m)));
  const from = fresh.length ? fresh : maps, map = from[Math.floor(rand() * from.length)];
  return { map, seen: [...(fresh.length ? seen : []), nameOf(map)] };
}

export function toJourney(map: string, axe = false): Journey {
  const tiles: Tile[] = readMap(map);
  if (axe) return { tiles, axe, solution: axeWays(Int8Array.from(tiles, (t) => TILES.indexOf(t))).ways[0] };
  return { tiles, solution: checkMap(tiles).ways[0] };
}

/** Loads the maps ahead of time, so that a new board opens at once. */
export function prepareJourney(axe = false) {
  load(axe).catch(() => { /* takeJourney tries again */ });
}

/** A new board. */
export async function takeJourney(axe = false): Promise<Journey> {
  const maps = await load(axe), { map, seen } = pickMap([...maps.keys()], savedSeen(axe));
  saveSeen(seen, axe);
  return { ...toJourney(map, axe), made: maps.get(map) };
}
