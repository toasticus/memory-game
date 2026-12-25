import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CELLS, FOES, LINES, SHIELD_WEAPONS, WEAPONS, bare, countSolutions, enter, isDoorway, isFoe, legalPath, neighbors, newKnight, reachableKeys, tryStep, usesEnergy, walk, weaponsOn, type Item, type Knight, type Tile, movesLeft, startOf,
} from './journey';
import { fenceText, readFence, sidesOf } from './journeyFences';
import { readMap } from './journeyEditor';
import { TILES, axeWays, checkAxeMap, checkMap } from './journeySolver';
import { edge } from './journeyFences';
import maps from './journeyHardMaps.txt?raw';
import veryHardMaps from './journeyVeryHardMaps.txt?raw';
import { findJourney, nextChurch, nextSpecial, pickMap, readMaps, takeJourney, toJourney } from './journeyMaps';
import { boardName } from './journeyNames';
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
  it('keeps his weapons and fights in any order', () => {
    const keeper = (...items: Item[]): Knight => ({ ...knight(null, ...items), weapons: WEAPONS });
    expect(enter(keeper('sword'), 'zombie')).toEqual({ ...keeper('sword'), beaten: 1 });
    expect(enter(keeper('candle', 'garlic'), 'zombie')).toBe('noSword');
    expect(enter(keeper('candle'), 'ghost')).toEqual({ ...keeper('candle'), beaten: 1 });
    expect(enter(keeper('sword', 'garlic'), 'ghost')).toBe('noCandle');
    expect(enter(keeper('candle'), 'vampire')).toBe('unarmed');
    expect(enter(keeper('garlic'), 'vampire')).toBe('noSword');
    expect(enter(keeper('sword', 'candle'), 'vampire')).toBe('noGarlic');
    expect(enter(keeper('sword', 'garlic'), 'vampire')).toEqual({ ...keeper('sword', 'garlic'), beaten: 1 });
  });
  it('needs the shield too on boards from 1.5 to 1.7', () => {
    const keeper = (...items: Item[]): Knight => ({ ...knight(null, ...items), weapons: SHIELD_WEAPONS });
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
  const open = tiles.filter((t) => t !== 'rock').length, castle = tiles.indexOf('castle'), seen = new Set<number>([castle]);
  const go = (at: number, k: Knight): number => {
    seen.add(at);
    let found = seen.size === open && neighbors(at).includes(castle) ? 1 : 0;
    for (const to of neighbors(at)) {
      if (seen.has(to)) continue;
      const next = enter(k, tiles[to]);
      if (typeof next !== 'string') found += go(to, next);
    }
    if (at !== castle) seen.delete(at);
    return found;
  };
  return go(startOf(tiles), newKnight(usesEnergy(tiles), weaponsOn(tiles)));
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

describe('a board with a shield from 1.7', () => {
  const kinds: Record<string, Tile> = { '.': 'plain', '#': 'rock', S: 'start', C: 'castle', v: 'shovel', o: 'hole', k: 'key', l: 'lock', d: 'sword', p: 'shield', g: 'garlic', Z: 'zombie', G: 'ghost', V: 'vampire' };
  const tiles = '##d...k.V..........oCS.#.g...#l#..##..vZ..l.kp...G##.k.##.l..vo#'.split('').map((c) => kinds[c]);
  it('keeps its own rules, with one solution', () => {
    expect(weaponsOn(tiles)).toBe(SHIELD_WEAPONS);
    expect(countSolutions(tiles)).toBe(1);
    expect(weaponsOn(tiles.map((t) => (t === 'shield' ? 'candle' : t)))).toBe(WEAPONS);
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

const boards = [...readMaps(maps)].filter(([map, { axe, fences }]) => !axe && !fences && !map.includes('H')).map(([m]) => m).slice(0, 12).map((m) => toJourney(m));

describe('pickMap', () => {
  it('gives every map once before any comes back', () => {
    const all = ['a', 'b', 'c', 'd'], rand = seeded('pick');
    let seen: string[] = [];
    const got = Array.from({ length: 12 }, () => { const next = pickMap(all, seen, rand); seen = next.seen; return next.map; });
    for (let n = 0; n < 12; n += 4) expect(got.slice(n, n + 4).sort()).toEqual(all);
  });
  it('starts over only with the maps it picks from', () => {
    const rand = seeded('pick');
    let seen = pickMap(['x'], [], rand).seen;
    for (let n = 0; n < 5; n++) seen = pickMap(['a', 'b'], seen, rand).seen;
    expect(pickMap(['x', 'y'], seen, rand).map).toBe('y');
  });
});

describe('churches', () => {
  it('are in one of every two games, never more than two apart', () => {
    const rand = seeded('church');
    let rest: boolean | null = null;
    const got = Array.from({ length: 400 }, () => { const next = nextChurch(rest, rand); rest = next.rest; return next.church; });
    for (let n = 0; n < 400; n += 2) expect(got[n]).not.toBe(got[n + 1]);
    expect(got.join()).not.toContain('false,false,false');
    expect(got.filter((c, n) => c && n % 2 === 0).length).toBeGreaterThan(70);
  });
  it('come up in half of the games above easy that are not special, whatever level he picks', async () => {
    const kept = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v) });
    const levels = ['very-hard', 'easy', 'hard', 'medium'] as const, got: boolean[] = [];
    for (let n = 0; n < 80; n++) {
      const level = levels[n % 4], { tiles, title } = await takeJourney(level, true), church = tiles.includes('church');
      if (level === 'easy') expect(church).toBe(false); else if (!title) got.push(church);
    }
    for (let n = 0; n + 1 < got.length; n += 2) expect(got[n]).not.toBe(got[n + 1]);
    vi.unstubAllGlobals();
  });
});

describe('a map by its code', () => {
  it('comes with its level and everything on it, and counts as one he has had', async () => {
    const kept = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v) });
    const journey = (await findJourney('HVTMG'))!;
    expect(boardName(journey.tiles)).toBe('HVTMG');
    expect([journey.level, journey.axe]).toEqual(['very-hard', true]);
    expect(legalPath(journey.tiles, journey.solution, true, journey.fences)).toBe(true);
    await findJourney('HVTMG');
    expect(JSON.parse(kept.get('herosJourney.had')!)).toHaveLength(1);
    expect(await findJourney('BBBBB')).toBeNull();
    vi.unstubAllGlobals();
  });
});

