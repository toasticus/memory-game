import { edge } from './journeyFences';
import type { Track } from './journeyRecords';
/**
 * Hero's Journey: a knight sets out from his castle, walks through every open tile of the board once and comes back to it.
 * Keys, holes and fights limit where he can go, so that each board has exactly one way home.
 */
export const SIZE = 8;
export const CELLS = SIZE * SIZE;
export const START_ENERGY = 6;
export const MAX_ENERGY = 8;
/** What a ham bone gives. */
export const FOOD = 6;

/** The shield is only on boards from before 1.8. */
export type Item = 'axe' | 'shovel' | 'key' | 'sword' | 'shield' | 'candle' | 'garlic';
export const ITEMS: Item[] = ['axe', 'shovel', 'key', 'sword', 'shield', 'candle', 'garlic'];
/** He can walk over a church twice. */
export type Tile = 'plain' | 'church' | 'rock' | 'start' | 'castle' | 'ham' | 'hole' | 'lock' | 'monster' | Foe | Exclude<Item, 'axe'>;
/** Without energy there is one of each instead of plain monsters. On boards from 1.4 he has to fight them in this order. */
export type Foe = 'zombie' | 'ghost' | 'vampire';
export const FOES: Foe[] = ['zombie', 'ghost', 'vampire'];
export const isFoe = (tile: Tile): tile is Foe => (FOES as Tile[]).includes(tile);

/** What each of them takes on boards where he keeps his weapons. There he fights them in any order. */
export type Weapons = Record<Foe, Item[]>;
export const WEAPONS: Weapons = { zombie: ['sword'], ghost: ['candle'], vampire: ['sword', 'garlic'] };
/** The same on boards from 1.5 to 1.7, which have a shield. */
export const SHIELD_WEAPONS: Weapons = { zombie: ['sword'], ghost: ['sword', 'shield'], vampire: ['sword', 'shield', 'garlic'] };

/** Boards with food are the ones where he needs energy. There are no new ones since 1.6, but an unfinished one can still be played. */
export const usesEnergy = (tiles: Tile[]) => tiles.includes('ham');
/** With one sword, or none on a map from the editor, he keeps his weapons and picks his own fights. Null on boards from before 1.5, which have several. */
export const weaponsOn = (tiles: Tile[]): Weapons | null =>
  (usesEnergy(tiles) || tiles.filter((t) => t === 'sword').length > 1 ? null : tiles.includes('shield') ? SHIELD_WEAPONS : WEAPONS);
/** How hard a board is. On the last one he needs his axe. */
export type Level = 'easy' | 'medium' | 'hard' | 'very-hard';
export interface Journey {
  tiles: Tile[];
  /** The only way home. It begins and ends at the castle. */
  solution: number[];
  /** The edges between tiles that he can't cross, as numbers from journeyFences. */
  fences?: number[];
  /** Missing on boards from before 2.2 and from the editor. */
  level?: Level;
  /** The version the map came with. */
  made?: string;
  /** He sets out with an axe and has to cut down the trees of one blocked tile to get home. */
  axe?: boolean;
  /** Only special maps have one. */
  title?: string;
  /** What the plain monsters look like, on boards from before 1.4. */
  monster?: string;
}

/** Energy is null on boards without it. `weapons` is what each foe takes, or null where a fight uses up his sword and shield. `beaten` counts the zombie, the ghost and the vampire. */
export interface Knight { energy: number | null; weapons: Weapons | null; pack: Record<Item, boolean>; beaten: number }

/** Why he can't enter a tile. */
export type Refusal =
  | 'fence' | 'rock' | 'castle' | 'tired' | 'full' | 'noShovel' | 'noKey' | 'noSword' | 'noShield' | 'noCandle' | 'noGarlic' | 'unarmed' | 'tooStrong'
  | `has-${Exclude<Item, 'axe'>}`;

