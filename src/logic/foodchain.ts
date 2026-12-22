import type { FoodChainRoundStats } from '../model/types';

/**
 * Food Chain: drop tiles from a queue into six columns. Every animal must land next to something it
 * eats (directly below, or directly left or right at the same height). Bears need two such tiles.
 * Plants land anywhere, except anywhere above a snail in the snail's own column.
 * One rule-breaking drop ends the round. The first version hides nothing.
 */

export type Tile = 'bear' | 'duck' | 'fish' | 'plant' | 'snail';
export const COLS = 6;
export const ROWS = 6;
/** The bottom row is preset and the queue fills the four rows above it; the top row stays spare. */
export const QUEUE_LEN = COLS * (ROWS - 2);
/** The queue never deals the same tile more than this many times in a row. */
export const MAX_RUN = 2;

export const EMOJI: Record<Tile, string> = { bear: '🐻', duck: '🦆', fish: '🐟', plant: '🌿', snail: '🐌' };
export const EATS: Record<Tile, Tile[]> = {
  bear: ['duck', 'fish'], duck: ['fish', 'plant', 'snail'], fish: ['plant'], plant: [], snail: ['plant'],
};
/** How many neighbours an animal must be able to eat where it lands. */
export const NEEDS: Record<Tile, number> = { bear: 2, duck: 1, fish: 1, plant: 0, snail: 1 };
const COMMON: Tile[] = ['bear', 'duck', 'fish', 'plant'];

/** Columns, each listed bottom first. */
export type Board = Tile[][];
export interface Spot { c: number; r: number }
export type FailReason = 'no-food' | 'snail';
export type Placement =
  | { ok: true; row: number; food: Spot[] }
  | { ok: false; row: number; reason: FailReason | 'full' };

export function check(b: Board, c: number, t: Tile): Placement {
  const col = b[c];
  const row = col.length;
  if (row >= ROWS) return { ok: false, row, reason: 'full' };
  if (t === 'plant') return col.includes('snail') ? { ok: false, row, reason: 'snail' } : { ok: true, row, food: [] };
  const food = neighbours(b, c).filter((s) => EATS[t].includes(b[s.c][s.r]));
  return food.length >= NEEDS[t] ? { ok: true, row, food } : { ok: false, row, reason: 'no-food' };
}

/** The tiles a drop at column c would touch: below, then left and right at the same height. */
export function neighbours(b: Board, c: number): Spot[] {
  const row = b[c].length;
  const out: Spot[] = [];
  if (row > 0) out.push({ c, r: row - 1 });
  for (const cc of [c - 1, c + 1]) if (cc >= 0 && cc < COLS && b[cc].length > row) out.push({ c: cc, r: row });
  return out;
}

const legal = (b: Board, t: Tile) => b.map((_, c) => c).filter((c) => check(b, c, t).ok);
const drop = (b: Board, c: number, t: Tile): Board => b.map((col, i) => (i === c ? [...col, t] : col));

export interface FoodChainLevel {
  /** Seconds to place each tile, or null for no limit. */
  tileS: number | null;
  snails: [number, number];
  /** Turns where a legal-looking column leaves the rest of the queue unwinnable. */
  minTraps: number;
  mult: number;
}

export const FC_LEVELS: FoodChainLevel[] = [
  { tileS: null, snails: [0, 0], minTraps: 2, mult: 1 },
  { tileS: 10, snails: [0, 0], minTraps: 2, mult: 1.25 },
  { tileS: 6, snails: [1, 1], minTraps: 3, mult: 1.7 },
  { tileS: 4, snails: [2, 2], minTraps: 3, mult: 2.5 },
];

export interface FcPuzzle { base: Tile[]; queue: Tile[]; traps: number }

const BASE: Tile[] = ['plant', 'plant', 'fish', 'fish', 'duck', 'duck'];

/** Two each of plants, fish and ducks, shuffled. */
export function randomBase(rand = Math.random): Tile[] {
  const row = BASE.slice();
  for (let i = row.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [row[i], row[j]] = [row[j], row[i]]; }
  return row;
}

/** True when dealing t now would make a run longer than MAX_RUN. */
const tooMany = (q: Tile[], t: Tile) => q.length >= MAX_RUN && q.slice(-MAX_RUN).every((x) => x === t);

/** Fish and ducks dealt before the first bear, and in total before the second. */
export const BEAR_PREY_NEEDED = [2, 3];

/**
 * Whether the queue may deal a bear next: the first two bears wait until enough fish and ducks have been dealt,
 * and two bears in a row need at least two ducks among the three tiles before the pair.
 */
export function bearAllowed(q: Tile[]): boolean {
  const bears = q.filter((t) => t === 'bear').length;
  const prey = q.filter((t) => t === 'fish' || t === 'duck').length;
  if (bears < BEAR_PREY_NEEDED.length && prey < BEAR_PREY_NEEDED[bears]) return false;
  if (q[q.length - 1] === 'bear' && q.slice(-4, -1).filter((t) => t === 'duck').length < 2) return false;
  return true;
}

export const startBoard = (base: Tile[]): Board => base.map((t) => [t]);

