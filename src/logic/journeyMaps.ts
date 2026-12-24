import type { Journey, Tile } from './journey';
import { readMap } from './journeyEditor';
import { checkMap } from './journeySolver';

/**
 * The boards of Hero's Journey. They were made ahead of time (tools/journey), because good ones take too long to make on
 * a phone. Each is a line of 64 letters, and he gets every one of them once before any comes back.
 */
const load = () => import('./journeyMaps.txt?raw').then((m) => m.default.trim().split('\n'));

const SEEN_KEY = 'herosJourney.seen';
/** A short name for a map, which still fits when maps are added or taken out. */
function nameOf(map: string): string {
  let h = 2166136261;
  for (let i = 0; i < map.length; i++) h = Math.imul(h ^ map.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}
function savedSeen(): string[] {
  try {
    const seen = JSON.parse(localStorage.getItem(SEEN_KEY) ?? '[]');
    return Array.isArray(seen) ? seen : [];
  } catch { return []; }
}
function saveSeen(seen: string[]) {
  try { localStorage.setItem(SEEN_KEY, JSON.stringify(seen)); } catch { /* private mode */ }
}

/** Picks a map he hasn't had yet, or starts over once he has had them all. Gives the names of those he has had by now too. */
export function pickMap(maps: string[], seen: string[], rand: () => number = Math.random): { map: string; seen: string[] } {
  const had = new Set(seen), fresh = maps.filter((m) => !had.has(nameOf(m)));
  const from = fresh.length ? fresh : maps, map = from[Math.floor(rand() * from.length)];
  return { map, seen: [...(fresh.length ? seen : []), nameOf(map)] };
}

export function toJourney(map: string): Journey {
  const tiles: Tile[] = readMap(map);
  return { tiles, solution: checkMap(tiles).ways[0] };
}

/** Loads the maps ahead of time, so that a new board opens at once. */
export function prepareJourney() {
  load().catch(() => { /* takeJourney tries again */ });
}

/** A new board. */
export async function takeJourney(): Promise<Journey> {
  const { map, seen } = pickMap(await load(), savedSeen());
  saveSeen(seen);
  return toJourney(map);
}
