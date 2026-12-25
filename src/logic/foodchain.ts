import type { FoodChainRoundStats } from '../model/types';

/**
 * Food Chain: drop tiles from a queue into six columns. Every animal must land next to something it
 * eats (directly below, or directly left or right at the same height). Bears need two such tiles.
 * Plants land anywhere, except anywhere above a snail in the snail's own column.
 * A wrong drop is a mistake and the third ends the round. Placed tiles hide once enough newer ones are down.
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
  name: string;
  /** Seconds to place each tile, or null for no limit. */
  tileS: number | null;
  /** How many of each tile the 24-tile queue holds. */
  tiles: Record<Tile, number>;
  /** How many of the newest tiles stay visible: a tile hides once this many more have been placed. */
  visible: number;
  mult: number;
}

/** The multipliers match Hidden Pipes': a perfect Hard round is a Mental Juggernaut, a perfect Very Hard one a Cosmic Genius. */
export const FC_LEVELS: FoodChainLevel[] = [
  { name: 'Easy', tileS: null, tiles: { bear: 3, snail: 0, plant: 7, fish: 7, duck: 7 }, visible: 4, mult: 1 },
  { name: 'Medium', tileS: 10, tiles: { bear: 3, snail: 0, plant: 7, fish: 7, duck: 7 }, visible: 3, mult: 1.25 },
  { name: 'Hard', tileS: 6, tiles: { bear: 4, snail: 1, plant: 6, fish: 6, duck: 7 }, visible: 2, mult: 1.5 },
  { name: 'Very Hard', tileS: 4, tiles: { bear: 4, snail: 2, plant: 6, fish: 5, duck: 7 }, visible: 1, mult: 1.8 },
];

export interface FcPuzzle { base: Tile[]; queue: Tile[] }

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

const shuffle = <T>(a: T[], rand: () => number): T[] => {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};

/** The queue is dealt from six piles of four, which spreads every kind of tile evenly through the round. */
export const PILES = 6;
const PILE_SIZE = QUEUE_LEN / PILES;
/** Bears go into the piles first, then snails, then the rest, each kind spread as evenly as the piles allow. */
const PILE_ORDER: Tile[] = ['bear', 'snail', 'plant', 'fish', 'duck'];
/** The tiles the rule passes may swap around freely. */
const PLAIN = new Set<Tile>(['plant', 'fish', 'duck']);

/** Whether the tile at i may be dealt after the tiles before it: bear waits, the second snail waits for a plant. */
function dealtOk(q: Tile[], i: number): boolean {
  if (q[i] === 'bear') return bearAllowed(q.slice(0, i));
  if (q[i] === 'snail') { const before = q.slice(0, i); return !before.includes('snail') || before.includes('plant'); }
  return true;
}
/** Whether the tile at i ends a run longer than MAX_RUN. */
const longRun = (q: Tile[], i: number) => i >= MAX_RUN && q.slice(i - MAX_RUN, i).every((t) => t === q[i]);

/** Every queue rule: bear waits and pairs, the second snail after a plant, and no long runs. */
export function queueOk(q: Tile[]): boolean {
  return q.every((_, i) => dealtOk(q, i) && !longRun(q, i));
}

const swap = (q: Tile[], i: number, j: number) => { [q[i], q[j]] = [q[j], q[i]]; };

/**
 * Deal the level's tiles into six piles of four, bears first, then snails, then plants, fish and ducks, each into
 * a random pile holding the fewest of that kind so far. Shuffle each pile and stack them. Then move any bear or
 * snail that came too early back, swapping it with the next plant, fish or duck, and break up runs of three by
 * swapping plants, fish and ducks among themselves. Null when the rules can't all be met (rare).
 */