describe('special maps', () => {
  const special = [maps, veryHardMaps].flatMap((text) => [...readMaps(text)]).filter(([, { title }]) => title);
  it('have exactly one solution', () => {
    expect(special.length).toBeGreaterThan(200);
    for (const [map, { axe, fences }] of special) {
      const tiles = readMap(map), { ways, sure } = axe ? axeWays(Int8Array.from(tiles, (t) => TILES.indexOf(t)), fences) : checkMap(tiles, fences);
      expect([map, ways.length, sure]).toEqual([map, 1, true]);
      expect(legalPath(tiles, ways[0], axe, fences)).toBe(true);
    }
  }, 60_000);
  it('are one of every four games', () => {
    const rand = seeded('special');
    let rest: boolean[] = [];
    const got = Array.from({ length: 400 }, () => { const next = nextSpecial(rest, rand); rest = next.rest; return next.special; });
    for (let n = 0; n < 400; n += 4) expect(got.slice(n, n + 4).filter(Boolean)).toHaveLength(1);
    for (let k = 0; k < 4; k++) expect(got.filter((s, n) => s && n % 4 === k).length).toBeGreaterThan(10);
  });
  it('come up on hard and very hard only, with their titles', async () => {
    const kept = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v) });
    const levels = ['very-hard', 'easy', 'hard', 'medium'] as const, got: boolean[] = [];
    for (let n = 0; n < 48; n++) {
      const level = levels[n % 4], { title } = await takeJourney(level, true);
      if (level === 'easy' || level === 'medium') expect(title).toBeUndefined(); else got.push(!!title);
    }
    for (let n = 0; n < got.length; n += 4) expect(got.slice(n, n + 4).filter(Boolean)).toHaveLength(1);
    vi.unstubAllGlobals();
  });
});