export const LINES: Record<Refusal, string> = {
  fence: "I can't climb over that fence.",
  rock: "I can't get through those trees.",
  castle: "I can't go home yet! There's more to explore.",
  tired: "I'm too tired to go on.",
  full: "I'm not hungry.",
  noShovel: 'I need a shovel to cross that.',
  noKey: "It's locked. I need a key.",
  noSword: "I can't fight without a sword!",
  noShield: "I can't fight without a shield!",
  noCandle: "I can't face a ghost without a candle!",
  noGarlic: "I can't fight a vampire without garlic!",
  unarmed: "I can't fight empty-handed!",
  tooStrong: "I'm not strong enough for that one yet.",
  'has-shovel': 'I can only carry one shovel.',
  'has-key': 'I can only carry one key.',
  'has-sword': 'I can only carry one sword.',
  'has-shield': 'I can only carry one shield.',
  'has-candle': 'I can only carry one candle.',
  'has-garlic': 'I can only carry one garlic.',
};

const NEIGHBORS: number[][] = Array.from({ length: CELLS }, (_, i) => {
  const out: number[] = [];
  if (i >= SIZE) out.push(i - SIZE);
  if (i % SIZE < SIZE - 1) out.push(i + 1);
  if (i < CELLS - SIZE) out.push(i + SIZE);
  if (i % SIZE) out.push(i - 1);
  return out;
});
export const neighbors = (i: number): readonly number[] => NEIGHBORS[i];

export const newKnight = (energy = true, weapons: Weapons | null = null, axe = false): Knight =>
  ({ energy: energy ? START_ENERGY : null, weapons, pack: { axe, shovel: false, key: false, sword: false, shield: false, candle: false, garlic: false }, beaten: 0 });
const newKnightFor = (tiles: Tile[], axe = false) => newKnight(usesEnergy(tiles), weaponsOn(tiles), axe);

/** The knight after stepping onto a tile, or why he can't. Doesn't know about the castle coming last. */
export function enter(k: Knight, tile: Tile): Knight | Refusal {
  if (tile === 'rock') return k.pack.axe ? { ...k, pack: { ...k.pack, axe: false } } : 'rock';
  if (k.energy !== null && k.energy < 1) return 'tired';
  const energy = k.energy === null ? null : k.energy - 1;
  const swap = (part: Partial<Knight['pack']>): Knight => ({ ...k, energy, pack: { ...k.pack, ...part } });
  switch (tile) {
    case 'ham':
      if (energy === null) return swap({});
      return energy + FOOD > MAX_ENERGY ? 'full' : { ...k, energy: energy + FOOD };
    case 'shovel': case 'key': case 'sword': case 'shield': case 'candle': case 'garlic':
      return k.pack[tile] ? `has-${tile}` : swap({ [tile]: true });
    case 'hole': return k.pack.shovel ? swap({ shovel: false }) : 'noShovel';
    case 'lock': return k.pack.key ? swap({ key: false }) : 'noKey';
    case 'zombie': case 'ghost': case 'vampire': {
      if (k.weapons) {
        const missing = k.weapons[tile].filter((w) => !k.pack[w]);
        if (missing.length > 1 && missing.length === k.weapons[tile].length) return 'unarmed';
        if (missing.length) return missing[0] === 'garlic' ? 'noGarlic' : missing[0] === 'candle' ? 'noCandle' : missing[0] === 'shield' ? 'noShield' : 'noSword';
        return { ...swap({}), beaten: k.beaten + 1 };
      }
      if (tile !== FOES[k.beaten]) return 'tooStrong';
      const after = enter(k, 'monster');
      return typeof after === 'string' ? after : { ...after, beaten: k.beaten + 1 };
    }
    case 'monster':
      if (k.pack.sword && k.pack.shield) return swap({ sword: false, shield: false });
      return k.pack.sword ? 'noShield' : k.pack.shield ? 'noSword' : 'unarmed';
    default: return { ...k, energy };
  }
}