export function pileQueue(level: FoodChainLevel, rand = Math.random): Tile[] | null {
  const piles: Tile[][] = Array.from({ length: PILES }, () => []);
  for (const t of PILE_ORDER) for (let k = 0; k < level.tiles[t]; k++) {
    const open = piles.filter((p) => p.length < PILE_SIZE);
    const count = (p: Tile[]) => p.filter((x) => x === t).length;
    const least = Math.min(...open.map(count));
    const pick = open.filter((p) => count(p) === least);
    pick[Math.floor(rand() * pick.length)].push(t);
  }
  const q = piles.flatMap((p) => shuffle(p, rand));
  for (let i = 0; i < q.length; i++) {
    for (let guard = 0; !dealtOk(q, i); guard++) {
      const j = q.findIndex((t, k) => k > i && PLAIN.has(t));
      if (j < 0 || guard > q.length) return null;
      swap(q, i, j);
    }
  }
  for (let i = 0; i < q.length; i++) {
    if (!longRun(q, i)) continue;
    const others = q.map((_, k) => k).filter((k) => PLAIN.has(q[k]) && q[k] !== q[i]).sort((a, b) => Math.abs(a - i) - Math.abs(b - i));
    const j = others.find((k) => { swap(q, i, k); const ok = queueOk(q); swap(q, i, k); return ok; })
      ?? others.find((k) => { swap(q, i, k); const ok = [i, i + 1, i + 2, k, k + 1, k + 2].every((n) => n >= q.length || !longRun(q, n)); swap(q, i, k); return ok; });
    if (j === undefined) return null;
    swap(q, i, j);
  }
  return queueOk(q) ? q : null;
}

/** How many neighbouring columns differ in height by exactly one tile. */
const steps = (b: Board) => b.slice(1).filter((col, c) => Math.abs(col.length - b[c].length) === 1).length;

/**
 * The basic human strategy: a legal column that leaves the most one-tile steps between neighbouring columns
 * (a random one among ties), which gives later animals, bears above all, food beside them. Null when none is legal.
 */
export function stairMove(b: Board, t: Tile, rand = Math.random): number | null {
  let best: number[] = [], bestSteps = -1;
  for (const c of legal(b, t)) {
    const s = steps(drop(b, c, t));
    if (s > bestSteps) { bestSteps = s; best = [c]; } else if (s === bestSteps) best.push(c);
  }
  return best.length ? best[Math.floor(rand() * best.length)] : null;
}

/**
 * Play the queue the stairstep way. Where a tile would have nowhere to go, swap it with the nearest later tile of
 * another kind that fits now, as long as the queue still keeps every rule. Usually moves a tile or two. Null when
 * no such swap exists; otherwise the repaired queue, which that player has just won.
 */
export function repairQueue(base: Tile[], queue: Tile[], rand = Math.random): Tile[] | null {
  const q = queue.slice();
  let b = startBoard(base);
  for (let i = 0; i < q.length; i++) {
    if (!legal(b, q[i]).length) {
      let j = i + 1;
      for (; j < q.length; j++) {
        if (q[j] === q[i] || !legal(b, q[j]).length) continue;
        swap(q, i, j);
        if (queueOk(q)) break;
        swap(q, i, j);
      }
      if (j === q.length) return null;
    }
    b = drop(b, stairMove(b, q[i], rand)!, q[i]);
  }
  return q;
}

