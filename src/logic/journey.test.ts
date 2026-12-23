import { describe, expect, it } from 'vitest';
import {
  CELLS, COUNTS, LINES, MONSTERS, ROCKS, countSolutions, enter, legalPath, makeJourney, neighbors, newKnight, tryStep, walk,
  type Knight, type Tile,
} from './journey';
import { seeded } from './rng';

const knight = (energy: number, ...items: (keyof Knight['pack'])[]): Knight => {
  const k = newKnight();
  items.forEach((i) => { k.pack[i] = true; });
  return { ...k, energy };
};

describe('enter', () => {
  it('lets him eat only what fits after the step', () => {
    expect(enter(knight(5), 'ham')).toMatchObject({ energy: 10 });
    expect(enter(knight(6), 'ham')).toBe('full');
    expect(enter(knight(7), 'croissant')).toMatchObject({ energy: 10 });
    expect(enter(knight(8), 'croissant')).toBe('full');
  });
  it('needs energy for every step, even onto food', () => {
    expect(enter(knight(1), 'croissant')).toMatchObject({ energy: 4 });
    expect(enter(knight(0), 'croissant')).toBe('tired');
  });
  it('carries one of each item and uses it up', () => {
    expect(enter(knight(5, 'shovel'), 'shovel')).toBe('has-shovel');
    expect(enter(knight(5), 'hole')).toBe('noShovel');
    expect(enter(knight(5, 'shovel', 'key'), 'hole')).toEqual(knight(4, 'key'));
    expect(enter(knight(5), 'lock')).toBe('noKey');
    expect(enter(knight(5, 'key'), 'lock')).toEqual(knight(4));
  });
  it('needs both a sword and a shield to fight', () => {
    expect(enter(knight(5), 'monster')).toBe('unarmed');
    expect(enter(knight(5, 'sword'), 'monster')).toBe('noShield');
    expect(enter(knight(5, 'shield'), 'monster')).toBe('noSword');
    expect(enter(knight(5, 'sword', 'shield'), 'monster')).toEqual(knight(4));
  });
});

/** Every way home by the rules alone, without the solver's shortcuts. */
function bruteForce(tiles: Tile[]): number {
  const open = tiles.filter((t) => t !== 'rock').length;
  const go = (path: number[]): number => (path.length === open ? 1
    : neighbors(path[path.length - 1]).reduce((n, to) => n + (tryStep(tiles, path, to) === 'ok' ? go([...path, to]) : 0), 0));
  return go([tiles.indexOf('start')]);
}

describe('makeJourney', () => {
  it('makes boards with one solution that ends with one energy and an empty pack', () => {
    const rand = seeded('journey');
    for (let n = 0; n < 200; n++) {
      const { tiles, solution, monster } = makeJourney(rand);
      expect(tiles.filter((t) => t === 'rock')).toHaveLength(ROCKS);
      for (const [tile, count] of Object.entries(COUNTS)) expect(tiles.filter((t) => t === tile)).toHaveLength(count);
      expect(new Set(solution).size).toBe(CELLS - ROCKS);
      expect(legalPath(tiles, solution)).toBe(true);
      expect(tiles[solution[solution.length - 1]]).toBe('castle');
      expect(walk(tiles, solution)).toEqual(knight(1));
      expect(MONSTERS).toContain(monster);
    }
  });
  it('agrees with a plain search of every path', () => {
    const rand = seeded('brute');
    for (let n = 0; n < 25; n++) expect(bruteForce(makeJourney(rand).tiles)).toBe(1);
  });
});

describe('countSolutions', () => {
  it('counts by hand on a tiny board', () => {
    // A 2 × 3 block of plain tiles: one way round to the tile below the start, none to the far end of its row.
    const bare = Array<Tile>(CELLS).fill('rock');
    [0, 1, 2, 7, 8, 9].forEach((i) => { bare[i] = 'plain'; });
    expect(countSolutions(Object.assign([...bare], { 0: 'start', 7: 'castle' }), 9)).toBe(1);
    expect(countSolutions(Object.assign([...bare], { 0: 'start', 2: 'castle' }), 9)).toBe(0);
  });
  it('matches the plain search on boards with their items shuffled', () => {
    const rand = seeded('mixed');
    const seen = new Set<number>();
    for (let n = 0; n < 300; n++) {
      const tiles = [...makeJourney(rand).tiles];
      // Swapping two tiles can leave no way home, or several.
      const spots = tiles.flatMap((t, i) => (t === 'rock' || t === 'start' || t === 'castle' ? [] : [i]));
      const a = spots[Math.floor(rand() * spots.length)], b = spots[Math.floor(rand() * spots.length)];
      [tiles[a], tiles[b]] = [tiles[b], tiles[a]];
      const count = bruteForce(tiles);
      seen.add(Math.min(count, 2));
      expect(countSolutions(tiles, 1000)).toBe(count);
    }
    expect([...seen].sort()).toEqual([0, 1, 2]);
  });
});

describe('tryStep', () => {
  const { tiles, solution } = makeJourney(seeded('steps'));
  it('ignores tiles that are not beside him or are on his path', () => {
    expect(tryStep(tiles, solution.slice(0, 3), solution[1])).toBeNull();
    expect(tryStep(tiles, solution.slice(0, 1), solution[2])).toBeNull();
  });
  it('keeps the castle for last', () => {
    const board = Array<Tile>(CELLS).fill('rock');
    Object.assign(board, { 0: 'start', 1: 'castle', 7: 'plain', 8: 'plain' });
    expect(tryStep(board, [0], 1)).toBe('castle');
    expect(tryStep(board, [0, 7, 8], 1)).toBe('ok');
    expect(tryStep(board, [0, 7], 14)).toBe('rock');
  });
  it('has a line for every refusal', () => {
    for (const line of Object.values(LINES)) expect(line).toMatch(/^I.*[.!]$/);
  });
});
