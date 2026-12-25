import { savedJourneyFrom, type Journey, type SavedJourney } from './journey';
import { readMaps, toJourney } from './journeyMaps';
import { mapName } from './journeyNames';
import { savedRecords } from './journeyRecords';

/**
 * The hardest maps, picked by hand: each took Zack about fifteen minutes or more. He chooses which one to play, and every map
 * keeps his path and his time, so that he can try another one and come back later.
 */
export interface Challenge { /** Never changes, because his progress is kept under it. */ id: string; title: string; note: string; /** Like a line of a map file. */ line: string }
export const CHALLENGES: Challenge[] = [
  { id: 'peacetime', title: 'Peacetime', note: 'No monsters and no weapons. Only keys, shovels and two churches.', line: 'k.#.o.o.....#.Hv..l###.#.k.l.o....##.Hv...##..k..vk..##..l.Cl... G4d' },
  { id: 'churchyard', title: 'The Churchyard', note: 'Five ghosts, three churches and one candle.', line: '#G....##CG##..o.kHl...H...##.GG...##.......k.Gc.l##...H....v#... G3r' },
  { id: 'lonely-church', title: 'The Lonely Church', note: 'A single church, and too many ways to use it.', line: '###....V.l..k....#Zg...#.#l#d.H..G...C...ov.#...v.k.l..k#co##..# G1d F2r' },
  { id: 'one-good-tree', title: 'One Good Tree', note: 'You have the axe. Which tree should fall?', line: '.o##.l.#....k#..l#..V.#.cG#....kv...g.Cv......o..k#.#Z....ld#..# axe' },
  { id: 'crossroads', title: 'The Crossroads', note: 'There are many ways to begin, and most of them look right.', line: '..l.##..k.#dZ.k.#...v.......cV.#l#G.##l#..o..g...Cv.k.#....o.... B1d' },
];

/** The version its record gives for a challenge map. */
const MADE = 'challenge';
export function challengeJourney({ line }: Challenge): Journey {
  const [[map, info]] = readMaps(line);
  return { ...toJourney(map, info.axe, info.fences), ...info, made: MADE };
}

/** The challenge whose map has this name. */
export const challengeByCode = (code: string) => CHALLENGES.find(({ line }) => mapName(line.split(' ')[0]) === code);

/** What is kept for each map: the board as he left it, and his best time once he has come home. */
export interface Progress { left?: SavedJourney; best?: number }
const KEY = 'herosJourney.challenges';
function saved(): Record<string, { left?: unknown; best?: unknown }> {
  try {
    const all = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return all && typeof all === 'object' && !Array.isArray(all) ? all : {};
  } catch { return {}; }
}

/** His progress on every map. A game from before there were challenges counts too. */
export function challengeProgress(): Record<string, Progress> {
  const all = saved(), records = savedRecords().filter((r) => r.end === 'home');
  return Object.fromEntries(CHALLENGES.map(({ id, line }) => {
    const { left, best } = all[id] ?? {}, board = savedJourneyFrom(left), map = line.split(' ')[0];
    const times = [...(typeof best === 'number' ? [best] : []), ...records.filter((r) => r.map === map).map((r) => r.ms)];
    return [id, { ...(board ? { left: board } : {}), ...(times.length ? { best: Math.min(...times) } : {}) }];
  }));
}
function change(id: string, part: { left?: SavedJourney; best?: number }) {
  const all = saved();
  try { localStorage.setItem(KEY, JSON.stringify({ ...all, [id]: { ...all[id], ...part } })); } catch { /* private mode */ }
}
/** Keeps the board as he leaves it, or nothing once he has come home. */
export const saveChallenge = (id: string, left: SavedJourney | null) => change(id, { left: left ?? undefined });
export function finishChallenge(id: string, ms: number) {
  const best = saved()[id]?.best;
  change(id, { best: typeof best === 'number' ? Math.min(best, ms) : ms });
}
