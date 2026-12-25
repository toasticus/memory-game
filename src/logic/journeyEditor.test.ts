import { describe, expect, it, vi } from 'vitest';
import { countSolutions, legalPath, tryStep, type Tile } from './journey';
import { fenceText, readFence } from './journeyFences';
import { MOST_UNDO, PALETTE, blankMap, change, isSingle, line, mapText, modern, nearestEdge, paint, planText, readMap, saveDraft, savedDraft, toggleFence, undo, type Draft } from './journeyEditor';
import { readMaps } from './journeyMaps';
import maps from './journeyHardMaps.txt?raw';
import { TILES, checkMap, waysAround } from './journeySolver';

/** Hard maps without fences, churches or an axe. */
const plainMaps = [...readMaps(maps)].filter(([map, { axe, fences }]) => !axe && !fences && !map.includes('H')).map(([map]) => map);

describe('paint', () => {
  it('moves what there can only be one of', () => {
    for (const tile of PALETTE.filter((t) => t !== 'fence').filter(isSingle)) {
      const once = paint(blankMap(), 3, tile), twice = paint(once, 20, tile);
      expect(twice.filter((t) => t === tile)).toHaveLength(1);
      expect(twice[20]).toBe(tile);
      expect(twice[3]).toBe('plain');
    }
  });
  it('keeps every copy of the others', () => {
    const map = paint(paint(blankMap(), 3, 'key'), 20, 'key');
    expect(map.filter((t) => t === 'key')).toHaveLength(2);
  });
  it('allows several of the same monster', () => {
    const map = paint(paint(blankMap(), 3, 'zombie'), 20, 'zombie');
    expect(map.filter((t) => t === 'zombie')).toHaveLength(2);
  });
  it('leaves the map it was given alone', () => {
    const map = blankMap();
    paint(map, 3, 'rock');
    expect(map).toEqual(blankMap());
  });
});

describe('undo', () => {
  it('goes back one change at a time', () => {
    const first: Draft = { tiles: blankMap(), fences: [], axe: false, past: [] };
    const second = change(first, { tiles: paint(first.tiles, 3, 'rock') }), third = change(second, { fences: toggleFence(second.fences, readFence('A4r')) });
    expect(undo(third)).toEqual(second);
    expect(undo(undo(third))).toEqual(first);
    expect(undo(first)).toEqual(first);
  });
  it('skips changes that change nothing and forgets the oldest', () => {
    let draft: Draft = { tiles: blankMap(), fences: [], axe: false, past: [] };
    expect(change(draft, { tiles: blankMap(), fences: [] })).toBe(draft);
    for (let n = 0; n < MOST_UNDO + 10; n++) draft = change(draft, { tiles: paint(draft.tiles, 3, n % 2 ? 'key' : 'rock') });
    expect(draft.past).toHaveLength(MOST_UNDO);
  });
});

describe('line', () => {
  it('fills the gaps of a quick drag', () => {
    expect(line(0, 3)).toEqual([0, 1, 2, 3]);
    expect(line(24, 0)).toEqual([24, 16, 8, 0]);
    expect(line(0, 18)).toEqual([0, 9, 18]);
    expect(line(5, 5)).toEqual([5, 5]);
  });
});

describe('checkMap', () => {
  it('agrees with the plain solver on changed boards', () => {
    const boards = plainMaps.slice(0, 20).map(readMap);
    const seen = new Set<number>();
    for (let n = 0; n < boards.length; n++) {
      let tiles: Tile[] = boards[n];
      if (n % 4 === 1) tiles = paint(tiles, tiles.indexOf('lock'), 'plain');
      if (n % 4 === 2) tiles = paint(tiles, tiles.indexOf('garlic'), 'plain'); // without garlic he still keeps his weapons
      if (n % 4 === 3) tiles = tiles.map((t) => (['zombie', 'ghost', 'vampire', 'lock', 'hole'].includes(t) ? 'plain' : t));
      // Keys left over can block him, so drop some of those too.
      if (n % 8 > 3) tiles = tiles.map((t) => (t === 'key' || t === 'shovel' ? 'plain' : t));
      const { ways, sure } = checkMap(tiles);
      expect(sure).toBe(true);
      expect(ways.length).toBe(countSolutions(tiles, 2));
      seen.add(ways.length);
    }
    expect([...seen].sort()).toEqual([0, 1, 2]);
  });
  it('gives up on a map that is too open', () => {
    const open = blankMap();
    expect(checkMap(open).ways).toHaveLength(2);
    // An odd number of tiles: no round trip, but far too much to try.
    expect(checkMap(paint(open, 27, 'rock'), [], 10_000)).toEqual({ ways: [], sure: false });
  });
});

