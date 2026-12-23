import { shuffle } from './rng';

/**
 * Hero's Journey: a knight walks through every open tile of the board once and ends at his castle. Energy, keys and
 * fights limit where he can go, so that each board has exactly one way home.
 */
export const SIZE = 8;
export const CELLS = SIZE * SIZE;
export const START_ENERGY = 6;
export const MAX_ENERGY = 8;
/** What a ham bone gives. */
export const FOOD = 6;

export type Item = 'shovel' | 'key' | 'sword' | 'shield';
export const ITEMS: Item[] = ['shovel', 'key', 'sword', 'shield'];
export type Tile = 'plain' | 'rock' | 'start' | 'castle' | 'ham' | 'hole' | 'lock' | 'monster' | Item;

/**
 * What goes on a board, with and without energy. Without it there is no food, and holes and more rocks narrow his
 * choices instead. Items match their obstacles, so his pack is empty at the end.
 */
export interface Recipe { rocks: number; counts: Partial<Record<Tile, number>> }
export const WITH_ENERGY: Recipe = { rocks: 9, counts: { ham: 8, key: 3, lock: 3, sword: 4, shield: 4, monster: 4 } };
export const NO_ENERGY: Recipe = { rocks: 12, counts: { shovel: 2, hole: 2, key: 3, lock: 3, sword: 4, shield: 4, monster: 4 } };

/** Boards with food are the ones where he needs energy. */
export const usesEnergy = (tiles: Tile[]) => tiles.includes('ham');
/** One kind per board. */
export const MONSTERS = ['👹', '🐲', '👻', '🧟', '🧛', '🧌'];

export interface Journey {
  tiles: Tile[];
  /** The only way home, from the start tile to the castle. */
  solution: number[];
  monster: string;
}

/** Energy is null on boards without it. */
export interface Knight { energy: number | null; pack: Record<Item, boolean> }

/** Why he can't enter a tile. */
export type Refusal =
  | 'rock' | 'castle' | 'tired' | 'full' | 'noShovel' | 'noKey' | 'noSword' | 'noShield' | 'unarmed'
  | `has-${Item}`;