describe('taking a map', () => {
  const kept = new Map<string, string>();
  beforeEach(() => { kept.clear(); vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v) }); });
  afterEach(() => { vi.unstubAllGlobals(); });
  it('gives the editor one with the axe, or one without', async () => {
    for (const axe of [true, false]) for (let n = 0; n < 8; n++) expect(!!(await takeJourney(n % 2 ? 'hard' : 'very-hard', false, axe)).axe).toBe(axe);
  });
  it('remembers those he had on another level before 2.7', async () => {
    kept.set('herosJourney.seen', '["a","b"]'); kept.set('herosJourney.axeSeen', '["b","c"]');
    await takeJourney('very-hard');
    expect(JSON.parse(kept.get('herosJourney.had')!)).toEqual(['a', 'b', 'c', expect.any(String)]);
  });
});

describe('fences', () => {
  const ring = Array<Tile>(CELLS).fill('rock');
  [0, 1, 2, 8, 9, 10].forEach((i) => { ring[i] = 'plain'; });
  ring[0] = 'castle';
  it("can't be crossed from either side", () => {
    const fences = [readFence('B1d')];
    expect(tryStep(ring, [0, 1], 9)).toBe('ok');
    expect(tryStep(ring, [0, 1], 9, false, fences)).toBe('fence');
    expect(tryStep(ring, [0, 8, 9], 1, false, fences)).toBe('fence');
    expect(tryStep(ring, [0, 1], 2, false, fences)).toBe('ok');
    expect(legalPath(ring, [0, 1, 9], false, fences)).toBe(false);
    expect(legalPath(ring, [0, 1, 2, 10, 9, 8, 0], false, fences)).toBe(true);
  });
  it('are written as the side of a tile', () => {
    for (const text of ['A1r', 'A1d', 'D2r', 'H7d', 'G8r']) expect(fenceText(readFence(text))).toBe(text);
    expect(sidesOf(readFence('D2r'))).toEqual([11, 12]);
    expect(sidesOf(readFence('D2d'))).toEqual([11, 19]);
  });
  it('are read from a line with a map', () => {
    const line = [...readMaps(maps).keys()][0];
    expect(readMaps(`= 2.0\n${line} D2d A4r`).get(line)).toEqual({ made: '2.0', fences: [readFence('D2d'), readFence('A4r')] });
    expect(readMaps(`= 2.0\n${line}`).get(line)).toEqual({ made: '2.0' });
    expect(readMaps(`= 2.7\n${line} A4r axe`).get(line)).toEqual({ made: '2.7', fences: [readFence('A4r')], axe: true });
  });
});

describe('countSolutions', () => {
  it('counts by hand on a tiny board', () => {
    // A 2 × 3 block of plain tiles: one way round to the tile below the start, none to the far end of its row.
    const bare = Array<Tile>(CELLS).fill('rock');
    [0, 1, 2, 8, 9, 10].forEach((i) => { bare[i] = 'plain'; });
    expect(countSolutions(Object.assign([...bare], { 0: 'start', 8: 'castle' }), 9)).toBe(1);
    expect(countSolutions(Object.assign([...bare], { 0: 'start', 2: 'castle' }), 9)).toBe(0);
    // From the castle and back there is one round trip, either way around, unless a tile is missing.
    expect(countSolutions(Object.assign([...bare], { 0: 'castle' }), 9)).toBe(2);
    expect(countSolutions(Object.assign([...bare], { 0: 'castle', 2: 'rock' }), 9)).toBe(0);
  });
  it('matches the plain search on new boards', () => {
    for (const { tiles } of boards.slice(0, 4)) {
      expect(bruteForce(tiles)).toBe(1);
      expect(countSolutions(tiles)).toBe(1);
    }
  }, 60_000);
  it('matches the plain search on boards with changed tiles', () => {
    const rand = seeded('mixed');
    const seen = new Set<number>();
    for (let n = 0; n < 8; n++) {
      const tiles = [...boards[n].tiles];
      // Without one of the keys there is no way home; clearing the holes and shovels can open up several.
      const spots = tiles.flatMap((t, i) => (t === 'rock' || t === 'start' || t === 'castle' ? [] : [i]));
      const a = spots[Math.floor(rand() * spots.length)], b = spots[Math.floor(rand() * spots.length)];
      if (n % 4 === 1) tiles[tiles.indexOf('key')] = 'plain';
      else if (n % 4 === 3) [tiles[a], tiles[b]] = [tiles[b], tiles[a]];
      else spots.filter((i) => tiles[i] === 'hole' || tiles[i] === 'shovel').forEach((i) => { tiles[i] = 'plain'; });
      const count = bruteForce(tiles);
      seen.add(Math.min(count, 2));
      expect(countSolutions(tiles, 1000)).toBe(count);
    }
    expect([...seen].sort()).toEqual([0, 1, 2]);
  }, 60_000);
});

