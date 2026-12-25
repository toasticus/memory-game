import { describe, expect, it, vi } from 'vitest';
import { CELLS, FOES, SIZE, bare, countSolutions, isDoorway, ITEMS, isFoe, legalPath, movesLeft, neighbors, reachableKeys, startOf, walk, type Tile } from '../../src/logic/journey';
import { readMap } from '../../src/logic/journeyEditor';
import { CHALLENGES } from '../../src/logic/journeyChallenges';
import { readMaps, toJourney } from '../../src/logic/journeyMaps';
import easyMaps from '../../src/logic/journeyEasyMaps.txt?raw';
import hardMaps from '../../src/logic/journeyHardMaps.txt?raw';
import mediumMaps from '../../src/logic/journeyMediumMaps.txt?raw';
import veryHardMaps from '../../src/logic/journeyVeryHardMaps.txt?raw';
import { edge } from '../../src/logic/journeyFences';
import { mapName } from '../../src/logic/journeyNames';
import { TILES, axeWays, checkMap } from '../../src/logic/journeySolver';
import { seeded } from '../../src/logic/rng';
import { DIVIDED, FAR, LATE_WEAPON, NEAR_KEYS, WRONG_TREES, baited, closedLine, contents, easy, emptyBlock, emptyTurns, fightOrder, gentle, goodMap, looksWhole, simpler, teased } from './generate';
import { isEasy } from './easyMap';
import { LONGEST_RUN, OPENINGS, SAFE_MOVES, falseWays, mediumKeeps, openings, placesFor, runOf, whole } from './fences';
import { wallSize, wrongTrees } from './measure';

// Every shipped map is checked, which takes several seconds on a slow machine.
vi.setConfig({ testTimeout: 60_000 });

const levels = { medium: readMaps(mediumMaps), hard: readMaps(hardMaps), 'very-hard': readMaps(veryHardMaps) };
/** Without the special maps, which break these rules on purpose. They are checked in src/logic/journey.test.ts. */
const every = Object.entries(levels).flatMap(([level, maps]) => [...maps].map(([line, info]) => ({ line, level, ...info }))).filter((m) => !m.title);
const lines = every.filter((m) => !m.axe).map((m) => m.line);
const boards = every.filter((m) => !m.axe).map(({ line, level, made, fences = [] }) => {
  const tiles = readMap(line), churches = tiles.includes('church');
  const { ways, sure } = checkMap(tiles, fences), count = (tile: Tile) => tiles.filter((t) => t === tile).length;
  const style = simpler(count('rock') === DIVIDED.rocks ? DIVIDED : LATE_WEAPON, count('lock'), count('hole'));
  return { tiles, ways, sure, solution: ways[0], style, made, churches, level, fences };
});
/** Those made before 2.4 follow the rules of that time: the full ones of 2.0 and the simpler ones of 2.1. */
const older = boards.filter((b) => ['2.0', '2.1'].includes(b.made)), full = older.filter((b) => b.made === '2.0'), simple = older.filter((b) => b.made === '2.1');
/** Whether a tile with something to pick up beside the castle has only one other way on, so that it has to be his first step. */
const givesAway = (tiles: Tile[], fences: number[]) => neighbors(startOf(tiles)).some((i) =>
  (ITEMS as Tile[]).includes(tiles[i]) && !fences.includes(edge(i, startOf(tiles))) && neighbors(i).filter((j) => tiles[j] !== 'rock' && !fences.includes(edge(i, j))).length === 2);
const steps = (a: number, b: number) => Math.abs(Math.floor(a / SIZE) - Math.floor(b / SIZE)) + Math.abs((a % SIZE) - (b % SIZE));

const codesOf = (tiles: Tile[]) => Int8Array.from(tiles, (t) => TILES.indexOf(t));

