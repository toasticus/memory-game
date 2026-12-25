import type { Journey, Level, Tile } from './journey';
import { readMap } from './journeyEditor';
import { readFence } from './journeyFences';
import { mapName } from './journeyNames';
import { TILES, axeWays, checkMap } from './journeySolver';

/**
 * The boards of Hero's Journey. They were made ahead of time (tools/journey), because good ones take too long to make on
 * a phone. Each is a line of 64 letters, then its fences, then "axe" if he sets out with one, and the special maps, each
 * built around an idea, have a title after " | ". He gets every one of a level once before any comes back. A line like "= 2.0" says which version the maps below it came with.
 */
export interface MapInfo { made: string; fences?: number[]; axe?: boolean; /** Only special maps have one. */ title?: string }
export function readMaps(text: string): Map<string, MapInfo> {
  const maps = new Map<string, MapInfo>();
  let made = '';
  for (const line of text.trim().split('\n')) {
    if (line.startsWith('= ')) { made = line.slice(2); continue; }
    const [plan, title] = line.split(' | ');
    const [map, ...rest] = plan.split(' '), fences = rest.filter((word) => word !== 'axe');
    maps.set(map, { made, ...(fences.length ? { fences: fences.map(readFence) } : {}), ...(rest.includes('axe') ? { axe: true } : {}), ...(title ? { title } : {}) });
  }
  return maps;
}

export const LEVELS: { id: Level; name: string; note: string }[] = [
  { id: 'easy', name: 'Easy', note: 'Many trees, a few fences, no holes' },
  { id: 'medium', name: 'Medium', note: 'Some fences to guide him, and now and then a church' },
  { id: 'hard', name: 'Hard', note: 'Few fences, and now and then a church, an axe or a special map' },
  { id: 'very-hard', name: 'Expert', note: 'Long wrong ways, and often an axe that he needs' },
];
const FILES: Record<Level, () => Promise<{ default: string }>> = {
  easy: () => import('./journeyEasyMaps.txt?raw'),
  medium: () => import('./journeyMediumMaps.txt?raw'),
  hard: () => import('./journeyHardMaps.txt?raw'),
  'very-hard': () => import('./journeyVeryHardMaps.txt?raw'),
};
const load = (level: Level) => FILES[level]().then((m) => readMaps(m.default));

/** The maps he has had, of all levels, because a map can move to another level. Until 2.7 each level had its own list. */
const SEEN_KEY = 'herosJourney.had', OLD_SEEN_KEYS = ['easySeen', 'mediumSeen', 'seen', 'axeSeen'].map((key) => `herosJourney.${key}`);
/** A short name for a map, which still fits when maps are added or taken out. */
function nameOf(map: string): string {
  let h = 2166136261;
  for (let i = 0; i < map.length; i++) h = Math.imul(h ^ map.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}
function savedSeen(): string[] {
  const read = (key: string): string[] | null => {
    try { const seen = JSON.parse(localStorage.getItem(key) ?? 'null'); return Array.isArray(seen) ? seen : null; } catch { return null; }
  };
  return read(SEEN_KEY) ?? [...new Set(OLD_SEEN_KEYS.flatMap((key) => read(key) ?? []))];
}
function saveSeen(seen: string[]) {
  try { localStorage.setItem(SEEN_KEY, JSON.stringify(seen)); } catch { /* private mode */ }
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

/** One of every four games on the levels with special maps is one of those, at a random place among the four. */
const SPECIAL_EVERY = 4;
/** Whether the next game is a special one. `rest` is what is left of the current four. */
export function nextSpecial(rest: boolean[], rand: () => number = Math.random): { special: boolean; rest: boolean[] } {
  const block = rest.length ? rest : Array.from({ length: SPECIAL_EVERY }, (_, i) => i === 0);
  const n = Math.floor(rand() * block.length);
  return { special: block[n], rest: block.filter((_, i) => i !== n) };
}
const SPECIAL_KEY = 'herosJourney.nextSpecial';
function takeSpecial(): boolean {
  let saved: unknown = null;
  try { saved = JSON.parse(localStorage.getItem(SPECIAL_KEY) ?? 'null'); } catch { /* starts a new four */ }
  const { special, rest } = nextSpecial(Array.isArray(saved) ? saved.slice(0, SPECIAL_EVERY).map((s) => s === true) : []);
  try { localStorage.setItem(SPECIAL_KEY, JSON.stringify(rest)); } catch { /* private mode */ }
  return special;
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

/** A new board. For a game, one in four is a special map on the levels that have them, and every other one of the rest has a church. The map editor asks for one with or without the axe. */
export async function takeJourney(level: Level, game = false, axe?: boolean): Promise<Journey> {
  const maps = await load(level), any = [...maps.keys()].filter((m) => axe === undefined || axe === !!maps.get(m)!.axe);
  const special = any.filter((m) => maps.get(m)!.title), isSpecial = game && special.length > 0 && takeSpecial();
  const all = !game ? any : isSpecial ? special : any.filter((m) => !maps.get(m)!.title);
  const churches = all.filter((m) => readMap(m).includes('church'));
  const church = game && !isSpecial && churches.length ? takeChurch() : null;
  const from = church === null ? all : church ? churches : all.filter((m) => !churches.includes(m));
  const { map, seen } = pickMap(from, savedSeen());
  saveSeen(seen);
  const info = maps.get(map)!;
  return { ...toJourney(map, info.axe, info.fences), ...info, level };
}

/** The board with this name, from any level, or null if there is none. It counts as one he has had. */
export async function findJourney(name: string): Promise<Journey | null> {
  for (const { id: level } of LEVELS) for (const [map, info] of await load(level)) {
    if (mapName(map) !== name) continue;
    const seen = savedSeen(), had = nameOf(map);
    if (!seen.includes(had)) saveSeen([...seen, had]);
    return { ...toJourney(map, info.axe, info.fences), ...info, level };
  }
  return null;
}
