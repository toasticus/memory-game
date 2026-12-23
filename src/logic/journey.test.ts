import { describe, expect, it } from 'vitest';
import {
  CELLS, FOES, LINES, RECIPE, SIZE,
  bare, countSolutions, enter, isDoorway, isFoe, keepsWeapons, legalPath, neighbors, newKnight, reachableKeys, tryStep, usesEnergy, walk,
  type Item, type Knight, type Tile,
} from './journey';
import { EMPTY_BLOCK, EMPTY_TURNS, FIGHT_GAP, FIRST_FIGHT, FOE_SPACE, HOME_GAP, NEAR_KEYS, emptyBlock, emptyTurns, fightOrder, makeMap } from './journeyMaps';
import { seeded } from './rng';

const knight = (energy: number | null, ...items: Item[]): Knight => {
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
  it('keeps his weapons and fights in any order on boards with garlic', () => {
    const keeper = (...items: Item[]): Knight => ({ ...knight(null, ...items), keeps: true });
    expect(enter(keeper('sword'), 'zombie')).toEqual({ ...keeper('sword'), beaten: 1 });
    expect(enter(keeper('shield', 'garlic'), 'zombie')).toBe('noSword');
    expect(enter(keeper(), 'ghost')).toBe('unarmed');
    expect(enter(keeper('sword', 'garlic'), 'ghost')).toBe('noShield');
    expect(enter(keeper('sword', 'shield'), 'ghost')).toEqual({ ...keeper('sword', 'shield'), beaten: 1 });
    expect(enter(keeper('sword', 'shield'), 'vampire')).toBe('noGarlic');
    expect(enter(keeper('sword', 'shield', 'garlic'), 'vampire')).toEqual({ ...keeper('sword', 'shield', 'garlic'), beaten: 1 });
  });
  it('fights the zombie, then the ghost, then the vampire on boards from 1.4', () => {
    let k = knight(null);
    for (const [n, foe] of FOES.entries()) {
      for (const later of FOES.filter((f) => f !== foe)) expect(enter({ ...k, pack: { ...k.pack, sword: true, shield: true } }, later)).toBe('tooStrong');
      expect(enter(k, foe)).toBe('unarmed');
      k = enter({ ...k, pack: { ...k.pack, sword: true, shield: true } }, foe) as Knight;
      expect(k).toEqual({ ...knight(null), beaten: n + 1 });
    }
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
  return go(tiles.indexOf('start'), newKnight(usesEnergy(tiles), keepsWeapons(tiles)));
}

describe('a board with energy from before 1.6', () => {
  const kinds: Record<string, Tile> = { '.': 'plain', '#': 'rock', S: 'start', C: 'castle', h: 'ham', k: 'key', l: 'lock', d: 'sword', p: 'shield', M: 'monster' };
  const tiles = 'C##.p..#MdpS.h.d.lh##.k.MhkM...h..dp..h#..#.k.l.h.#hM...pd..l#h.'.split('').map((c) => kinds[c]);
  const solution = [11, 3, 4, 12, 13, 5, 6, 14, 15, 23, 31, 30, 22, 21, 29, 28, 36, 37, 38, 46, 47, 55, 63, 62, 54, 53, 45, 44, 43, 51, 52, 60, 59, 58, 57, 56, 48, 49, 41, 40, 32, 24, 25, 33, 34, 35, 27, 26, 18, 10, 9, 17, 16, 8, 0];
  it('can still be finished in one way', () => {
    expect(legalPath(tiles, solution)).toBe(true);
    expect(walk(tiles, solution)).toEqual(knight(0));
    expect(countSolutions(tiles)).toBe(1);
  });
});

describe('new boards', () => {
  const rand = seeded('journey');
  const boards = Array.from({ length: 60 }, () => makeMap(rand));
  it('have everything on them and one solution', () => {
    for (const { tiles, solution } of boards) {
      expect(tiles.filter((t) => t === 'rock')).toHaveLength(RECIPE.rocks);
      for (const [tile, count] of Object.entries(RECIPE.counts)) expect(tiles.filter((t) => t === tile)).toHaveLength(count);
      expect(new Set(solution).size).toBe(CELLS - RECIPE.rocks);
      expect(legalPath(tiles, solution)).toBe(true);
      expect(tiles[solution[solution.length - 1]]).toBe('castle');
      expect(walk(tiles, solution)).toEqual({ ...knight(null, 'sword', 'shield', 'garlic'), keeps: true, beaten: FOES.length });
      expect(countSolutions(tiles)).toBe(1);
    }
  });
  it('agree with a plain search of every path', () => {
    for (const { tiles } of boards.slice(0, 8)) expect(bruteForce(tiles)).toBe(1);
  });
});

describe('the layout of new boards', () => {
  const rand = seeded('doors');
  const boards = Array.from({ length: 60 }, () => makeMap(rand));
  const steps = (a: number, b: number) => Math.abs(Math.floor(a / SIZE) - Math.floor(b / SIZE)) + Math.abs((a % SIZE) - (b % SIZE));
  it('start beside the castle', () => {
    for (const { tiles } of boards) expect(neighbors(tiles.indexOf('start'))).toContain(tiles.indexOf('castle'));
  });
  it('put every lock in a doorway, and no key right beside one', () => {
    for (const { tiles } of boards) {
      tiles.forEach((t, i) => {
        if (t !== 'lock') return;
        expect(isDoorway(i, (x) => tiles[x] === 'rock')).toBe(true);
        expect(neighbors(i).map((x) => tiles[x])).not.toContain('key');
      });
    }
  });
  it('have a lock before each monster', () => {
    for (const { tiles, solution } of boards) {
      let locks = 0, monsters = 0;
      for (const i of solution) {
        if (tiles[i] === 'lock') locks++;
        if (isFoe(tiles[i])) expect(++monsters).toBeLessThanOrEqual(locks);
      }
    }
  });
  it('spread the fights out, on the way and on the board', () => {
    for (const { tiles, solution } of boards) {
      const [a, b, c] = solution.flatMap((i, n) => (isFoe(tiles[i]) ? [n] : []));
      expect(a).toBeLessThanOrEqual(FIRST_FIGHT);
      expect(Math.min(b - a, c - b)).toBeGreaterThanOrEqual(FIGHT_GAP);
      expect(solution.length - 1 - c).toBeGreaterThanOrEqual(HOME_GAP);
      const [x, y, z] = [a, b, c].map((n) => solution[n]);
      expect(Math.min(steps(x, y), steps(y, z), steps(x, z))).toBeGreaterThanOrEqual(FOE_SPACE);
    }
  });
  it('have no big empty areas', () => {
    for (const { tiles, solution } of boards) {
      const isEmpty = (i: number) => tiles[i] === 'plain';
      expect(emptyBlock(isEmpty)).toBeLessThanOrEqual(EMPTY_BLOCK);
      expect(emptyTurns(isEmpty, solution)).toBeLessThanOrEqual(EMPTY_TURNS);
    }
  });
  it('have keys within reach and are not given away by the rocks', () => {
    for (const { tiles } of boards) {
      expect(reachableKeys(tiles)).toBeGreaterThanOrEqual(NEAR_KEYS);
      expect(countSolutions(bare(tiles))).toBeGreaterThan(1);
    }
  });
});

describe('fightOrder', () => {
  it('has the vampire last on 80% of boards, and the ghost second on 80% of those', () => {
    const rand = seeded('order'), many = 20_000;
    const orders = Array.from({ length: many }, () => fightOrder(rand));
    const [zombie, ghost, vampire] = [11, 12, 13];
    const last = orders.filter((o) => o[2] === vampire);
    expect(orders.every((o) => [...o].sort().join() === [zombie, ghost, vampire].join())).toBe(true);
    expect(last.length / many).toBeCloseTo(0.8, 1);
    expect(last.filter((o) => o[1] === ghost).length / last.length).toBeCloseTo(0.8, 1);
  });
});

describe('empty areas', () => {
  it('are measured as blocks at least 2 wide and high', () => {
    const empty = new Set([0, 1, 2, 3, 4, 5, 6, 7, 16, 17, 18, 24, 25, 26, 33]);
    expect(emptyBlock((i) => empty.has(i))).toBe(6);
    expect(emptyBlock((i) => i < SIZE)).toBe(0);
  });
  it('count turns in a row', () => {
    const zigzag = [0, 8, 9, 1, 2, 10, 11];
    expect(emptyTurns(() => true, zigzag)).toBe(5);
    expect(emptyTurns((i) => i !== 9, zigzag)).toBe(3);
  });
});

describe('isDoorway', () => {
  const at = (row: number, col: number) => row * 8 + col;
  const door = (i: number, ...rocks: number[]) => isDoorway(i, (x) => rocks.includes(x));
  it('needs rocks on opposite sides', () => {
    expect(door(at(3, 3), at(2, 3), at(4, 3))).toBe(true);
    expect(door(at(3, 3), at(3, 2), at(3, 4))).toBe(true);
    expect(door(at(3, 3), at(2, 3), at(3, 4))).toBe(false);
  });
  it('counts the outer wall as one side, but not in a corner', () => {
    expect(door(at(0, 3), at(1, 3))).toBe(true);
    expect(door(at(3, 7), at(3, 6))).toBe(true);
    expect(door(at(3, 7), at(3, 0))).toBe(false);
    expect(door(at(0, 0), at(1, 0), at(0, 1))).toBe(false);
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
    for (let n = 0; n < 12; n++) {
      const tiles = [...makeMap(rand).tiles];
      // Swapping two tiles usually leaves no way home; clearing the holes and shovels can open up several.
      const spots = tiles.flatMap((t, i) => (t === 'rock' || t === 'start' || t === 'castle' ? [] : [i]));
      const a = spots[Math.floor(rand() * spots.length)], b = spots[Math.floor(rand() * spots.length)];
      if (n % 2) [tiles[a], tiles[b]] = [tiles[b], tiles[a]];
      else spots.filter((i) => tiles[i] === 'hole' || tiles[i] === 'shovel').forEach((i) => { tiles[i] = 'plain'; });
      const count = bruteForce(tiles);
      seen.add(Math.min(count, 2));
      expect(countSolutions(tiles, 1000)).toBe(count);
    }
    expect([...seen].sort()).toEqual([0, 1, 2]);
  });
});

describe('tryStep', () => {
  const { tiles, solution } = makeMap(seeded('steps'));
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
