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
  const again = new Set(fresh.length ? [] : maps.map(nameOf));
  return { map, seen: [...seen.filter((name) => !again.has(name)), nameOf(map)] };
}

/**
 * Whether the next game is one with a church. One of every two games is, in random order, so he never goes more than two
 * games without. It counts across the levels that have churches. `rest` is what is left of the current pair.
 */
export function nextChurch(rest: boolean | null, rand: () => number = Math.random): { church: boolean; rest: boolean | null } {
  if (rest !== null) return { church: rest, rest: null };
  const church = rand() < 0.5;
  return { church, rest: !church };
}
const CHURCH_KEY = 'herosJourney.nextChurch';
function takeChurch(): boolean {
  let saved: unknown = null;
  try { saved = JSON.parse(localStorage.getItem(CHURCH_KEY) ?? 'null'); } catch { /* starts a new pair */ }
  const { church, rest } = nextChurch(typeof saved === 'boolean' ? saved : null);
  try { localStorage.setItem(CHURCH_KEY, JSON.stringify(rest)); } catch { /* private mode */ }
  return church;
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

/** A new board. For a game, every other one has a church on the levels that have them; the map editor takes any. */
export async function takeJourney(level: Level, game = false): Promise<Journey> {
  const maps = await load(level), all = [...maps.keys()], churches = all.filter((m) => readMap(m).includes('church'));
  const church = game && churches.length ? takeChurch() : null;
  const from = church === null ? all : church ? churches : all.filter((m) => !churches.includes(m));
  const { map, seen } = pickMap(from, savedSeen(level));
  saveSeen(seen, level);
  return { ...toJourney(map, level === 'very-hard', maps.get(map)!.fences), ...maps.get(map), level };
}