describe('the maps without the axe', () => {
  it('are all different, with everything on them', () => {
    expect(new Set(lines).size).toBe(lines.length);
    for (const { tiles } of boards) {
      expect(tiles).toHaveLength(CELLS);
      const count = (tile: Tile) => tiles.filter((t) => t === tile).length;
      for (const tile of ['castle', 'sword', 'candle', 'garlic', ...FOES] as Tile[]) expect(count(tile)).toBe(1);
      expect(count('key')).toBe(count('lock'));
      expect(count('shovel')).toBe(count('hole'));
      expect(count('church')).toBeLessThanOrEqual(2);
    }
    for (const { tiles, style } of older) {
      const count = (tile: Tile) => tiles.filter((t) => t === tile).length;
      expect(count('rock')).toBe(style.rocks);
      for (const [tile, n] of Object.entries(contents(style))) expect(count(tile as Tile)).toBe(n);
    }
  });
  it('have exactly one solution', () => {
    for (const { tiles, ways, sure, solution, fences } of boards) {
      expect(sure && ways.length).toBe(1);
      expect(legalPath(tiles, solution, false, fences)).toBe(true);
      expect(walk(tiles, solution).beaten).toBe(FOES.length);
    }
  });
  it('have one solution for the plain solver too', () => {
    for (const { tiles } of older.filter((_, n) => n % 20 === 0)) expect(countSolutions(tiles)).toBe(1);
  });
  it("don't give away the first step with something to pick up", () => {
    expect(boards.filter((b) => givesAway(b.tiles, b.fences)).map((b) => mapName(lines[boards.indexOf(b)]))).toEqual([]);
  });
  it('have a church on about a fifth of them', () => {
    for (const level of Object.keys(levels)) {
      const list = every.filter((m) => m.level === level), share = list.filter((m) => m.line.includes('H')).length / list.length;
      expect(share).toBeGreaterThan(0.17);
      expect(share).toBeLessThan(0.23);
    }
  });
  it('begin and end at the castle, with keys in reach, and are not given away by the rocks', () => {
    for (const { tiles, style } of older) {
      expect(tiles).not.toContain('start');
      expect(reachableKeys(tiles)).toBeGreaterThanOrEqual(Math.min(NEAR_KEYS, style.locks - 1));
      expect(checkMap(bare(tiles)).ways.length).toBeGreaterThan(1);
    }
  });
  it('put every lock in a doorway, and no key right beside one', () => {
    for (const { tiles, style } of older) {
      const locks = tiles.flatMap((t, i) => (t === 'lock' ? [i] : []));
      for (const i of locks) {
        expect(isDoorway(i, (x) => tiles[x] === 'rock')).toBe(true);
        expect(neighbors(i).map((x) => tiles[x])).not.toContain('key');
      }
      if (style.wall) expect(wallSize(tiles.map((t) => (t === 'rock' ? 0 : 1)), locks, startOf(tiles))).toBeGreaterThanOrEqual(style.wall);
    }
  });
  it('spread the fights out, each with a lock before it', () => {
    for (const { tiles, solution, style } of older) {
      const at = (is: (t: Tile) => boolean) => solution.flatMap((i, n) => (is(tiles[i]) ? [n] : []));
      const fights = at(isFoe), locks = at((t) => t === 'lock'), [a, b, c] = fights, [x, y, z] = fights.map((n) => solution[n]);
      fights.forEach((n, k) => expect(locks[Math.min(k, locks.length - 1)]).toBeLessThan(n));
      expect(a).toBeLessThanOrEqual(style.firstFight);
      expect(Math.min(b - a, c - b)).toBeGreaterThanOrEqual(style.fightGap);
      expect(solution.length - 1 - c).toBeGreaterThanOrEqual(style.homeGap);
      expect(Math.min(steps(x, y), steps(y, z), steps(x, z))).toBeGreaterThanOrEqual(style.foeSpace);
    }
  });
  it('follow the rules for a good map, about a quarter of them for a gentler one', () => {
    let easier = 0;
    for (const { tiles, solution, style } of full) {
      const codes = Int8Array.from(tiles, (t) => TILES.indexOf(t));
      if (goodMap(style, codes, solution)) continue;
      expect(goodMap(gentle(style), codes, solution)).toBe(true);
      easier++;
    }
    expect(easier / full.length).toBeGreaterThan(0.2);
    expect(easier / full.length).toBeLessThan(0.3);
  });
  it('include simpler ones with a lock or a hole fewer, about half of them easier in other ways too', () => {
    let easier = 0;
    for (const { tiles, solution, style } of simple) {
      expect(style.locks + style.holes).toBeLessThan(5);
      const codes = Int8Array.from(tiles, (t) => TILES.indexOf(t));
      if (goodMap(style, codes, solution)) continue;
      expect(goodMap(easy(style), codes, solution)).toBe(true);
      easier++;
    }
    expect(easier / simple.length).toBeGreaterThan(0.3);
    expect(easier / simple.length).toBeLessThan(0.6);
  });
  it('have a line across them, and about a quarter of them play each joke on him', () => {
    let foes = 0, holes = 0;
    for (const { tiles, solution, style } of full) {
      expect(closedLine((i) => tiles[i] === 'rock' || tiles[i] === 'lock')).toBeGreaterThanOrEqual(style.line);
      const codes = Int8Array.from(tiles, (t) => TILES.indexOf(t));
      if (goodMap(teased(gentle(style)), codes, solution) || goodMap(teased(style), codes, solution)) foes++;
      if (goodMap(baited(gentle(style)), codes, solution) || goodMap(baited(style), codes, solution)) holes++;
    }
    for (const share of [foes / full.length, holes / full.length]) {
      expect(share).toBeGreaterThan(0.2);
      expect(share).toBeLessThan(0.3);
    }
  });
});

