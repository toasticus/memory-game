import { describe, expect, it } from 'vitest';
import { ANIMALS, FAR_STEPS, KINGDOM_LEVELS, MAX_MUSHROOMS, SCENERY_COUNT, SECTION_ROOM, SIZE, answerCount, adjacent, boxedIn, kingdomPoints, makeKingdom, nearMiss, onEdge, remaining, sceneryOk, shared, steps, showsKind } from './kingdom';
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
  for (const [level, { name, groups, groupSize: n, onBorder, maxShared }] of KINGDOM_LEVELS.entries()) {
    it(`makes fair boards on ${name}`, () => {
      const rand = seeded(`kingdom ${name}`);
      for (let k = 0; k < 300; k++) {
        const g = makeKingdom(level, rand);
        const rocks = [...g.scenery.keys()], animals = g.groups.flatMap((x) => x.cells);
        expect(rocks).toHaveLength(SCENERY_COUNT);
        expect(sceneryOk(rocks)).toBe(true);
        expect([...g.scenery.values()].filter((x) => x === 'mushroom').length).toBeLessThanOrEqual(MAX_MUSHROOMS);
        expect(new Set([...rocks, ...animals]).size).toBe(SCENERY_COUNT + groups * n);
        expect(new Set(g.groups.map((x) => x.animal)).size).toBe(groups);
        g.groups.forEach((x) => { expect(ANIMALS[x.animal]).toBeDefined(); expect(x.cells).toHaveLength(n); });
        // The second group is spread out, and the others each stay in a section; no animal is boxed in by other kinds.
        expect(g.groups.map((x) => x.spread)).toEqual(['close', 'far', 'close', 'close'].slice(0, groups));
        const far = g.groups[1].cells;
        far.forEach((a, i) => far.slice(0, i).forEach((b) => expect(steps(a, b)).toBeGreaterThanOrEqual(FAR_STEPS)));
        g.groups.forEach((x, i) => {
          if (i === 1) { expect(x.section).toBeNull(); return; }
          const section = x.section!;
          const rows = new Set(section.map((c) => Math.floor(c / SIZE))).size, cols = new Set(section.map((c) => c % SIZE)).size;
          expect(['4x4', '3x5', '5x3']).toContain(`${rows}x${cols}`);
          expect(section).toHaveLength(rows * cols);
          expect(shared(x.cells, section)).toBe(n);
          // Room is left for the animals placed so far: the far group, then the close ones in order.
          const there = [...rocks, ...far, ...g.groups.slice(0, i + 1).flatMap((y) => y.cells)];
          expect(section.filter((c) => !there.includes(c)).length).toBeGreaterThanOrEqual(SECTION_ROOM);
          if (onBorder.includes(i)) expect(section.some(onEdge)).toBe(true);
        });
        expect(shared(g.groups[0].section!, g.groups[2].section!)).toBeLessThanOrEqual(maxShared);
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
        expect(g.path.filter((i) => animals.includes(i)).length).toBeGreaterThanOrEqual(groups + 2);
        expect(remaining(g)).toHaveLength(n - 1);
      }
    });
  }
});

describe('sections', () => {
  it('are 4 by 4 half the time', () => {
    const rand = seeded('shapes');
    const sizes = Array.from({ length: 2000 }, () => makeKingdom(1, rand).groups[0].section!.length);
    expect(sizes.filter((x) => x === 16).length / sizes.length).toBeCloseTo(0.5, 1);
  });
});

describe('scoring', () => {
  it('asks for the animals left of one kind and every meal', () => expect([0, 1, 2, 3].map(answerCount)).toEqual([5, 6, 7, 7]));
  const points = (level: number, animalsMissed: number, mealsMissed = 0, mealsNear = 0) => {
    const { groups, groupSize } = KINGDOM_LEVELS[level];
    return kingdomPoints({ level, animalsRight: groupSize - 1 - animalsMissed, mealsRight: groups - mealsMissed, mealsNear });
  };
  it("tops out at Food Chain's scores", () => {
    expect([0, 1, 2, 3].map((l) => points(l, 0))).toEqual([100, 125, 150, 180]);
  });
  it('loses an answer and the bonus for one mistake, and half an answer less for a near miss', () => {
    expect([0, 1, 2, 3].map((l) => points(l, 1))).toEqual([57, 78, 100, 120]);
    expect([0, 1, 2, 3].map((l) => points(l, 0, 1, 0))).toEqual([57, 78, 100, 120]);
    expect([0, 1, 2, 3].map((l) => points(l, 0, 1, 1))).toEqual([64, 86, 108, 130]);
  });
  it('gives nothing for nothing', () => expect(points(1, 3, 3)).toBe(0));
  it('gives no near miss beside a meal that was found', () => {
    const meals = [at(3, 3), at(0, 0), at(6, 6)];
    expect(nearMiss(at(4, 3), meals, [at(4, 3), at(3, 3)])).toBeNull();
    // Two wrong answers may point at the same missed one.
    expect([at(4, 3), at(2, 3)].map((c) => nearMiss(c, meals, [at(4, 3), at(2, 3)]))).toEqual(['up', 'down']);
  });
  it('points a near miss at the meal beside it, never at a diagonal one', () => {
    const meals = [at(3, 3), at(0, 0), at(6, 6)];
    expect([at(4, 3), at(2, 3), at(3, 4), at(3, 2)].map((c) => nearMiss(c, meals, [c]))).toEqual(['up', 'down', 'left', 'right']);
    expect(nearMiss(at(2, 2), meals, [])).toBeNull();
    expect(nearMiss(at(3, 5), meals, [])).toBeNull();
    expect(nearMiss(at(3, 3), meals, [])).toBeNull();
    // Beside two meals, it points at the one not found.
    expect(nearMiss(at(3, 3), [at(3, 2), at(3, 4)], [at(3, 2), at(3, 3)])).toBe('right');
  });
});

describe('phase panel', () => {
  /** The groups shown at each stage: every group in turn, the lion, then the two questions. */
  const panel = (level: number) => {
    const groups = Array.from({ length: KINGDOM_LEVELS[level].groups }, (_, k) => k);
    return [...groups, groups.length, groups.length + 1, groups.length + 2]
      .map((stage) => groups.map((k) => (showsKind(level, k, stage) ? 'x' : '-')).join(''));
  };

  it('shows less of the groups at each harder level', () => {
    expect(panel(0)).toEqual(['xxx', 'xxx', 'xxx', 'xxx', 'xxx', 'xxx']);
    expect(panel(1)).toEqual(['x--', 'xx-', 'xxx', 'xxx', '---', '---']);
    expect(panel(2)).toEqual(['x--', 'xx-', 'xxx', '---', '---', '---']);
    expect(panel(3)).toEqual(['x---', '-x--', '--x-', '---x', '----', '----', '----']);
  });
});
