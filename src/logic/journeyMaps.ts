import type { Journey, Level, Tile } from './journey';
import { readMap } from './journeyEditor';
import { readFence } from './journeyFences';
import { TILES, axeWays, checkMap } from './journeySolver';

/**
 * The boards of Hero's Journey. They were made ahead of time (tools/journey), because good ones take too long to make on
 * a phone. Each is a line of 64 letters, and its fences after that. He gets every one of a level once before any comes back.
 * A line like "= 2.0" says which version the maps below it came with.
 */
export function readMaps(text: string): Map<string, { made: string; fences?: number[] }> {
  const maps = new Map<string, { made: string; fences?: number[] }>();
  let made = '';
  for (const line of text.trim().split('\n')) {
    if (line.startsWith('= ')) { made = line.slice(2); continue; }
    const [map, ...fences] = line.split(' ');
    maps.set(map, { made, ...(fences.length ? { fences: fences.map(readFence) } : {}) });
  }
  return maps;
}

export const LEVELS: { id: Level; name: string; note: string }[] = [
  { id: 'easy', name: 'Easy', note: 'Many trees, a few fences, no holes' },
  { id: 'medium', name: 'Medium', note: 'Some fences to guide him, and now and then a church' },
  { id: 'hard', name: 'Hard', note: 'Hardly any fences, and now and then a church' },
  { id: 'very-hard', name: 'Very Hard', note: 'No fences, and he needs his axe' },
];
const FILES: Record<Level, () => Promise<{ default: string }>> = {
  easy: () => import('./journeyEasyMaps.txt?raw'),
  medium: () => import('./journeyMediumMaps.txt?raw'),
  hard: () => import('./journeyHardMaps.txt?raw'),
  'very-hard': () => import('./journeyAxeMaps.txt?raw'),
};
const load = (level: Level) => FILES[level]().then((m) => readMaps(m.default));

/** Medium and hard maps were one set until 2.2. */
const SEEN: Record<Level, string> = { easy: 'easySeen', medium: 'mediumSeen', hard: 'seen', 'very-hard': 'axeSeen' };
const seenKey = (level: Level) => `herosJourney.${SEEN[level]}`;
/** A short name for a map, which still fits when maps are added or taken out. */
function nameOf(map: string): string {
  let h = 2166136261;
  for (let i = 0; i < map.length; i++) h = Math.imul(h ^ map.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}
function savedSeen(level: Level): string[] {
  try {
    const seen = JSON.parse(localStorage.getItem(seenKey(level)) ?? (level === 'medium' ? localStorage.getItem(seenKey('hard')) : null) ?? '[]');
    return Array.isArray(seen) ? seen : [];
  } catch { return []; }
}
function saveSeen(seen: string[], level: Level) {
  try { localStorage.setItem(seenKey(level), JSON.stringify(seen)); } catch { /* private mode */ }
}

/** Picks a map he hasn't had yet, or starts over once he has had them all. Gives the names of those he has had by now too. */
export function pickMap(maps: string[], seen: string[], rand: () => number = Math.random): { map: string; seen: string[] } {
  const had = new Set(seen), fresh = maps.filter((m) => !had.has(nameOf(m)));
  const from = fresh.length ? fresh : maps, map = from[Math.floor(rand() * from.length)];
  return { map, seen: [...(fresh.length ? seen : []), nameOf(map)] };
}

export function toJourney(map: string, axe = false, fences: number[] = []): Journey {
  const tiles: Tile[] = readMap(map);
  if (axe) return { tiles, axe, solution: axeWays(Int8Array.from(tiles, (t) => TILES.indexOf(t)), fences).ways[0] };
  return { tiles, solution: checkMap(tiles, fences).ways[0] };
}

/** Loads the maps ahead of time, so that a new board opens at once. */
export function prepareJourney(level: Level) {
  load(level).catch(() => { /* takeJourney tries again */ });
}

/** A new board. */
export async function takeJourney(level: Level): Promise<Journey> {
  const maps = await load(level), { map, seen } = pickMap([...maps.keys()], savedSeen(level));
  saveSeen(seen, level);
  return { ...toJourney(map, level === 'very-hard', maps.get(map)!.fences), ...maps.get(map), level };
}