describe('the easy maps', () => {
  const easies = [...readMaps(easyMaps)].map(([line, { fences = [] }]) => {
    const tiles = readMap(line), { ways, sure } = checkMap(tiles);
    return { tiles, fences, ways, sure, solution: ways[0], count: (tile: Tile) => tiles.filter((t) => t === tile).length };
  });
  it('have no holes, one or two locks and many blocked tiles', () => {
    expect(easies.length).toBe(200);
    for (const { tiles, count } of easies) {
      expect(tiles).toHaveLength(CELLS);
      expect([count('hole'), count('shovel')]).toEqual([0, 0]);
      expect([1, 2]).toContain(count('lock'));
      expect(count('key')).toBe(count('lock'));
      expect([18, 20]).toContain(count('rock'));
      for (const tile of ['castle', 'sword', 'candle', 'garlic', ...FOES] as Tile[]) expect(count(tile)).toBe(1);
    }
  });
  it('have exactly one solution, which the rocks alone do not give away', () => {
    for (const { tiles, ways, sure, solution, fences } of easies) {
      expect(sure && ways.length).toBe(1);
      expect(legalPath(tiles, solution, false, fences)).toBe(true);
      expect(checkMap(bare(tiles)).ways.length).toBeGreaterThan(1);
    }
  });
  it('are easy, with safe first moves and more than one way to begin', () => {
    for (const { tiles, solution, fences } of easies) {
      const codes = codesOf(tiles);
      expect(isEasy(codes, solution, fences)).toBe(true);
      expect(openings(codes, solution[0], fences, SAFE_MOVES)).toMatchObject({ dead: 0 });
      expect(openings(codes, solution[0], fences, SAFE_MOVES).fine).toBeGreaterThanOrEqual(OPENINGS);
    }
  });
  it('have fences only where one can stand, at most three in a row', () => {
    for (const { tiles, solution, fences } of [...easies, ...older]) {
      const places = placesFor(codesOf(tiles), solution);
      expect(new Set(fences).size).toBe(fences.length);
      for (const fence of fences) {
        expect(places).toContain(fence);
        expect(runOf(fences, fence)).toBeLessThanOrEqual(LONGEST_RUN);
      }
    }
  });
});