describe('tryStep', () => {
  const { tiles, solution } = boards[0];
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
  it('takes him back onto the castle with his last move only', () => {
    const board = Array<Tile>(CELLS).fill('rock');
    Object.assign(board, { 0: 'castle', 1: 'plain', 8: 'plain', 9: 'plain' });
    expect(movesLeft(board, [0])).toBe(4);
    expect(tryStep(board, [0], 0)).toBeNull();
    expect(tryStep(board, [0, 1], 0)).toBe('castle');
    expect(tryStep(board, [0, 1, 9], 0)).toBeNull();
    expect(tryStep(board, [0, 1, 9, 8], 0)).toBe('ok');
    expect(legalPath(board, [0, 1, 9, 8, 0])).toBe(true);
    expect(movesLeft(board, [0, 1, 9, 8, 0])).toBe(0);
    expect(legalPath(board, [1, 9])).toBe(false);
  });
  it('lets the axe through one blocked tile, and needs it to', () => {
    // Three open tiles in a corner. With the tree at 9 cut down there is a way around, in either direction.
    const board = Array<Tile>(CELLS).fill('rock');
    Object.assign(board, { 0: 'castle', 1: 'plain', 8: 'plain' });
    expect(tryStep(board, [0, 1], 9)).toBe('rock');
    expect(tryStep(board, [0, 1], 9, true)).toBe('ok');
    expect(walk(board, [0, 1], true).pack.axe).toBe(true);
    expect(walk(board, [0, 1, 9], true).pack.axe).toBe(false);
    expect(tryStep(board, [0, 1, 9], 10, true)).toBe('rock');
    expect(tryStep(board, [0, 1, 9, 8], 0, true)).toBe('ok');
    expect(legalPath(board, [0, 1, 9, 8, 0], true)).toBe(true);
    expect(legalPath(board, [0, 1, 9, 8, 0])).toBe(false);
    expect(axeWays(Int8Array.from(board, (t) => TILES.indexOf(t))).ways.sort()).toEqual([[0, 1, 9, 8, 0], [0, 8, 9, 1, 0]]);
  });
  it('checks maps for the axe with their fences', () => {
    const board = Array<Tile>(CELLS).fill('rock');
    Object.assign(board, { 0: 'castle', 1: 'plain', 8: 'plain' });
    expect(checkAxeMap(board)).toMatchObject({ sure: true, without: false });
    expect(checkAxeMap(board).ways).toHaveLength(2);
    expect(checkAxeMap(board, [edge(1, 9)]).ways).toHaveLength(0);
    // Without the tree at 9 he gets home on his own, and one more tile to walk through only leaves one out.
    board[9] = 'plain';
    expect(checkAxeMap(board)).toMatchObject({ ways: [], without: true });
    expect(legalPath(board, [0, 1, 9, 8, 0], true)).toBe(true);
    expect(tryStep(board, [0, 1], 0, true)).toBe('castle');
  });
  it('has a line for every refusal', () => {
    for (const line of Object.values(LINES)) expect(line).toMatch(/^I.*[.!]$/);
  });
});
