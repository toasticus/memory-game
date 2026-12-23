import type { PipesRoundStats } from '../model/types';
import { shuffle } from './rng';

/**
 * Hidden Pipes: lay one pipe piece at a time on a square board that starts with one or two Ts. A piece must
 * join an open pipe next to it, and every side that touches a neighbour must match: pipe to pipe, blank to
 * blank. Pipes may run into the outer wall. Three mistakes end the round.
 */

export const MAX_MISTAKES = 3;
export const MISTAKE_COST = 25;

/** The sides a piece's pipes reach, as bits: 1 up, 2 right, 4 down, 8 left. 0 is an empty square. */
export type Shape = number;
export type Side = 0 | 1 | 2 | 3;
export const SIDES: Side[] = [0, 1, 2, 3];
export type Kind = 'straight' | 'corner' | 'tee' | 'plus';
export const KINDS: Record<Kind, Shape[]> = {
  straight: [5, 10], corner: [3, 6, 12, 9], tee: [7, 14, 13, 11], plus: [15],
};
/** Every shape, most open first: the search for a finished board succeeds sooner that way. */
const SHAPES: Shape[] = [...KINDS.plus, ...KINDS.tee, ...KINDS.corner, ...KINDS.straight];

/** Squares row by row from the top left. */
export type Board = Shape[];
/** Squares along one side of a board. */
export const sizeOf = (b: Board) => Math.sqrt(b.length);

export const isOpen = (s: Shape, side: Side) => (s & (1 << side)) !== 0;
export const kindOf = (s: Shape) => (Object.keys(KINDS) as Kind[]).find((k) => KINDS[k].includes(s))!;
/** A quarter turn clockwise. */
export const turn = (s: Shape): Shape => ((s << 1) | (s >> 3)) & 15;

/** The square next to i on that side of a size × size board, or null at the wall. */
export function beside(size: number, i: number, side: Side): number | null {
  const r = Math.floor(i / size), c = i % size;
  if (side === 0) return r > 0 ? i - size : null;
  if (side === 1) return c < size - 1 ? i + 1 : null;
  if (side === 2) return r < size - 1 ? i + size : null;
  return c > 0 ? i - 1 : null;
}

export type Placement =
  | { ok: true }
  /** 'apart': touches no piece. 'clash': the listed sides don't match. 'closed': the listed sides are blank to blank, so nothing joins. */
  | { ok: false; reason: 'apart' | 'clash' | 'closed'; sides: Side[] };

export function check(b: Board, i: number, s: Shape): Placement {
  const size = sizeOf(b);
  const touching = SIDES.filter((d) => { const n = beside(size, i, d); return n !== null && b[n] !== 0; });
  if (!touching.length) return { ok: false, reason: 'apart', sides: [] };
  const back = (d: Side) => isOpen(b[beside(size, i, d)!], ((d + 2) % 4) as Side);
  const clash = touching.filter((d) => back(d) !== isOpen(s, d));
  if (clash.length) return { ok: false, reason: 'clash', sides: clash };
  return touching.some((d) => isOpen(s, d)) ? { ok: true } : { ok: false, reason: 'closed', sides: touching };
}

/**
 * Whether the empty squares can still be filled so that all the pipes form one joined network (which is what
 * lets every remaining piece be laid next to an earlier one). Walks the squares in reading order, tracking for
 * each open pipe crossing the frontier which connected group it belongs to; dead ends are remembered.
 */
export function canFinish(b: Board): boolean {
  const size = sizeOf(b), cells = b.length;
  const dead = new Set<string>();
  // front[c] is the group of the pipe coming down into column c; front[size] is the one coming from the left.
  const go = (i: number, front: number[]): boolean => {
    if (i === cells) return true;
    const key = `${i}:${front.join('')}`;
    if (dead.has(key)) return false;
    const r = Math.floor(i / size), c = i % size;
    const up = r ? front[c] : 0, left = c ? front[size] : 0;
    for (const s of b[i] ? [b[i]] : SHAPES) {
      if (r && isOpen(s, 0) !== up > 0) continue;
      if (c && isOpen(s, 3) !== left > 0) continue;
      const mine = 9;
      const next = front.map((g) => (g && (g === up || g === left) ? mine : g));
      next[c] = r < size - 1 && isOpen(s, 2) ? mine : 0;
      next[size] = c < size - 1 && isOpen(s, 1) ? mine : 0;
      // A group with no open pipe left can never join the rest, unless this was the last square.
      if (i < cells - 1 && !next.includes(mine)) continue;
      const names = new Map<number, number>();
      if (go(i + 1, next.map((g) => {
        if (!g) return 0;
        if (!names.has(g)) names.set(g, names.size + 1);
        return names.get(g)!;
      }))) return true;
    }
    dead.add(key);
    return false;
  };
  return go(0, new Array(size + 1).fill(0));
}

const pickOne = <T>(xs: T[], rand: () => number): T => xs[Math.floor(rand() * xs.length)];

