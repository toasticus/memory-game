import { describe, expect, it } from 'vitest';
import { HIDDEN_SIZES, allLines, checkerboard, extendable, hideBonus, hiddenPoints, linesFor, makePuzzle } from './hidden';
import { seeded } from './rng';
import type { HiddenCall } from '../model/types';

describe('Hidden Numbers grids', () => {
  it('counts every straight line of three', () => {
    expect(allLines(4)).toHaveLength(24);
    expect(allLines(5)).toHaveLength(48);
    expect(allLines(6)).toHaveLength(80);
  });
  it('makes grids whose target has the right number of lines', () => {
    const rand = seeded('hidden');
    HIDDEN_SIZES.forEach((size) => {
      for (let k = 0; k < 20; k++) {
        const p = makePuzzle(size, 2, rand);
        expect(new Set(p.targets).size).toBe(2);
        expect(p.grid).toHaveLength(size.n * size.n);
        expect(p.grid.every((d) => d >= 1 && d <= 9)).toBe(true);
        for (const t of p.targets) {
          const n = linesFor(p.grid, p.n, t).length;
          expect(n).toBeGreaterThanOrEqual(size.minLines);
          expect(n).toBeLessThanOrEqual(size.maxLines);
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
    for (let k = 0; k < 60; k++) {
      const p = makePuzzle(HIDDEN_SIZES[k % HIDDEN_SIZES.length], 1 + (k % 2), rand);
      for (const t of p.targets) expect(linesFor(p.grid, p.n, t).some((l) => l.every((i) => p.shown[i]))).toBe(false);
    }
  });
  it('only lets a pick grow along a straight line', () => {
    expect([...extendable(4, [0, 5], [])!].sort((a, b) => a - b)).toEqual([0, 5, 10]);
    expect(extendable(4, [0, 5], [[0, 5, 10]])!.size).toBe(0);
    expect(extendable(4, [], [])).toBeNull();
  });
});

describe('Hidden Numbers points', () => {
  type End = HiddenCall['end'];
  const call = (found: number, total: number, mistakes: number, end: End = found === total ? 'all' : 'done'): HiddenCall =>
    ({ target: 15, total, found, mistakes, end });
  const pts = (calls: HiddenCall[], bonus = 0, n = 4) => hiddenPoints({ n, calls, bonus });
  it('gives the early-hide bonus in two steps, and none in the last 10 seconds', () => {
    expect(hideBonus(0, 120)).toBe(20);
    expect(hideBonus(60, 120)).toBe(20);
    expect(hideBonus(61, 120)).toBe(10);
    expect(hideBonus(110, 120)).toBe(0);
    expect(hideBonus(120, 120)).toBe(0);
  });
  it('scores every line found by mistakes: 80, 65, 50, plus the bonus', () => {
    expect(pts([call(3, 3, 0)], 20)).toBe(100);
    expect(pts([call(3, 3, 0)])).toBe(80);
    expect(pts([call(3, 3, 1)], 20)).toBe(85);
    expect(pts([call(3, 3, 2)], 10)).toBe(60);
  });
  it('scores three mistakes and I\'m done alike: 50 times the share found, bonus only if a line was found', () => {
    expect(pts([call(1, 3, 3, 'mistakes')])).toBe(17);
    expect(pts([call(1, 3, 0, 'done')])).toBe(17);
    expect(pts([call(1, 3, 3, 'mistakes')], 20)).toBe(37);
    expect(pts([call(0, 3, 3, 'mistakes')], 20)).toBe(0);
  });
  it('averages a second call, and multiplies sizes and the second call', () => {
    expect(pts([call(3, 3, 0), call(0, 4, 3, 'mistakes')], 20)).toBe(75);
    expect(pts([call(6, 6, 0)], 20, 5)).toBe(170);
    expect(pts([call(7, 7, 0)], 20, 6)).toBe(250);
    expect(pts([call(7, 7, 0), call(6, 6, 0)], 20, 6)).toBe(313);
    expect(Number.isInteger(pts([call(2, 3, 1), call(1, 4, 2, 'done')], 10, 5))).toBe(true);
  });
});