export const LINES: Record<Refusal, string> = {
  rock: "I can't go through that rock.",
  castle: "I can't go home yet! There's more to explore.",
  tired: "I'm too tired to go on.",
  full: "I'm not hungry.",
  noShovel: 'I need a shovel to cross that.',
  noKey: "It's locked. I need a key.",
  noSword: "I can't fight without a sword!",
  noShield: "I can't fight without a shield!",
  unarmed: "I can't fight empty-handed!",
  'has-shovel': 'I can only carry one shovel.',
  'has-key': 'I can only carry one key.',
  'has-sword': 'I can only carry one sword.',
  'has-shield': 'I can only carry one shield.',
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

export const newKnight = (energy = true): Knight => ({ energy: energy ? START_ENERGY : null, pack: { shovel: false, key: false, sword: false, shield: false } });

/** The knight after stepping onto a tile, or why he can't. Doesn't know about the castle coming last. */
export function enter(k: Knight, tile: Tile): Knight | Refusal {
  if (tile === 'rock') return 'rock';
  if (k.energy !== null && k.energy < 1) return 'tired';
  const energy = k.energy === null ? null : k.energy - 1;
  const swap = (part: Partial<Knight['pack']>): Knight => ({ energy, pack: { ...k.pack, ...part } });
  switch (tile) {
    case 'ham':
      if (energy === null) return swap({});
      return energy + FOOD > MAX_ENERGY ? 'full' : { energy: energy + FOOD, pack: k.pack };
    case 'shovel': case 'key': case 'sword': case 'shield':
      return k.pack[tile] ? `has-${tile}` : swap({ [tile]: true });
    case 'hole': return k.pack.shovel ? swap({ shovel: false }) : 'noShovel';
    case 'lock': return k.pack.key ? swap({ key: false }) : 'noKey';
    case 'monster':
      if (k.pack.sword && k.pack.shield) return swap({ sword: false, shield: false });
      return k.pack.sword ? 'noShield' : k.pack.shield ? 'noSword' : 'unarmed';
    default: return { energy, pack: k.pack };
  }
}

const openCount = (tiles: Tile[]) => tiles.filter((t) => t !== 'rock').length;

/** The knight after walking a path, which must be a legal one. */
export function walk(tiles: Tile[], path: number[]): Knight {
  let k = newKnight(usesEnergy(tiles));
  for (const i of path.slice(1)) {
    const next = enter(k, tiles[i]);
    if (typeof next === 'string') throw new Error(`Illegal step onto ${i}: ${next}`);
    k = next;
  }
  return k;
}

/** Whether he can step to a tile: null when it isn't an unvisited tile beside him. */
export function tryStep(tiles: Tile[], path: number[], to: number, knight = walk(tiles, path)): 'ok' | Refusal | null {
  if (path.includes(to) || !neighbors(path[path.length - 1]).includes(to)) return null;
  if (tiles[to] === 'castle' && path.length < openCount(tiles) - 1) return 'castle';
  const next = enter(knight, tiles[to]);
  return typeof next === 'string' ? next : 'ok';
}

/** A path saved on the device, checked before it is used again. */
export function legalPath(tiles: Tile[], path: number[]): boolean {
  if (tiles[path[0]] !== 'start') return false;
  return path.every((to, n) => n === 0 || tryStep(tiles, path.slice(0, n), to) === 'ok');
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

/** Counts the ways home, stopping at `limit`. */
export function countSolutions(tiles: Tile[], limit = 2): number {
  const start = tiles.indexOf('start'), castle = tiles.indexOf('castle');
  const left = new Uint8Array(CELLS);
  tiles.forEach((t, i) => { left[i] = t === 'rock' || i === start ? 0 : 1; });
  let found = 0;

  /** False when some tile can no longer be passed through. `at` is where he stands. */
  const hopeful = (at: number, count: number) => {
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
  };

  const go = (at: number, count: number, k: Knight) => {
    if (!count) { found++; return; }
    for (const j of NEIGHBORS[at]) {
      if (!left[j] || (j === castle && count > 1)) continue;
      const next = enter(k, tiles[j]);
      if (typeof next === 'string') continue;
      left[j] = 0;
      if (count === 1 || hopeful(j, count - 1)) go(j, count - 1, next);
      left[j] = 1;
      if (found >= limit) return;
    }
  };
  go(start, openCount(tiles) - 1, newKnight(usesEnergy(tiles)));
  return found;
}

/** A random path through every open tile, or null if none turns up quickly. */
function randomPath(rocks: Set<number>, rand: () => number): number[] | null {
  const open = Array.from({ length: CELLS }, (_, i) => i).filter((i) => !rocks.has(i));
  // Steps alternate between the two colors of a checkerboard, so the colors have to be even. With an odd number of
  // tiles, the path starts and ends on the color with one more.
  const color = (i: number) => (Math.floor(i / SIZE) + i) % 2;
  const odd = open.filter(color).length, extra = 2 * odd - open.length;
  if (Math.abs(extra) > 1) return null;
  // Only the two ends of the path can be dead ends.
  if (open.filter((i) => NEIGHBORS[i].filter((n) => !rocks.has(n)).length < 2).length > 2) return null;
  const left = new Uint8Array(CELLS);
  open.forEach((i) => { left[i] = 1; });
  const starts = extra === 0 ? open : open.filter((i) => color(i) === (extra > 0 ? 1 : 0));
  const start = starts[Math.floor(rand() * starts.length)];
  left[start] = 0;
  if (!connected(left, open.length - 1, start)) return null;

  const path = [start];
  // Most sets of rocks have no such path, so it pays to give up early and try others.
  let budget = 100;
  const go = (at: number): boolean => {
    const count = open.length - path.length;
    if (!count) return true;
    if (--budget < 0) return false;
    for (const j of shuffle(NEIGHBORS[at].filter((n) => left[n]), rand)) {
      left[j] = 0;
      path.push(j);
      let ends = 0, fine = connected(left, count - 1, j);
      for (let i = 0; fine && i < CELLS; i++) {
        if (!left[i]) continue;
        const ways = NEIGHBORS[i].filter((n) => left[n] || n === j).length;
        // Only the last tile may have a single way in.
        if (ways === 0 || (ways === 1 && ++ends > 1)) fine = false;
      }
      if (fine && go(j)) return true;
      path.pop();
      left[j] = 1;
      if (budget < 0) return false;
    }
    return false;
  };
  return go(start) ? path : null;
}

/** Lays food, items and obstacles along a path so that the path works, or null if it hits a dead end. */
function furnish(path: number[], counts: Recipe['counts'], rand: () => number): Tile[] | null {
  const tiles = Array<Tile>(CELLS).fill('rock');
  const between = path.slice(1, -1);
  const stock = new Map(Object.entries(counts) as [Tile, number][]);
  stock.set('plain', between.length - [...stock.values()].reduce((s, n) => s + n, 0));
  let k = newKnight(!!counts.ham);
  for (const i of between) {
    const fits = [...stock].flatMap(([tile, n]) => {
      const next = n > 0 ? enter(k, tile) : 'full';
      return typeof next === 'string' || (next.energy !== null && next.energy < 1) ? [] : [{ tile, n, next }];
    });
    if (!fits.length) return null;
    let pick = rand() * fits.reduce((s, f) => s + f.n, 0);
    const f = fits.find((x) => (pick -= x.n) < 0) ?? fits[fits.length - 1];
    tiles[i] = f.tile;
    stock.set(f.tile, f.n - 1);
    k = f.next;
  }
  tiles[path[0]] = 'start';
  tiles[path[path.length - 1]] = 'castle';
  return tiles;
}

/** A new board with exactly one solution. */
export function makeJourney({ rocks, counts }: Recipe = WITH_ENERGY, rand: () => number = Math.random): Journey {
  const all = Array.from({ length: CELLS }, (_, i) => i);
  for (;;) {
    const solution = randomPath(new Set(shuffle(all, rand).slice(0, rocks)), rand);
    if (!solution) continue;
    // Finding a path takes the longest, so each one gets a few tries with different items.
    for (let n = 0; n < 5; n++) {
      const tiles = furnish(solution, counts, rand);
      if (tiles && countSolutions(tiles) === 1) return { tiles, solution, monster: MONSTERS[Math.floor(rand() * MONSTERS.length)] };
    }
  }
}

/** The board being played, kept on the device so he can leave and come back. */
export interface SavedJourney { journey: Journey; path: number[]; elapsedMs: number }
const CURRENT_KEY = 'herosJourney.current';

export function savedJourney(): SavedJourney | null {
  try {
    const s = JSON.parse(localStorage.getItem(CURRENT_KEY) ?? 'null') as SavedJourney | null;
    if (!s || s.journey.tiles.length !== CELLS || !legalPath(s.journey.tiles, s.path)) return null;
    return { ...s, elapsedMs: Number(s.elapsedMs) || 0 };
  } catch { return null; }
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
