import { describe, expect, it } from 'vitest';
import { HIDDEN_SIZES, allLines, checkerboard, extendable, hideBonus, hiddenPoints, linesFor, makePuzzle } from './hidden';
import { seeded } from './rng';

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
        const p = makePuzzle(size, rand);
        expect(p.grid).toHaveLength(size.n * size.n);
        expect(p.grid.every((d) => d >= 1 && d <= 9)).toBe(true);
        const n = linesFor(p.grid, p.n, p.target).length;
        expect(n).toBeGreaterThanOrEqual(size.minLines);
        expect(n).toBeLessThanOrEqual(size.maxLines);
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
      const p = makePuzzle(HIDDEN_SIZES[k % HIDDEN_SIZES.length], rand);
      expect(linesFor(p.grid, p.n, p.target).some((l) => l.every((i) => p.shown[i]))).toBe(false);
    }
  });
  it('only lets a pick grow along a straight line', () => {
    expect([...extendable(4, [0, 5], [])!].sort((a, b) => a - b)).toEqual([0, 5, 10]);
    expect(extendable(4, [0, 5], [[0, 5, 10]])!.size).toBe(0);
    expect(extendable(4, [], [])).toBeNull();
  });
});

describe('Hidden Numbers points', () => {
  const pts = (found: number, total: number, mistakes: number, bonus = 0, n = 4) => hiddenPoints({ n, found, total, mistakes, bonus });
  it('gives the early-hide bonus in two steps, and none in the last 10 seconds', () => {
    expect(hideBonus(0, 120)).toBe(20);
    expect(hideBonus(60, 120)).toBe(20);
    expect(hideBonus(61, 120)).toBe(10);
    expect(hideBonus(110, 120)).toBe(0);
    expect(hideBonus(120, 120)).toBe(0);
  });
  it('scores by mistakes: 80 + bonus, 65, 50', () => {
    expect(pts(3, 3, 0, 20)).toBe(100);
    expect(pts(3, 3, 0, 0)).toBe(80);
    expect(pts(3, 3, 1, 20)).toBe(65);
    expect(pts(3, 3, 2, 20)).toBe(50);
  });
  it('scales by lines found when the round ends early', () => {
    expect(pts(1, 3, 3)).toBe(17);
    expect(pts(2, 3, 1)).toBe(43);
    expect(pts(0, 3, 3)).toBe(0);
  });
  it('multiplies bigger grids', () => {
    expect(pts(6, 6, 0, 20, 5)).toBe(170);
    expect(pts(7, 7, 0, 20, 6)).toBe(250);
  });
});
