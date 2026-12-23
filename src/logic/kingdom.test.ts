import { describe, expect, it } from 'vitest';
import { ANIMALS, CLOSE_STEPS, FAR_STEPS, GROUP_SIZES, MAX_MUSHROOMS, SCENERY_COUNT, SIZE, adjacent, boxedIn, makeKingdom, onEdge, remaining, sceneryOk, steps } from './kingdom';
import { seeded } from './rng';

const at = (r: number, c: number) => r * SIZE + c;

describe('scenery', () => {
  it('allows clumps of three but not four, counting corners', () => {
    expect(sceneryOk([at(2, 2), at(3, 3), at(3, 4)])).toBe(true);
    expect(sceneryOk([at(2, 2), at(3, 3), at(3, 4), at(4, 5)])).toBe(false);
  });
  it('allows nothing diagonal to scenery on the edge', () => {
    expect(sceneryOk([at(0, 1), at(1, 0)])).toBe(false);
    expect(sceneryOk([at(0, 3), at(1, 4)])).toBe(false);
    expect(sceneryOk([at(0, 3), at(1, 3), at(0, 5)])).toBe(true);
  });
});

describe('boxedIn', () => {
  const kinds = (cells: [number, string][]) => new Map(cells);
  it('needs other animals on both sides of one line', () => {
    expect(boxedIn(at(2, 2), kinds([[at(2, 2), 'a'], [at(1, 2), 'b'], [at(3, 2), 'c']]))).toBe(true);
    expect(boxedIn(at(2, 2), kinds([[at(2, 2), 'a'], [at(2, 1), 'b'], [at(2, 3), 'b']]))).toBe(true);
    expect(boxedIn(at(2, 2), kinds([[at(2, 2), 'a'], [at(1, 2), 'b'], [at(2, 3), 'b']]))).toBe(false);
    expect(boxedIn(at(2, 2), kinds([[at(2, 2), 'a'], [at(1, 2), 'a'], [at(3, 2), 'b']]))).toBe(false);
  });
  it('does not wrap around the edge', () => {
    expect(boxedIn(at(2, 0), kinds([[at(2, 0), 'a'], [at(1, 6), 'b'], [at(2, 1), 'b']]))).toBe(false);
  });
});

describe('makeKingdom', () => {
  for (const n of GROUP_SIZES) {
    it(`makes fair boards with groups of ${n}`, () => {
      const rand = seeded(`kingdom ${n}`);
      for (let k = 0; k < 300; k++) {
        const g = makeKingdom(n, rand);
        const rocks = [...g.scenery.keys()], animals = g.groups.flatMap((x) => x.cells);
        expect(rocks).toHaveLength(SCENERY_COUNT);
        expect(sceneryOk(rocks)).toBe(true);
        expect([...g.scenery.values()].filter((x) => x === 'mushroom').length).toBeLessThanOrEqual(MAX_MUSHROOMS);
        expect(new Set([...rocks, ...animals]).size).toBe(SCENERY_COUNT + 3 * n);
        expect(new Set(g.groups.map((x) => x.animal)).size).toBe(3);
        g.groups.forEach((x) => { expect(ANIMALS[x.animal]).toBeDefined(); expect(x.cells).toHaveLength(n); });
        // Two close groups, each one linked cluster, with the far group between them; no animal is boxed in by other kinds.
        expect(g.groups.map((x) => x.spread)).toEqual(['close', 'far', 'close']);
        g.groups.forEach((x) => x.cells.forEach((c, j) => {
          const before = x.cells.slice(0, j).map((b) => steps(b, c));
          if (j) expect(x.spread === 'close' ? Math.min(...before) <= CLOSE_STEPS : Math.min(...before) >= FAR_STEPS).toBe(true);
        }));
        const kindAt = new Map(g.groups.flatMap((x) => x.cells.map((c) => [c, x.animal] as const)));
        expect(animals.some((c) => boxedIn(c, kindAt))).toBe(false);
        // The lion walks edge to edge, one square at a time, around the scenery and never over the same square twice.
        expect(onEdge(g.path[0]) && onEdge(g.path[g.path.length - 1])).toBe(true);
        expect(new Set(g.path).size).toBe(g.path.length);
        g.path.forEach((i, s) => {
          expect(g.scenery.has(i)).toBe(false);
          if (s) expect(adjacent(i, g.path[s - 1])).toBe(true);
        });
        // It eats one of each kind, in path order, and walks over at least two animals it spares.
        expect(g.meals.map((m) => g.path.indexOf(m))).toEqual([...g.meals.map((m) => g.path.indexOf(m))].sort((a, b) => a - b));
        g.groups.forEach((x) => expect(x.cells.filter((i) => g.meals.includes(i))).toHaveLength(1));
        expect(g.path.filter((i) => animals.includes(i)).length).toBeGreaterThanOrEqual(5);
        expect(remaining(g)).toHaveLength(n - 1);
      }
    });
  }
});