describe('modern', () => {
  it('turns the shield into the candle', () => {
    expect(modern(['shield', 'sword', 'plain'])).toEqual(['candle', 'sword', 'plain']);
  });
  it('lets him set out from the castle', () => {
    expect(modern(['start', 'castle', 'plain'])).toEqual(['plain', 'castle', 'plain']);
    expect(modern(['start', 'rock', 'plain'])).toEqual(['castle', 'rock', 'plain']);
  });
});

describe('mapText', () => {
  it('writes eight lines', () => {
    expect(mapText(paint(blankMap(), 0, 'garlic')).split('\n')).toEqual(['g.......', ...Array(6).fill('........'), '...C....']);
    expect(readMap(mapText(blankMap()))).toEqual(blankMap());
  });
});

describe('fences', () => {
  it('go on the edge closest to the tap', () => {
    // On the tile in column C, row 4, whose top left corner is at 2, 3.
    expect(fenceText(nearestEdge(2.9, 3.4))).toBe('C4r');
    expect(fenceText(nearestEdge(2.1, 3.5))).toBe('B4r');
    expect(fenceText(nearestEdge(2.5, 3.2))).toBe('C3d');
    expect(fenceText(nearestEdge(2.6, 3.9))).toBe('C4d');
  });
  it('stay off the border', () => {
    expect(fenceText(nearestEdge(0.1, 0.4))).toBe('A1d');
    expect(fenceText(nearestEdge(7.6, 7.95))).toBe('G8r');
    expect(fenceText(nearestEdge(4.6, 0.05))).toBe('E1r');
  });
  it('are taken away by a second tap', () => {
    const one = toggleFence([], readFence('C4r')), two = toggleFence(one, readFence('C4d'));
    expect(two.map(fenceText)).toEqual(['C4r', 'C4d']);
    expect(toggleFence(two, readFence('C4r')).map(fenceText)).toEqual(['C4d']);
  });
  it('are copied with the map', () => {
    expect(planText({ tiles: blankMap(), fences: [], axe: false })).toBe(mapText(blankMap()));
    expect(planText({ tiles: blankMap(), fences: [readFence('D2d'), readFence('A1r')], axe: false })).toBe(`${mapText(blankMap())}\nFences: A1r D2d`);
    expect(planText({ tiles: blankMap(), fences: [readFence('D2d')], axe: true })).toBe(`${mapText(blankMap())}\nFences: D2d\nAxe: yes`);
  });
});

describe('savedDraft', () => {
  it('keeps the fences and the axe, and reads maps from before', () => {
    const kept = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v) });
    const draft = change({ tiles: blankMap(), fences: [], axe: false, past: [] }, { tiles: paint(blankMap(), 9, 'church'), fences: [readFence('A4r')], axe: true });
    saveDraft(draft);
    expect(savedDraft()).toEqual(draft);
    const old = paint(blankMap(), 3, 'rock');
    kept.set('herosJourney.map', JSON.stringify(old));
    kept.set('herosJourney.mapPast', JSON.stringify([blankMap()]));
    expect(savedDraft()).toEqual({ tiles: old, fences: [], axe: false, past: [{ tiles: blankMap(), fences: [], axe: false }] });
    vi.unstubAllGlobals();
  });
});