/** A round: the level's tiles dealt from piles, then repaired so the stairstep player can finish it. */
export function makeFcPuzzle(level: FoodChainLevel, rand = Math.random, tries = 500): FcPuzzle {
  for (let k = 0; k < tries; k++) {
    const base = randomBase(rand);
    const piled = pileQueue(level, rand);
    const queue = piled && repairQueue(base, piled, rand);
    if (queue) return { base, queue };
  }
  throw new Error('Could not make a Food Chain round');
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

/** Whether some order of drops places the whole queue with no mistakes. */
export const winnable = (base: Tile[], queue: Tile[]) => makeSolver(queue, Infinity)(startBoard(base), 0);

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

/** The third mistake ends the round. */
export const MAX_MISTAKES = 3;
/** What each mistake costs a cleared round. */
export const MISTAKE_COST = 25;
/** A round lost to three mistakes earns up to this, for the share of tiles placed. */
export const FAILED_MAX = 50;

/**
 * Clearing the queue scores 100, less 25 per mistake (100, 75, 50). A round that ends early scores 50 times the
 * share of tiles placed, so nearly finishing is worth nearly as much as clearing with two mistakes. Times the level.
 * A round whose tiles never hid is practice and earns nothing.
 */
export function fcPoints(s: FoodChainRoundStats): number {
  if (s.hideMs === null || s.visible === null) return 0;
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

/** The tiles that hide now that `laid` holds every placement so far, newest last: the one `visible` places back. */
export const hidesNow = <T>(laid: T[], visible: number): T | undefined => laid[laid.length - 1 - visible];

/* ---------- Unlimited Chain ---------- */

/**
 * Rows are full from the bottom up, and a full row with another full row above it drops off. So every full row
 * but the top one goes, and everything above moves down that many rows.
 */
export function clearRows(b: Board): { board: Board; gone: number } {
  let full = 0;
  while (full < ROWS && b.every((col) => col.length > full)) full++;
  const gone = Math.max(0, full - 1);
  return gone ? { board: b.map((col) => col.slice(gone)), gone } : { board: b, gone: 0 };
}

/** The per-tile limit holds for one normal round's worth of tiles, then shrinks to a third by three rounds' worth. */
export const RAMP_FROM = QUEUE_LEN;
export const RAMP_TO = 3 * QUEUE_LEN;
/** Level 1 has no timer until the ramp starts, then this one. */
export const UNTIMED_RAMP_S: [number, number] = [20, 5];

export function unlimitedTileMs(level: number, placed: number): number | null {
  const s = FC_LEVELS[level].tileS;
  if (placed < RAMP_FROM && s === null) return null;
  const [from, to] = s === null ? UNTIMED_RAMP_S : [s, s / 3];
  const f = Math.min(1, Math.max(0, (placed - RAMP_FROM) / (RAMP_TO - RAMP_FROM)));
  return Math.round((from - (from - to) * f) * 1000);
}

/** Every Unlimited round ends on three mistakes: 50 for each normal round's worth of tiles, times the level. */
export function unlimitedPoints(level: number, placed: number): number {
  return Math.round(((FAILED_MAX * placed) / QUEUE_LEN) * FC_LEVELS[level].mult);
}

/** How often a snail is dealt while the board has room for one more. */
const SNAIL_CHANCE = 0.15;

const snailsIn = (b: Board) => b.reduce((n, col) => n + col.filter((t) => t === 'snail').length, 0);

/** Whether some tile type could go somewhere on this board. */
export const anyFits = (b: Board) => (['plant', ...COMMON, 'snail'] as Tile[]).some((t) => legal(b, t).length > 0);

/**
 * Deal the tile after `current` (null when dealing the first one). It must fit somewhere wherever the player puts
 * `current` legally. The level's snail count caps the snails on the board, the bear waits and the two-bears rule
 * apply, and no more than two of a kind come in a row unless nothing else fits. Only when nothing at all fits
 * (every open column has a snail in it) is a plant dealt anyway: placing it is a mistake, and it gives the board
 * new food.
 */
export function dealUnlimited(b: Board, current: Tile | null, q: Tile[], level: number, rand = Math.random): Tile {
  const after: Board[] = [];
  if (current) for (const c of legal(b, current)) after.push(clearRows(drop(b, c, current)).board);
  if (!after.length) after.push(b);
  const fitsAfter = (t: Tile) => after.every((bb) => legal(bb, t).length > 0);
  const fitsNow = (t: Tile) => after.some((bb) => legal(bb, t).length > 0);
  const room = snailsIn(b) + (current === 'snail' ? 1 : 0) < FC_LEVELS[level].tiles.snail;
  if (room && !tooMany(q, 'snail') && fitsAfter('snail') && rand() < SNAIL_CHANCE) return 'snail';
  const pick = (ts: Tile[]) => ts[Math.floor(rand() * ts.length)];
  const tiers: ((t: Tile) => boolean)[] = [
    (t) => (t !== 'bear' || bearAllowed(q)) && !tooMany(q, t) && fitsAfter(t),
    (t) => (t !== 'bear' || bearAllowed(q)) && fitsAfter(t),
    fitsAfter,
    fitsNow,
  ];
  for (const ok of tiers) {
    const ts = COMMON.filter(ok);
    if (ts.length) return pick(ts);
  }
  return room && fitsNow('snail') ? 'snail' : 'plant';
}
