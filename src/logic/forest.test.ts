import { describe, expect, it } from 'vitest';
import { MOST_OVER, TILE, fits, growForest } from './forest';
import { CELLS, SIZE, type Tile } from './journey';
import { readMap } from './journeyEditor';
import { readMaps } from './journeyMaps';
import maps from './journeyHardMaps.txt?raw';

const boards = [...readMaps(maps).keys()].filter((_, n) => n % 8 === 0).map(readMap);
const tileOf = (x: number, y: number) => Math.floor(y / TILE) * SIZE + Math.floor(x / TILE);

describe('growForest', () => {
  it('keeps every tree over blocked tiles, apart from a bit of its top', () => {
    for (const tiles of boards) for (const tree of growForest(tiles)) expect(fits(tree, (i) => tiles[i] === 'rock')).toBe(true);
  });
  it('plants at least three trees on each blocked tile', () => {
    for (const tiles of boards) {
      const counts = Array(CELLS).fill(0);
      for (const { x, y } of growForest(tiles)) counts[tileOf(x, y - 1)]++;
      tiles.forEach((t, i) => { if (t === 'rock') expect(counts[i]).toBeGreaterThanOrEqual(3); else expect(counts[i]).toBe(0); });
    }
  });
  it('draws lower trees later, with evergreens at the top and leafy ones at the bottom', () => {
    const trees = growForest(Array<Tile>(CELLS).fill('rock'));
    trees.slice(1).forEach((tree, n) => expect(tree.y).toBeGreaterThanOrEqual(trees[n].y));
    expect(trees.filter((t) => t.y < TILE).some((t) => t.leafy)).toBe(false);
    expect(trees.filter((t) => t.y > (SIZE - 1) * TILE).every((t) => t.leafy)).toBe(true);
  });
});

describe('fits', () => {
  const tree = { x: 150, y: 190, width: 40, height: 60, leafy: false, tone: 0 }, blocked = (i: number) => i === 9;
  it('lets only the top of a tree reach into an open tile', () => {
    expect(fits(tree, blocked)).toBe(true);
    expect(fits({ ...tree, height: 90 + MOST_OVER }, blocked)).toBe(true);
    expect(fits({ ...tree, height: 91 + MOST_OVER }, blocked)).toBe(false);
    expect(fits({ ...tree, x: 110 }, blocked)).toBe(false);
    expect(fits({ ...tree, x: 190 }, blocked)).toBe(false);
    expect(fits({ ...tree, y: 205 }, blocked)).toBe(false);
    expect(fits({ ...tree, x: 190 }, (i) => i === 9 || i === 10)).toBe(true);
  });
});