/** Where he sets out: the castle, or on boards from before 2.0 a start tile beside it. */
export const startOf = (tiles: Tile[]) => (tiles.includes('start') ? tiles.indexOf('start') : tiles.indexOf('castle'));
export const isRoundTrip = (tiles: Tile[]) => !tiles.includes('start');
/** How many times he walked over a church he had been to. */
const crossings = (tiles: Tile[], path: number[]) => path.filter((i, n) => tiles[i] === 'church' && path.indexOf(i) < n).length;
/** Moves left until he is home, if he visits every tile only once from here on. With an axe there is one more tile to walk through, the one he cuts down. */
export const movesLeft = (tiles: Tile[], path: number[], axe = false) => tiles.filter((t) => t !== 'rock').length + (isRoundTrip(tiles) ? 1 : 0) + (axe ? 1 : 0) + crossings(tiles, path) - path.length;

/** The knight after walking a path, which must be a legal one. */
export function walk(tiles: Tile[], path: number[], axe = false): Knight {
  let k = newKnightFor(tiles, axe);
  for (const i of path.slice(1)) {
    const next = enter(k, tiles[i]);
    if (typeof next === 'string') throw new Error(`Illegal step onto ${i}: ${next}`);
    k = next;
  }
  return k;
}

/** Whether he can still step onto a tile. Over a church he can go twice, but not by turning straight around. */
function isOpen(tiles: Tile[], path: number[], to: number): boolean {
  if (tiles[to] === 'castle') return path.length === 1 || path[path.length - 1] !== to;
  if (tiles[to] === 'church') return path[path.length - 2] !== to && path.filter((i) => i === to).length < 2;
  return !path.includes(to);
}

/** Whether he can step to a tile: null when it isn't an open tile beside him. */
export function tryStep(tiles: Tile[], path: number[], to: number, axe = false, fences: number[] = [], knight = walk(tiles, path, axe)): 'ok' | Refusal | null {
  if (!isOpen(tiles, path, to) || !neighbors(path[path.length - 1]).includes(to)) return null;
  if (fences.includes(edge(path[path.length - 1], to))) return 'fence';
  // On a map from the editor he may not need his axe.
  const unused = axe && path.every((i) => tiles[i] !== 'rock') ? 1 : 0;
  if (tiles[to] === 'castle' && movesLeft(tiles, path, axe) - unused > 1) return 'castle';
  const next = enter(knight, tiles[to]);
  return typeof next === 'string' ? next : 'ok';
}

/** A path saved on the device, checked before it is used again. */
export function legalPath(tiles: Tile[], path: number[], axe = false, fences: number[] = []): boolean {
  if (!path.length || path[0] !== startOf(tiles)) return false;
  return path.every((to, n) => n === 0 || tryStep(tiles, path.slice(0, n), to, axe, fences) === 'ok');
}

/** Whether the tiles still to visit all hang together, reached from a tile. */
function connected(left: Uint8Array, count: number, from: number): boolean {
  const seen = new Uint8Array(CELLS), stack = [from];
  let n = 0;
  while (stack.length) {
    for (const j of NEIGHBORS[stack.pop()!]) if (left[j] && !seen[j]) { seen[j] = 1; n++; stack.push(j); }
  }
  return n === count;
}

/** False when some tile can no longer be passed through on the way to the castle. `at` is where he stands. */
function hopeful(left: Uint8Array, at: number, count: number, castle: number): boolean {
  if (!connected(left, count, at)) return false;
  let forced = 0;
  for (let i = 0; i < CELLS; i++) {
    if (!left[i] || i === castle) continue;
    let ways = 0, beside = false;
    for (const j of NEIGHBORS[i]) { if (left[j]) ways++; else if (j === at) { ways++; beside = true; } }
    // Every tile but the castle needs a way in and a way out, and he can only leave in one direction.
    if (ways < 2 || (ways === 2 && beside && ++forced > 1)) return false;
  }
  return true;
}

