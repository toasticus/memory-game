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

export type Item = 'shovel' | 'key' | 'sword' | 'shield' | 'garlic';
export const ITEMS: Item[] = ['shovel', 'key', 'sword', 'shield', 'garlic'];
export type Tile = 'plain' | 'rock' | 'start' | 'castle' | 'ham' | 'hole' | 'lock' | 'monster' | Foe | Item;
/** Without energy there is one of each instead of plain monsters. On boards from 1.4 he has to fight them in this order. */
export type Foe = 'zombie' | 'ghost' | 'vampire';
export const FOES: Foe[] = ['zombie', 'ghost', 'vampire'];
export const isFoe = (tile: Tile): tile is Foe => (FOES as Tile[]).includes(tile);

/** What each of them takes on boards where he keeps his weapons. There he fights them in any order. */
export const WEAPONS: Record<Foe, Item[]> = { zombie: ['sword'], ghost: ['sword', 'shield'], vampire: ['sword', 'shield', 'garlic'] };

/** What goes on a board, with and without energy. Without it there is no food, and holes and more rocks narrow his choices instead. */
export interface Recipe { rocks: number; counts: Partial<Record<Tile, number>> }
export const WITH_ENERGY: Recipe = { rocks: 9, counts: { ham: 8, key: 3, lock: 3, sword: 4, shield: 4, monster: 4 } };
/** journeyMaps.ts makes these. */
export const NO_ENERGY: Recipe = {
  rocks: 12,
  counts: { shovel: 2, hole: 2, key: 3, lock: 3, sword: 1, shield: 1, garlic: 1, zombie: 1, ghost: 1, vampire: 1 },
};

/** Boards with food are the ones where he needs energy. */
export const usesEnergy = (tiles: Tile[]) => tiles.includes('ham');
/** With one sword, or none on a map from the editor, he keeps his weapons and picks his own fights. Boards from before 1.5 have several. */
export const keepsWeapons = (tiles: Tile[]) => !usesEnergy(tiles) && tiles.filter((t) => t === 'sword').length < 2;
/** With energy, one kind per board. */
export const MONSTERS = ['👹', '🐲', '👻', '🧟', '🧛', '🧌'];

export interface Journey {
  tiles: Tile[];
  /** The only way home, from the start tile to the castle. */
  solution: number[];
  /** What the plain monsters look like. */
  monster: string;
}

/** Energy is null on boards without it. `keeps` is whether he keeps his weapons. `beaten` counts the zombie, the ghost and the vampire. */
export interface Knight { energy: number | null; keeps: boolean; pack: Record<Item, boolean>; beaten: number }

/** Why he can't enter a tile. */
export type Refusal =
  | 'rock' | 'castle' | 'tired' | 'full' | 'noShovel' | 'noKey' | 'noSword' | 'noShield' | 'noGarlic' | 'unarmed' | 'tooStrong'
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
  noGarlic: "I can't fight a vampire without garlic!",
  unarmed: "I can't fight empty-handed!",
  tooStrong: "I'm not strong enough for that one yet.",
  'has-shovel': 'I can only carry one shovel.',
  'has-key': 'I can only carry one key.',
  'has-sword': 'I can only carry one sword.',
  'has-shield': 'I can only carry one shield.',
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

export const newKnight = (energy = true, keeps = false): Knight =>
  ({ energy: energy ? START_ENERGY : null, keeps, pack: { shovel: false, key: false, sword: false, shield: false, garlic: false }, beaten: 0 });
const newKnightFor = (tiles: Tile[]) => newKnight(usesEnergy(tiles), keepsWeapons(tiles));

/** The knight after stepping onto a tile, or why he can't. Doesn't know about the castle coming last. */
export function enter(k: Knight, tile: Tile): Knight | Refusal {
  if (tile === 'rock') return 'rock';
  if (k.energy !== null && k.energy < 1) return 'tired';
  const energy = k.energy === null ? null : k.energy - 1;
  const swap = (part: Partial<Knight['pack']>): Knight => ({ ...k, energy, pack: { ...k.pack, ...part } });
  switch (tile) {
    case 'ham':
      if (energy === null) return swap({});
      return energy + FOOD > MAX_ENERGY ? 'full' : { ...k, energy: energy + FOOD };
    case 'shovel': case 'key': case 'sword': case 'shield': case 'garlic':
      return k.pack[tile] ? `has-${tile}` : swap({ [tile]: true });
    case 'hole': return k.pack.shovel ? swap({ shovel: false }) : 'noShovel';
    case 'lock': return k.pack.key ? swap({ key: false }) : 'noKey';
    case 'zombie': case 'ghost': case 'vampire': {
      if (k.keeps) {
        const missing = WEAPONS[tile].filter((w) => !k.pack[w]);
        if (missing.length) return missing[0] === 'garlic' ? 'noGarlic' : missing[0] === 'shield' ? 'noShield' : tile === 'zombie' || k.pack.shield ? 'noSword' : 'unarmed';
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

export const openCount = (tiles: Tile[]) => tiles.filter((t) => t !== 'rock').length;

/** The knight after walking a path, which must be a legal one. */
export function walk(tiles: Tile[], path: number[]): Knight {
  let k = newKnightFor(tiles);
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
  const start = tiles.indexOf('start'), castle = tiles.indexOf('castle');
  const left = new Uint8Array(CELLS);
  tiles.forEach((t, i) => { left[i] = t === 'rock' || i === start ? 0 : 1; });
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
  go(start, openCount(tiles) - 1, newKnightFor(tiles));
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
  let k = newKnight();
  for (const i of between) {
    const fits = [...stock].flatMap(([tile, n]) => {
      const next = n > 0 ? enter(k, tile) : 'full';
      return typeof next === 'string' || next.energy! < 1 ? [] : [{ tile, n, next }];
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

/** Keys he can walk to from the start without crossing a hole, a lock or a monster. */
export function reachableKeys(tiles: Tile[]): number {
  const start = tiles.indexOf('start'), seen = new Set([start]), stack = [start];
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

/** A new board with energy and exactly one solution. */
export function makeJourney(rand: () => number = Math.random): Journey {
  const { rocks, counts } = WITH_ENERGY, all = Array.from({ length: CELLS }, (_, i) => i);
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

/** The board with nothing on it but rocks, the start and the castle. */
export const bare = (tiles: Tile[]): Tile[] => tiles.map((t) => (t === 'rock' || t === 'start' || t === 'castle' ? t : 'plain'));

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