describe('the fences', () => {
  const fenced = older.filter((b) => b.fences.length);
  it('on the hard maps of 2.0 leave every wrong order as long as it was', () => {
    for (const { tiles, solution, fences } of fenced.filter((b) => b.level !== 'medium' && b.made === '2.0').filter((_, n) => n % 10 === 0)) {
      const codes = codesOf(tiles), before = falseWays(codes, solution, [], true).orders, after = falseWays(codes, solution, fences, true).orders;
      for (const order of whole(before)) expect(after.get(order)).toBe(before.get(order));
      expect(falseWays(codes, solution, fences).dull).toBeLessThan(falseWays(codes, solution).dull);
    }
  });
  it('on the medium maps of 2.1 leave enough of the wrong orders', () => {
    for (const { tiles, solution, fences } of fenced.filter((b) => b.level === 'medium' && b.made === '2.1').filter((_, n) => n % 5 === 0)) {
      const codes = codesOf(tiles), wrong = whole(falseWays(codes, solution, [], true).orders), after = falseWays(codes, solution, fences, true).orders;
      expect(wrong.filter((o) => after.has(o)).length).toBeGreaterThanOrEqual(mediumKeeps(wrong.length));
    }
  });
  it('stand on more of the medium maps than of the harder ones', () => {
    const mean = (list: typeof boards) => list.reduce((sum, b) => sum + b.fences.length, 0) / list.length;
    expect(mean(boards.filter((b) => b.level === 'medium'))).toBeGreaterThan(1.5 * mean(boards.filter((b) => b.level !== 'medium')));
  });
});

describe('the names', () => {
  it('are different for all maps', () => {
    const all = [easyMaps, mediumMaps, hardMaps, veryHardMaps].flatMap((text) => [...readMaps(text).keys()]);
    expect(new Set(all).size).toBe(all.length);
    // A map can be opened by its name, and the challenges can too.
    all.push(...CHALLENGES.map(({ line }) => line.split(' ')[0]));
    expect(new Set(all.map(mapName)).size).toBe(all.length);
  });
});

describe('the maps for the axe', () => {
  const axes = every.filter((m) => m.axe).map(({ line, level, made, fences = [] }) => ({ made, level, fences, tiles: readMap(line), journey: toJourney(line, true, fences) }));
  it('are a fifth of the hard ones and most of the very hard ones', () => {
    const share = (level: string) => axes.filter((a) => a.level === level).length / every.filter((m) => m.level === level).length;
    expect(share('medium')).toBe(0);
    expect(share('hard')).toBeCloseTo(0.2, 1);
    expect(share('very-hard')).toBeGreaterThan(0.6);
  });
  it('have one way home, through one blocked tile, and none without the axe', () => {
    for (const { tiles, journey, fences } of axes) {
      const codes = Int8Array.from(tiles, (t) => TILES.indexOf(t)), { ways, sure } = axeWays(codes, fences);
      expect(sure && ways.length).toBe(1);
      expect(legalPath(tiles, journey.solution, true, fences)).toBe(true);
      expect(journey.solution.filter((i) => tiles[i] === 'rock')).toHaveLength(1);
      expect(movesLeft(tiles, journey.solution, true)).toBe(0);
      // Without churches a round trip is always even, so with an odd number of open tiles there is none.
      if (!tiles.includes('church')) expect(tiles.filter((t) => t !== 'rock').length % 2).toBe(1);
    }
  });
  it("don't give the tree away, and let him go far wrong with several others", () => {
    for (const { tiles, journey, made } of axes) {
      const codes = Int8Array.from(tiles, (t) => TILES.indexOf(t));
      expect(looksWhole(codes)).toBe(true);
      if (made === '2.1') expect(wrongTrees(codes, journey.solution, FAR)).toBeGreaterThanOrEqual(WRONG_TREES);
    }
  });
  it('need the axe well before the end on nine of ten', () => {
    const early = axes.filter(({ tiles, journey: { solution } }) => solution.length - 1 - solution.findIndex((i) => tiles[i] === 'rock') >= 15);
    expect(early.length / axes.length).toBeGreaterThanOrEqual(0.9);
  });
});

describe('fightOrder', () => {
  it('lets anyone fall first, but more often one that takes a single weapon', () => {
    const rand = seeded('order'), many = 20_000;
    const orders = Array.from({ length: many }, () => fightOrder(rand));
    const [zombie, ghost, vampire] = [11, 12, 13];
    expect(orders.every((o) => [...o].sort().join() === [zombie, ghost, vampire].join())).toBe(true);
    const first = (foe: number) => orders.filter((o) => o[0] === foe).length / many;
    expect(first(zombie)).toBeCloseTo(0.4, 1);
    expect(first(ghost)).toBeCloseTo(0.36, 1);
    expect(first(vampire)).toBeCloseTo(0.24, 1);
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