/** A queue built by playing a random legal game, so a winning order always exists. */
export function randomQueue(base: Tile[], level: FoodChainLevel, rand = Math.random): Tile[] | null {
  const [lo, hi] = level.snails;
  const snails = lo + Math.floor(rand() * (hi - lo + 1));
  let b = startBoard(base);
  const q: Tile[] = [];
  let snailsLeft = snails;
  for (let i = 0; i < QUEUE_LEN; i++) {
    const left = QUEUE_LEN - i;
    let t: Tile | undefined;
    // A second snail waits for a plant; bears wait for enough fish and ducks, and come in pairs only after ducks.
    const snailOk = snailsLeft === snails || q.includes('plant');
    if (snailsLeft > 0 && snailOk && !tooMany(q, 'snail') && legal(b, 'snail').length && rand() < (2 * snailsLeft) / left) t = 'snail';
    if (!t) {
      const types = COMMON.filter((x) => (x !== 'bear' || bearAllowed(q)) && !tooMany(q, x) && legal(b, x).length);
      if (!types.length) return null;
      t = types[Math.floor(rand() * types.length)];
    }
    const cols = legal(b, t);
    b = drop(b, cols[Math.floor(rand() * cols.length)], t);
    q.push(t);
    if (t === 'snail') snailsLeft--;
  }
  return snailsLeft === 0 ? q : null;
}

/** How many tile types could go in each column's next spot: what a simple player tries to keep high. */
function flexibility(b: Board): number {
  let n = 0;
  for (let c = 0; c < COLS; c++) for (const t of COMMON) if (check(b, c, t).ok) n++;
  return n;
}

/** The simple strategy: keep the most options open, prefer shorter columns. Doesn't read the queue. */
export function simpleMove(b: Board, t: Tile): number | null {
  let best: number | null = null, bestScore = -Infinity;
  for (const c of legal(b, t)) {
    const score = flexibility(drop(b, c, t)) - 0.3 * b[c].length;
    if (score > bestScore) { bestScore = score; best = c; }
  }
  return best;
}

const key = (b: Board) => b.map((col) => col.map((t) => t[0]).join('')).join('|');

/** Exact search with a node budget. Past the budget it answers "winnable", which can only undercount traps. */
function makeSolver(queue: Tile[], budget: number) {
  const memo = new Map<string, boolean>();
  let nodes = 0;
  const solve = (b: Board, i: number): boolean => {
    if (i === queue.length) return true;
    const k = i + ':' + key(b);
    const hit = memo.get(k);
    if (hit !== undefined) return hit;
    if (++nodes > budget) return true;
    let ok = false;
    for (const c of legal(b, queue[i])) if (solve(drop(b, c, queue[i]), i + 1)) { ok = true; break; }
    memo.set(k, ok);
    return ok;
  };
  return solve;
}

/** Plays the simple strategy and counts the turns where some legal column would lose the round. */
export function analyse(base: Tile[], queue: Tile[], budget = 60000): { simpleWins: boolean; traps: number } {
  let b = startBoard(base);
  for (const t of queue) {
    const c = simpleMove(b, t);
    if (c === null) return { simpleWins: false, traps: 0 };
    b = drop(b, c, t);
  }
  const solve = makeSolver(queue, budget);
  b = startBoard(base);
  let traps = 0;
  queue.forEach((t, i) => {
    if (legal(b, t).some((c) => !solve(drop(b, c, t), i + 1))) traps++;
    b = drop(b, simpleMove(b, t)!, t);
  });
  return { simpleWins: true, traps };
}

/** A round the simple strategy can win and that has enough traps; the best found if time runs short. */
export function makeFcPuzzle(level: FoodChainLevel, rand = Math.random, tries = 300): FcPuzzle {
  let best: FcPuzzle | null = null;
  for (let k = 0; k < tries; k++) {
    const base = randomBase(rand);
    const queue = randomQueue(base, level, rand);
    if (!queue) continue;
    const a = analyse(base, queue);
    if (!a.simpleWins) continue;
    const p = { base, queue, traps: a.traps };
    if (a.traps >= level.minTraps) return p;
    if (!best || p.traps > best.traps) best = p;
  }
  if (best) return best;
  throw new Error('Could not make a Food Chain round');
}

/** The third mistake ends the round. */
export const MAX_MISTAKES = 3;
/** What each mistake costs a cleared round. */
export const MISTAKE_COST = 25;
/** A round lost to three mistakes earns up to this, for the share of tiles placed. */
export const FAILED_MAX = 50;

/**
 * Clearing the queue scores 100, less 25 per mistake (100, 75, 50). A round that ends early scores 50 times the
 * share of tiles placed, so nearly finishing is worth nearly as much as clearing with two mistakes. Times the level.
 */
export function fcPoints(s: FoodChainRoundStats): number {
  const base = s.end === 'cleared' ? 100 - MISTAKE_COST * (s.mistakes ?? 0) : (FAILED_MAX * s.placed) / s.total;
  return Math.round(Math.max(0, base) * FC_LEVELS[s.level].mult);
}

/**
 * The level to offer next. Each round starts from the level it was played at (the player can pick one on the
 * intro screen); two clean rounds in a row at a level (queue finished, at most one mistake) move up one, and a
 * round that places under half moves down one.
 */
export function currentFcLevel(history: FoodChainRoundStats[]): number {
  let level = 0, streak = 0, prev = -1;
  for (const r of history) {
    if (r.level !== prev) streak = 0;
    prev = level = r.level;
    if (r.placed < r.total / 2) { level = Math.max(0, level - 1); streak = 0; }
    else if (r.end === 'cleared' && (r.mistakes ?? 0) <= 1) {
      if (++streak >= 2) { level = Math.min(FC_LEVELS.length - 1, level + 1); streak = 0; }
    } else streak = 0;
  }
  return level;
}

/** Hide-delay choices on the intro screen, in milliseconds; null never hides. */
export const HIDE_CHOICES: (number | null)[] = [1000, 2000, 3000, 5000, null];
export const DEFAULT_HIDE_MS = 2000;
