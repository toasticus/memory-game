import { describe, expect, it } from 'vitest';
import { HIDDEN_LEVELS, allLines, checkerboard, currentLevel, extendable, hiddenPoints, linesFor, makePuzzle } from './hidden';
import { seeded } from './rng';
import type { HiddenRoundStats } from '../model/types';

describe('Hidden Numbers grids', () => {
  it('counts every straight line of three', () => {
    expect(allLines(4)).toHaveLength(24);
    expect(allLines(5)).toHaveLength(48);
    expect(allLines(6)).toHaveLength(80);
  });
  it('makes grids whose targets have the right number of lines', () => {
    const rand = seeded('hidden');
    HIDDEN_LEVELS.forEach((lvl) => {
      for (let k = 0; k < 20; k++) {
        const p = makePuzzle(lvl, rand);
        expect(p.grid).toHaveLength(lvl.n * lvl.n);
        expect(p.grid.every((d) => d >= 1 && d <= 9)).toBe(true);
        expect(new Set(p.targets).size).toBe(lvl.calls);
        for (const t of p.targets) {
          const n = linesFor(p.grid, p.n, t).length;
          expect(n).toBeGreaterThanOrEqual(lvl.minLines);
          expect(n).toBeLessThanOrEqual(lvl.maxLines);
        }
      }
    });
  });
  it('keeps a checkerboard of tiles visible, with a random corner', () => {
    const rand = seeded('checker');
    const corners = new Set<boolean>();
    for (let k = 0; k < 20; k++) {
      const s = checkerboard(5, rand);
      corners.add(s[0]);
      for (let i = 0; i < 25; i++) {
        if (i % 5 < 4) expect(s[i]).not.toBe(s[i + 1]);
        if (i < 20) expect(s[i]).not.toBe(s[i + 5]);
      }
    }
    expect(corners).toEqual(new Set([true, false]));
  });
  it('never makes a target line out of visible tiles only', () => {
    const rand = seeded('free');
    for (let k = 0; k < 50; k++) {
      const p = makePuzzle(HIDDEN_LEVELS[k % HIDDEN_LEVELS.length], rand);
      for (const t of p.targets) expect(linesFor(p.grid, p.n, t).some((l) => l.every((i) => p.shown[i]))).toBe(false);
    }
  });
  it('only lets a pick grow along a straight line', () => {
    // 4×4: cells 0 and 5 lie on the main diagonal, whose only line of three ends at 10.
    expect([...extendable(4, [0, 5], [])!].sort((a, b) => a - b)).toEqual([0, 5, 10]);
    // ...unless that line is already found.
    expect(extendable(4, [0, 5], [[0, 5, 10]])!.size).toBe(0);
    expect(extendable(4, [], [])).toBeNull();
  });
});

const round = (level: number, found: number, total: number, wrong = 0, unusedS = 0): HiddenRoundStats =>
  ({ level, unusedS, memorizeS: HIDDEN_LEVELS[level].memorizeS, calls: [{ target: 15, total, found, wrong }] });

describe('Hidden Numbers points and levels', () => {
  it('scores a perfect quick level-1 round near 100', () => {
    expect(hiddenPoints(round(0, 4, 4, 0, 60))).toBe(100);
    expect(hiddenPoints(round(0, 4, 4, 0, 30))).toBe(90);
    expect(hiddenPoints(round(0, 4, 4, 0, 0))).toBe(80);
    expect(hiddenPoints(round(0, 2, 4, 1, 0))).toBe(30);
    expect(hiddenPoints(round(0, 0, 4, 3, 30))).toBe(0);
  });
  it('moves up after two clean rounds and down after a poor one', () => {
    expect(currentLevel([])).toBe(0);
    expect(currentLevel([round(0, 4, 4), round(0, 4, 4, 1)])).toBe(1);
    expect(currentLevel([round(0, 4, 4), round(0, 3, 4), round(0, 4, 4)])).toBe(0);
    expect(currentLevel([round(0, 4, 4), round(0, 4, 4), round(1, 1, 4)])).toBe(0);
    expect(currentLevel(Array(20).fill(round(0, 4, 4)))).toBe(HIDDEN_LEVELS.length - 1);
  });
});
