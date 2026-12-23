import { describe, expect, it } from 'vitest';
import {
  CELLS, LINES, MONSTERS, NO_ENERGY, WITH_ENERGY, countSolutions, enter, legalPath, makeJourney, neighbors, newKnight, tryStep, usesEnergy, walk,
  type Knight, type Tile,
} from './journey';
import { seeded } from './rng';

const knight = (energy: number | null, ...items: (keyof Knight['pack'])[]): Knight => {
  const k = newKnight();
  items.forEach((i) => { k.pack[i] = true; });
  return { ...k, energy };
};

describe('enter', () => {
  it('lets him eat only what fits after the step', () => {
    expect(enter(knight(3), 'ham')).toMatchObject({ energy: 8 });
    expect(enter(knight(4), 'ham')).toBe('full');
  });
  it('needs energy for every step, even onto food', () => {
    expect(enter(knight(1), 'ham')).toMatchObject({ energy: 6 });
    expect(enter(knight(0), 'ham')).toBe('tired');
  });
  it('carries one of each item and uses it up', () => {
    expect(enter(knight(5, 'key'), 'key')).toBe('has-key');
    expect(enter(knight(5), 'lock')).toBe('noKey');
    expect(enter(knight(5, 'key', 'sword'), 'lock')).toEqual(knight(4, 'sword'));
  });
  it('needs a shovel for each hole', () => {
    expect(enter(knight(null), 'hole')).toBe('noShovel');
    expect(enter(knight(null, 'shovel', 'key'), 'hole')).toEqual(knight(null, 'key'));
    expect(enter(knight(null, 'shovel'), 'shovel')).toBe('has-shovel');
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
  const open = tiles.filter((t) => t !== 'rock').length, seen = new Set<number>();
  const go = (at: number, k: Knight): number => {
    seen.add(at);
    let found = seen.size === open ? 1 : 0;
    for (const to of neighbors(at)) {
      if (seen.has(to) || (tiles[to] === 'castle' && seen.size < open - 1)) continue;
      const next = enter(k, tiles[to]);
      if (typeof next !== 'string') found += go(to, next);
    }
    seen.delete(at);
    return found;
  };
  return go(tiles.indexOf('start'), newKnight(usesEnergy(tiles)));
}

describe.each([['with energy', WITH_ENERGY, 0], ['without energy', NO_ENERGY, null]] as const)('makeJourney %s', (name, recipe, energyLeft) => {
  it('makes boards with one solution that uses up everything', () => {
    const rand = seeded(`journey ${name}`);
    for (let n = 0; n < 60; n++) {
      const { tiles, solution, monster } = makeJourney(recipe, rand);
      expect(tiles.filter((t) => t === 'rock')).toHaveLength(recipe.rocks);
      for (const [tile, count] of Object.entries(recipe.counts)) expect(tiles.filter((t) => t === tile)).toHaveLength(count);
      expect(new Set(solution).size).toBe(CELLS - recipe.rocks);
      expect(legalPath(tiles, solution)).toBe(true);
      expect(tiles[solution[solution.length - 1]]).toBe('castle');
      expect(walk(tiles, solution)).toEqual(knight(energyLeft));
      expect(MONSTERS).toContain(monster);
    }
  });
  it('agrees with a plain search of every path', () => {
    const rand = seeded(`brute ${name}`);
    for (let n = 0; n < 8; n++) expect(bruteForce(makeJourney(recipe, rand).tiles)).toBe(1);
  });
});

describe('countSolutions', () => {
  it('counts by hand on a tiny board', () => {
    // A 2 × 3 block of plain tiles: one way round to the tile below the start, none to the far end of its row.
    const bare = Array<Tile>(CELLS).fill('rock');
    [0, 1, 2, 8, 9, 10].forEach((i) => { bare[i] = 'plain'; });
    expect(countSolutions(Object.assign([...bare], { 0: 'start', 8: 'castle' }), 9)).toBe(1);
    expect(countSolutions(Object.assign([...bare], { 0: 'start', 2: 'castle' }), 9)).toBe(0);
  });
  it('matches the plain search on boards with changed tiles', () => {
    const rand = seeded('mixed');
    const seen = new Set<number>();
    for (let n = 0; n < 80; n++) {
      const tiles = [...makeJourney(WITH_ENERGY, rand).tiles];
      // Swapping two tiles usually leaves no way home; clearing the keys and locks can open up several.
      const spots = tiles.flatMap((t, i) => (t === 'rock' || t === 'start' || t === 'castle' ? [] : [i]));
      const a = spots[Math.floor(rand() * spots.length)], b = spots[Math.floor(rand() * spots.length)];
      if (n % 2) [tiles[a], tiles[b]] = [tiles[b], tiles[a]];
      else spots.filter((i) => tiles[i] === 'lock' || tiles[i] === 'key').forEach((i) => { tiles[i] = 'plain'; });
      const count = bruteForce(tiles);
      seen.add(Math.min(count, 2));
      expect(countSolutions(tiles, 1000)).toBe(count);
    }
    expect([...seen].sort()).toEqual([0, 1, 2]);
  });
});

describe('tryStep', () => {
  const { tiles, solution } = makeJourney(WITH_ENERGY, seeded('steps'));
  it('ignores tiles that are not beside him or are on his path', () => {
    expect(tryStep(tiles, solution.slice(0, 3), solution[1])).toBeNull();
    expect(tryStep(tiles, solution.slice(0, 1), solution[2])).toBeNull();
  });
  it('keeps the castle for last', () => {
    const board = Array<Tile>(CELLS).fill('rock');
    Object.assign(board, { 0: 'start', 1: 'castle', 8: 'plain', 9: 'plain' });
    expect(tryStep(board, [0], 1)).toBe('castle');
    expect(tryStep(board, [0, 8, 9], 1)).toBe('ok');
    expect(tryStep(board, [0, 8], 16)).toBe('rock');
  });
  it('has a line for every refusal', () => {
    for (const line of Object.values(LINES)) expect(line).toMatch(/^I.*[.!]$/);
  });
});