/**
 * An empty board with its starting Ts, each turned at random. One T goes in the middle (one of the four middle
 * squares on an even board). Two go near opposite corners, one square in from each wall, on a random diagonal.
 */
export function startBoard(level: PipesLevel, rand = Math.random): Board {
  const { size, starts } = level;
  const b: Board = new Array(size * size).fill(0);
  const at = (r: number, c: number) => r * size + c;
  const mid = [...new Set([Math.floor((size - 1) / 2), Math.ceil((size - 1) / 2)])];
  const far = size - 2;
  const cells = starts === 1
    ? [at(pickOne(mid, rand), pickOne(mid, rand))]
    : pickOne([[at(1, 1), at(far, far)], [at(1, far), at(far, 1)]], rand);
  for (const i of cells) b[i] = pickOne(KINDS.tee, rand);
  return b;
}

/** Every legal way to lay one of these shapes. */
export function placements(b: Board, shapes: Shape[]): { i: number; s: Shape }[] {
  const out: { i: number; s: Shape }[] = [];
  for (let i = 0; i < b.length; i++) if (!b[i]) for (const s of shapes) if (check(b, i, s).ok) out.push({ i, s });
  return out;
}

const lay = (b: Board, i: number, s: Shape): Board => b.map((x, j) => (j === i ? s : x));

/**
 * The next piece. It only deals a piece whose every legal placement leaves a board that can still be filled, so
 * a legal move never ruins the round. It prefers pieces that fit in two or more squares, and after a mistake it
 * avoids the piece that was just lost, unless nothing else is safe. With rotation on, a piece counts as all its turns.
 * Returns null only if no piece can lead to a full board, which doesn't happen in practice (see the tests).
 */
export function deal(b: Board, rotate: boolean, avoid: Shape | null = null, rand = Math.random): Shape | null {
  // Kinds come up in proportion to how many ways they turn, so the plus stays the rarest with rotation on too.
  const order = shuffle(SHAPES, rand);
  const groups = rotate ? [...new Set(order.map(kindOf))].map((k) => KINDS[k]) : order.map((s) => [s]);
  const pick = (g: Shape[]) => g[Math.floor(rand() * g.length)];
  let oneSquare: Shape[] | null = null, risky: Shape[] | null = null, lost: Shape[] | null = null;
  for (const g of groups) {
    const spots = placements(b, g);
    if (!spots.length) continue;
    const good = spots.filter(({ i, s }) => canFinish(lay(b, i, s))).length;
    if (good < spots.length) { if (good) risky ??= g; continue; }
    if (avoid !== null && g.includes(avoid)) { lost = g; continue; }
    if (new Set(spots.map((x) => x.i)).size > 1) return pick(g);
    oneSquare ??= g;
  }
  const g = oneSquare ?? lost ?? risky;
  return g && pick(g);
}

export interface PipesLevel {
  name: string;
  /** Seconds to lay each piece. */
  pieceS: number;
  /** Squares along one side of the board. */
  size: number;
  /** Ts on the board at the start. */
  starts: 1 | 2;
  /** How many of the latest pieces stay visible: a piece hides once this many more have been laid. */
  visible: number;
  mult: number;
}
/** The multipliers match Food Chain's: a perfect Hard round is a Mental Juggernaut, a perfect Very Hard one a Cosmic Genius. */
export const PIPE_LEVELS: PipesLevel[] = [
  { name: 'Easy', pieceS: 20, size: 5, starts: 1, visible: 4, mult: 1 },
  { name: 'Medium', pieceS: 12, size: 5, starts: 1, visible: 3, mult: 1.25 },
  { name: 'Hard', pieceS: 8, size: 6, starts: 1, visible: 2, mult: 1.5 },
  { name: 'Very Hard', pieceS: 8, size: 6, starts: 2, visible: 1, mult: 1.8 },
];
/** Pieces the player lays: every square but the ones that start with a T. */
export const piecesFor = (l: PipesLevel) => l.size * l.size - l.starts;

/**
 * The squares that hide when a piece lands. `laid` lists squares in the order they were filled, the newest last;
 * the starting Ts are its first entry, together, as if laid just before the first piece.
 */
export const hidesNow = (laid: number[][], visible: number): number[] => laid[laid.length - 1 - visible] ?? [];

/** Whether the pieces stayed visible all round, which makes it practice. */
export const neverHid = (s: PipesRoundStats) => s.hideMs === null || s.visible === null;

/** What a round ended by the third mistake could reach at most: just under this, since at least one square is still empty. */
export const FAILED_MAX = 50;

/**
 * A filled board is worth 100, minus 25 per mistake. A round ended by the third mistake is worth up to half of
 * that, by the share of pieces laid. Both are multiplied by the level. A round whose pieces never hid is practice
 * and earns nothing.
 */
export function pipesPoints(s: PipesRoundStats): number {
  if (neverHid(s)) return 0;
  const base = s.end === 'cleared' ? 100 - MISTAKE_COST * s.mistakes : (FAILED_MAX * s.placed) / s.total;
  return Math.round(base * PIPE_LEVELS[s.level].mult);
}
