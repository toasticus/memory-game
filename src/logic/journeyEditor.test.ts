import { describe, expect, it } from 'vitest';
import { countSolutions, type Tile } from './journey';
import { MOST_UNDO, PALETTE, blankMap, change, isSingle, line, mapText, modern, paint, readMap, undo, type Draft } from './journeyEditor';
import { readMaps } from './journeyMaps';
import maps from './journeyHardMaps.txt?raw';
import { checkMap } from './journeySolver';

describe('paint', () => {
  it('moves what there can only be one of', () => {
    for (const tile of PALETTE.filter(isSingle)) {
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
  it('leaves the map it was given alone', () => {
    const map = blankMap();
    paint(map, 3, 'rock');
    expect(map).toEqual(blankMap());
  });
});

describe('undo', () => {
  it('goes back one change at a time', () => {
    const first: Draft = { tiles: blankMap(), past: [] };
    const second = change(first, paint(first.tiles, 3, 'rock')), third = change(second, paint(second.tiles, 4, 'key'));
    expect(undo(third)).toEqual(second);
    expect(undo(undo(third))).toEqual(first);
    expect(undo(first)).toEqual(first);
  });
  it('skips changes that change nothing and forgets the oldest', () => {
    let draft: Draft = { tiles: blankMap(), past: [] };
    expect(change(draft, blankMap())).toBe(draft);
    for (let n = 0; n < MOST_UNDO + 10; n++) draft = change(draft, paint(draft.tiles, 3, n % 2 ? 'key' : 'rock'));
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
    const boards = [...readMaps(maps).keys()].slice(0, 20).map(readMap);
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
    expect(checkMap(paint(open, 27, 'rock'), 10_000)).toEqual({ ways: [], sure: false });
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
