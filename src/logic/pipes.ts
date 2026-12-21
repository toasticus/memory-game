import type { PipesRoundStats } from '../model/types';
import { shuffle } from './rng';

/**
 * Hidden Pipes: lay one pipe piece at a time on a 5×5 board that starts with a T in the middle. A piece must
 * join an open pipe next to it, and every side that touches a neighbour must match: pipe to pipe, blank to
 * blank. Pipes may run into the outer wall. Three mistakes end the round.
 */

export const SIZE = 5;
export const CELLS = SIZE * SIZE;
export const CENTER = (CELLS - 1) / 2;
/** Pieces the player lays; the T in the middle is already there. */
export const PIECES = CELLS - 1;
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

export const isOpen = (s: Shape, side: Side) => (s & (1 << side)) !== 0;
export const kindOf = (s: Shape) => (Object.keys(KINDS) as Kind[]).find((k) => KINDS[k].includes(s))!;
/** A quarter turn clockwise. */
export const turn = (s: Shape): Shape => ((s << 1) | (s >> 3)) & 15;

/** The square next to i on that side, or null at the wall. */
export function beside(i: number, side: Side): number | null {
  const r = Math.floor(i / SIZE), c = i % SIZE;
  if (side === 0) return r > 0 ? i - SIZE : null;
  if (side === 1) return c < SIZE - 1 ? i + 1 : null;
  if (side === 2) return r < SIZE - 1 ? i + SIZE : null;
  return c > 0 ? i - 1 : null;
}

export type Placement =
  | { ok: true }
  /** 'apart': touches no piece. 'clash': the listed sides don't match. 'closed': the listed sides are blank to blank, so nothing joins. */
  | { ok: false; reason: 'apart' | 'clash' | 'closed'; sides: Side[] };

export function check(b: Board, i: number, s: Shape): Placement {
  const touching = SIDES.filter((d) => { const n = beside(i, d); return n !== null && b[n] !== 0; });
  if (!touching.length) return { ok: false, reason: 'apart', sides: [] };
  const back = (d: Side) => isOpen(b[beside(i, d)!], ((d + 2) % 4) as Side);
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
  const dead = new Set<string>();
  // front[c] is the group of the pipe coming down into column c; front[SIZE] is the one coming from the left.
  const go = (i: number, front: number[]): boolean => {
    if (i === CELLS) return true;
    const key = `${i}:${front.join('')}`;
    if (dead.has(key)) return false;
    const r = Math.floor(i / SIZE), c = i % SIZE;
    const up = r ? front[c] : 0, left = c ? front[SIZE] : 0;
    for (const s of b[i] ? [b[i]] : SHAPES) {
      if (r && isOpen(s, 0) !== up > 0) continue;
      if (c && isOpen(s, 3) !== left > 0) continue;
      const mine = 9;
      const next = front.map((g) => (g && (g === up || g === left) ? mine : g));
      next[c] = r < SIZE - 1 && isOpen(s, 2) ? mine : 0;
      next[SIZE] = c < SIZE - 1 && isOpen(s, 1) ? mine : 0;
      // A group with no open pipe left can never join the rest, unless this was the last square.
      if (i < CELLS - 1 && !next.includes(mine)) continue;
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
  return go(0, new Array(SIZE + 1).fill(0));
}

export function startBoard(rand = Math.random): Board {
  const b: Board = new Array(CELLS).fill(0);
  b[CENTER] = KINDS.tee[Math.floor(rand() * KINDS.tee.length)];
  return b;
}

/** Every legal way to lay one of these shapes. */
export function placements(b: Board, shapes: Shape[]): { i: number; s: Shape }[] {
  const out: { i: number; s: Shape }[] = [];
  for (let i = 0; i < CELLS; i++) if (!b[i]) for (const s of shapes) if (check(b, i, s).ok) out.push({ i, s });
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

export interface PipesLevel { name: string; pieceS: number; mult: number }
export const PIPE_LEVELS: PipesLevel[] = [
  { name: 'Easy', pieceS: 20, mult: 1 },
  { name: 'Medium', pieceS: 12, mult: 1.3 },
  { name: 'Hard', pieceS: 8, mult: 1.6 },
];

/** What a round ended by the third mistake could reach at most: just under this, since at least one square is still empty. */
export const FAILED_MAX = 50;

/**
 * A filled board is worth 100, minus 25 per mistake. A round ended by the third mistake is worth up to half of
 * that, by the share of pieces laid. Both are multiplied by the level.
 */
export function pipesPoints(s: PipesRoundStats): number {
  const base = s.end === 'cleared' ? 100 - MISTAKE_COST * s.mistakes : (FAILED_MAX * s.placed) / s.total;
  return Math.round(base * PIPE_LEVELS[s.level].mult);
}
