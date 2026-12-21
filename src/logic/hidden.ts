import type { HiddenCall, HiddenRoundStats } from '../model/types';

/**
 * Hidden Numbers 2.0: study a grid of digits, then find straight lines of three that add up to a target.
 * You pick the grid size on an intro screen. Three mistakes end the round.
 */

export interface HiddenSize {
  /** Grid is n × n. */
  n: number;
  /** Seconds to study the grid. */
  memorizeS: number;
  /** How many lines the target must have on this grid. */
  minLines: number;
  maxLines: number;
  mult: number;
}

export const HIDDEN_SIZES: HiddenSize[] = [
  { n: 4, memorizeS: 120, minLines: 3, maxLines: 4, mult: 1 },
  { n: 5, memorizeS: 150, minLines: 4, maxLines: 6, mult: 1.7 },
  { n: 6, memorizeS: 180, minLines: 6, maxLines: 8, mult: 2.5 },
];
export const sizeFor = (n: number) => HIDDEN_SIZES.find((s) => s.n === n) ?? HIDDEN_SIZES[0];

export const TARGET_MIN = 10;
export const TARGET_MAX = 20;
export const MAX_MISTAKES = 3;
/** The early-hide bonus stops, and the Hide button goes away, with this many seconds left. */
export const LAST_CALL_S = 10;

/** Points at ×1 (a 4×4). */
export const MAX_POINTS = 100;
export const BONUS_EARLY = 20;
export const BONUS_LATE = 10;
/** Every line, no mistakes, no bonus. */
export const CLEAN_POINTS = MAX_POINTS - BONUS_EARLY;
/** Two mistakes are capped at half the best possible score. */
export const TWO_MISTAKE_POINTS = MAX_POINTS / 2;
/** One mistake sits halfway between a clean round without bonus and two mistakes. */
export const ONE_MISTAKE_POINTS = (CLEAN_POINTS + TWO_MISTAKE_POINTS) / 2;

/** Bonus for hiding after `elapsedS` seconds: full in the first half, smaller until the last 10 seconds, then none. */
export function hideBonus(elapsedS: number, memorizeS: number): number {
  if (elapsedS <= memorizeS / 2) return BONUS_EARLY;
  if (memorizeS - elapsedS > LAST_CALL_S) return BONUS_LATE;
  return 0;
}

/** A second target on the same hidden grid (optional) multiplies the round's points. */
export const SECOND_CALL_MULT = 1.25;

/**
 * Line points for one target: with every line found, 80 / 65 / 50 for 0 / 1 / 2 mistakes. If the target ends early
 * (three mistakes, or I'm done, which counts the same), 50 times the share of lines found.
 */
export function callPoints(c: HiddenCall): number {
  if (c.end === 'all') return c.mistakes === 0 ? CLEAN_POINTS : c.mistakes === 1 ? ONE_MISTAKE_POINTS : TWO_MISTAKE_POINTS;
  return TWO_MISTAKE_POINTS * (c.found / c.total);
}

/**
 * Round points, always a whole number: the targets' line points (averaged with a second call), plus the hide bonus
 * if any line was found at all, times the grid's multiplier and the second-call multiplier.
 */
export function hiddenPoints(s: Pick<HiddenRoundStats, 'n' | 'calls' | 'bonus'>): number {
  const lines = s.calls.reduce((sum, c) => sum + callPoints(c), 0) / Math.max(1, s.calls.length);
  const bonus = s.calls.some((c) => c.found > 0) ? s.bonus : 0;
  const mult = sizeFor(s.n).mult * (s.calls.length > 1 ? SECOND_CALL_MULT : 1);
  return Math.round((lines + bonus) * mult);
}

/** Every straight run of three cells (across, down, both diagonals), as cell indexes in order. */
export function allLines(n: number): number[][] {
  const out: number[][] = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
        const cells = [0, 1, 2].map((i) => [r + i * dr, c + i * dc]);
        if (cells.every(([a, b]) => a >= 0 && b >= 0 && a < n && b < n)) out.push(cells.map(([a, b]) => a * n + b));
      }
    }
  }
  return out;
}

export const lineKey = (cells: number[]) => [...cells].sort((a, b) => a - b).join(',');

export function linesFor(grid: number[], n: number, target: number): number[][] {
  return allLines(n).filter((l) => l.reduce((s, i) => s + grid[i], 0) === target);
}

export interface Puzzle {
  n: number; grid: number[];
  /** One target, or two with the second call. */
  targets: number[];
  /** Tiles that stay visible after the grid is hidden: a checkerboard, so no two side-by-side tiles are both hidden. */
  shown: boolean[];
}

/** Checkerboard of visible tiles. Whether the top-left tile is visible is random, so it can't be learned. */
export function checkerboard(n: number, rand = Math.random): boolean[] {
  const parity = rand() < 0.5 ? 0 : 1;
  return Array.from({ length: n * n }, (_, i) => (Math.floor(i / n) + (i % n)) % 2 === parity);
}

/**
 * A random grid of digits 1–9, kept only when enough targets have the right number of lines.
 * Diagonal lines sit on one checkerboard colour, so a target is skipped if any of its lines is
 * made only of visible tiles: that line would be free.
 */
export function makePuzzle(size: HiddenSize, calls = 1, rand = Math.random): Puzzle {
  const { n } = size;
  const shown = checkerboard(n, rand);
  for (let tries = 0; tries < 5000; tries++) {
    const grid = Array.from({ length: n * n }, () => 1 + Math.floor(rand() * 9));
    const ok: number[] = [];
    for (let t = TARGET_MIN; t <= TARGET_MAX; t++) {
      const lines = linesFor(grid, n, t);
      const free = lines.some((l) => l.every((i) => shown[i]));
      if (!free && lines.length >= size.minLines && lines.length <= size.maxLines) ok.push(t);
    }
    if (ok.length < calls) continue;
    const targets: number[] = [];
    while (targets.length < calls) targets.push(ok.splice(Math.floor(rand() * ok.length), 1)[0]);
    return { n, grid, targets, shown };
  }
  throw new Error('Could not make a Hidden Numbers grid');
}

/** Can these picked cells still become an unfound line? Returns the cells that could extend the pick. */
export function extendable(n: number, picked: number[], found: number[][]): Set<number> | null {
  if (!picked.length) return null;
  const done = new Set(found.map(lineKey));
  const ok = new Set<number>();
  for (const l of allLines(n)) {
    if (done.has(lineKey(l))) continue;
    if (picked.every((i) => l.includes(i))) l.forEach((i) => ok.add(i));
  }
  return ok;
}