/** Counts the ways home, stopping at `limit`. */
export function countSolutions(tiles: Tile[], limit = 2): number {
  const start = startOf(tiles), castle = tiles.indexOf('castle');
  const left = new Uint8Array(CELLS);
  tiles.forEach((t, i) => { left[i] = t === 'rock' || (i === start && i !== castle) ? 0 : 1; });
  let found = 0;

  const go = (at: number, count: number, k: Knight) => {
    if (!count) { found++; return; }
    for (const j of NEIGHBORS[at]) {
      if (!left[j] || (j === castle && count > 1)) continue;
      const next = enter(k, tiles[j]);
      if (typeof next === 'string') continue;
      left[j] = 0;
      if (count === 1 || hopeful(left, j, count - 1, castle)) go(j, count - 1, next);
      left[j] = 1;
      if (found >= limit) return;
    }
  };
  go(start, movesLeft(tiles, [start]), newKnightFor(tiles));
  return found;
}

/** Keys he can walk to from the start without crossing a hole, a lock or a monster. */
export function reachableKeys(tiles: Tile[]): number {
  const start = startOf(tiles), seen = new Set([start]), stack = [start];
  let keys = 0;
  while (stack.length) {
    for (const j of NEIGHBORS[stack.pop()!]) {
      if (seen.has(j) || ['rock', 'hole', 'lock', 'monster', 'castle'].includes(tiles[j]) || isFoe(tiles[j])) continue;
      seen.add(j);
      if (tiles[j] === 'key') keys++;
      stack.push(j);
    }
  }
  return keys;
}

/** Whether a tile is a doorway: rocks on two opposite sides, where the outer wall can stand in for one of them. Never a corner. */
export function isDoorway(i: number, isRock: (i: number) => boolean): boolean {
  const row = Math.floor(i / SIZE), col = i % SIZE, last = SIZE - 1;
  const rowEdge = row === 0 || row === last, colEdge = col === 0 || col === last;
  if (rowEdge && colEdge) return false;
  const upDown = (row === 0 || isRock(i - SIZE)) && (row === last || isRock(i + SIZE));
  const leftRight = (col === 0 || isRock(i - 1)) && (col === last || isRock(i + 1));
  return upDown || leftRight;
}

/** The board with nothing on it but rocks, the castle and where he sets out. */
export const bare = (tiles: Tile[]): Tile[] => tiles.map((t) => (t === 'rock' || t === 'start' || t === 'castle' ? t : 'plain'));

/** The board being played, kept on the device so he can leave and come back. */
export interface SavedJourney { journey: Journey; path: number[]; elapsedMs: number; /** Missing on boards from before 2.1. */ track?: Track }
const CURRENT_KEY = 'herosJourney.current';

/** A saved board, unless something about it is wrong. */
export function savedJourneyFrom(saved: unknown): SavedJourney | null {
  try {
    const s = saved as SavedJourney | null | undefined;
    if (!s || s.journey.tiles.length !== CELLS || !legalPath(s.journey.tiles, s.path, s.journey.axe, s.journey.fences)) return null;
    return { ...s, elapsedMs: Number(s.elapsedMs) || 0 };
  } catch { return null; }
}
export function savedJourney(): SavedJourney | null {
  try { return savedJourneyFrom(JSON.parse(localStorage.getItem(CURRENT_KEY) ?? 'null')); } catch { return null; }
}
export function saveJourney(s: SavedJourney | null) {
  try {
    if (s) localStorage.setItem(CURRENT_KEY, JSON.stringify(s));
    else localStorage.removeItem(CURRENT_KEY);
  } catch { /* private mode */ }
}

/** A finished journey. Unscored for now, so these stay apart from the app's scored rounds. */
export interface JourneyRun { day: string; endedAt: number; durationMs: number; /** Missing for runs before 1.2, which all had energy. */ energy?: boolean }
const RUNS_KEY = 'herosJourney.games';

export function savedJourneyRuns(): JourneyRun[] {
  try {
    const runs = JSON.parse(localStorage.getItem(RUNS_KEY) ?? '[]');
    return Array.isArray(runs) ? runs : [];
  } catch { return []; }
}
export function saveJourneyRun(run: JourneyRun) {
  try { localStorage.setItem(RUNS_KEY, JSON.stringify([...savedJourneyRuns(), run])); } catch { /* private mode */ }
}
