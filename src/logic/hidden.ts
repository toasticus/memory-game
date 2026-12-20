import type { CallResult, HiddenRoundStats } from '../model/types';

/** Hidden Numbers: study a grid of digits, then find straight lines of three that add up to a target. */

export interface HiddenLevel {
  /** Grid is n × n. */
  n: number;
  /** Seconds to study the grid. Never shrinks as levels rise (Zack: the size jump is hard enough). */
  memorizeS: number;
  /** Targets per round on the same hidden grid: the second is the "second call". */
  calls: number;
  /** How many lines a target must have on this grid. */
  minLines: number;
  maxLines: number;
  mult: number;
}

export const HIDDEN_LEVELS: HiddenLevel[] = [
  { n: 4, memorizeS: 60, calls: 1, minLines: 3, maxLines: 4, mult: 1 },
  { n: 4, memorizeS: 60, calls: 2, minLines: 3, maxLines: 4, mult: 1.25 },
  { n: 5, memorizeS: 90, calls: 2, minLines: 4, maxLines: 6, mult: 1.7 },
  { n: 6, memorizeS: 120, calls: 2, minLines: 6, maxLines: 8, mult: 2.5 },
];

export const TARGET_MIN = 10;
export const TARGET_MAX = 20;
export const LINE_POINTS = 80;
export const WRONG_COST = 10;
export const HIDE_BONUS = 20;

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
  n: number; grid: number[]; targets: number[];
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
export function makePuzzle(level: HiddenLevel, rand = Math.random): Puzzle {
  const { n } = level;
  const shown = checkerboard(n, rand);
  for (let tries = 0; tries < 5000; tries++) {
    const grid = Array.from({ length: n * n }, () => 1 + Math.floor(rand() * 9));
    const ok: number[] = [];
    for (let t = TARGET_MIN; t <= TARGET_MAX; t++) {
      const lines = linesFor(grid, n, t);
      const free = lines.some((l) => l.every((i) => shown[i]));
      if (!free && lines.length >= level.minLines && lines.length <= level.maxLines) ok.push(t);
    }
    if (ok.length < level.calls) continue;
    const targets: number[] = [];
    while (targets.length < level.calls) {
      const t = ok.splice(Math.floor(rand() * ok.length), 1)[0];
      targets.push(t);
    }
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

/** Share of all lines found, across the round's targets. */
export function accuracy(calls: CallResult[]): number {
  return calls.reduce((s, c) => s + c.found / c.total, 0) / Math.max(1, calls.length);
}

/**
 * Per target: up to 80 for lines found, minus 10 per wrong line, never below zero.
 * The round averages its targets, adds up to 20 for hiding early (scaled by the share found),
 * then multiplies by the level. A perfect quick level-1 round is about 100.
 */
export function hiddenPoints(s: HiddenRoundStats): number {
  const lvl = HIDDEN_LEVELS[s.level];
  const base = s.calls.reduce((sum, c) => sum + Math.max(0, LINE_POINTS * c.found / c.total - WRONG_COST * c.wrong), 0)
    / Math.max(1, s.calls.length);
  const bonus = HIDE_BONUS * (s.unusedS / s.memorizeS) * accuracy(s.calls);
  return Math.round((base + bonus) * lvl.mult);
}

/** Every line found and at most one wrong line in the whole round. */
export function isClean(s: HiddenRoundStats): boolean {
  return s.calls.every((c) => c.found === c.total) && s.calls.reduce((n, c) => n + c.wrong, 0) <= 1;
}

/** Up a level after two clean rounds in a row; down one after a round under half. Replays history in order. */
export function currentLevel(history: HiddenRoundStats[]): number {
  let level = 0, streak = 0;
  for (const r of history) {
    if (accuracy(r.calls) < 0.5) { level = Math.max(0, level - 1); streak = 0; }
    else if (isClean(r)) {
      streak++;
      if (streak >= 2) { level = Math.min(HIDDEN_LEVELS.length - 1, level + 1); streak = 0; }
    } else streak = 0;
  }
  return level;
}