/** Maps with churches, each with its fences and its only solution, found by another solver. */
const CHURCHES: [string, string, number[]][] = [
  ['#cg.lv..d...#o...#kH.##Zl#........k.C....k#.G#....#..#V.#.l.##..', 'C1r D4r D4d G4r F5r', [36, 28, 20, 19, 18, 10, 2, 1, 9, 8, 16, 24, 32, 33, 41, 40, 48, 49, 57, 58, 59, 51, 52, 44, 43, 35, 34, 26, 27, 19, 11, 3, 4, 5, 13, 14, 6, 7, 15, 23, 31, 39, 47, 55, 63, 62, 54, 46, 38, 30, 29, 37, 36]],
  ['.l.#Z...V#.......#...#..k..#.gc#.k.lHv.#.o.#.d.#C..#.G..##......', 'E2d F6r E8r', [48, 40, 32, 33, 34, 35, 36, 44, 45, 37, 29, 28, 20, 19, 18, 26, 25, 24, 16, 8, 0, 1, 2, 10, 11, 12, 4, 5, 13, 14, 6, 7, 15, 23, 22, 30, 38, 46, 54, 55, 63, 62, 61, 53, 52, 60, 59, 58, 50, 42, 41, 49, 48]],
  ['C..#.....#..V.H.k#d..v...l.#k..###.g.#..#...H.#l..o...Z.G..c.#..', 'C2d D2d F2d D5r B7d', [0, 8, 16, 24, 25, 26, 18, 19, 20, 21, 29, 28, 36, 44, 52, 60, 59, 51, 50, 58, 57, 56, 48, 49, 41, 42, 34, 35, 43, 44, 45, 53, 54, 62, 63, 55, 47, 39, 38, 30, 22, 23, 15, 7, 6, 14, 13, 5, 4, 12, 11, 10, 2, 1, 0]],
  ['#o...kd...gk....l#.v##Z..G..l.k.....#.HvV...l..c##.##...##..oC..', 'D1d C4r', [61, 53, 54, 62, 63, 55, 47, 46, 38, 30, 29, 28, 27, 19, 11, 10, 18, 26, 25, 24, 16, 8, 9, 1, 2, 3, 4, 12, 13, 5, 6, 7, 15, 14, 22, 23, 31, 39, 38, 37, 45, 44, 43, 35, 34, 33, 32, 40, 41, 42, 50, 58, 59, 60, 61]],
  ['..vk.vl..C...##k..#c...VZ..H.k.#.#G..#l#.#...#.d..#.H.go#.lo....', 'A2r', [9, 10, 2, 3, 11, 19, 27, 35, 36, 44, 52, 60, 61, 53, 54, 62, 63, 55, 47, 46, 38, 30, 22, 23, 15, 7, 6, 5, 4, 12, 20, 21, 29, 28, 27, 26, 34, 42, 43, 51, 59, 58, 57, 49, 48, 40, 32, 24, 25, 17, 16, 8, 0, 1, 9]],
  ['dl......c###v.#...G...Z.#.ko.kHCkV.H......#v#.#...#l#.#l..g.#.o.', 'F4d', [31, 30, 29, 28, 20, 12, 4, 3, 2, 1, 0, 8, 16, 17, 25, 26, 18, 19, 27, 35, 43, 51, 59, 58, 57, 56, 48, 49, 41, 40, 32, 33, 34, 35, 36, 37, 45, 53, 61, 62, 63, 55, 47, 39, 38, 30, 22, 21, 13, 5, 6, 7, 15, 23, 31]],
];

describe('churches', () => {
  it('are solved', () => {
    for (const [map, fences, solution] of CHURCHES) expect(checkMap(readMap(map), fences.split(' ').map(readFence))).toEqual({ ways: [solution], sure: true });
  });
  it('can be walked over twice, but not by turning straight around', () => {
    for (const [map, fences, solution] of CHURCHES) expect(legalPath(readMap(map), solution, false, fences.split(' ').map(readFence))).toBe(true);
    const tiles = paint(paint(blankMap(), 0, 'castle'), 9, 'church');
    expect(tryStep(tiles, [0, 1, 9, 10], 9)).toBe(null);
    expect(tryStep(tiles, [0, 1, 9, 10, 18, 17], 9)).toBe('ok');
    expect(tryStep(tiles, [0, 1, 9, 10, 18, 17, 9, 8, 16], 17)).toBe(null);
    expect(tryStep(tiles, [0, 1, 9, 10, 18, 17, 9, 8], 9)).toBe(null);
  });
});

describe('waysAround', () => {
  it('agrees with the quick solver, and a fence off the way home changes nothing', () => {
    for (const text of plainMaps.slice(0, 15)) {
      const tiles = readMap(text), codes = Int8Array.from(tiles, (t) => TILES.indexOf(t)), castle = tiles.indexOf('castle'), { ways } = checkMap(tiles);
      expect(waysAround(codes, [], castle, 2, 400_000)).toEqual({ ways, sure: true });
      const [a, b] = ways[0];
      expect(checkMap(tiles, [Math.min(a, b) * 64 + Math.max(a, b)]).ways).toEqual([]);
    }
  });
});
