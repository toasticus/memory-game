import { describe, expect, it } from 'vitest';
import { CELLS, tryStep, type Tile } from './journey';
import { drag, type Point } from './journeyDrag';
import { edge } from './journeyFences';

const at = (col: number, row: number, dx = 0.5, dy = 0.5): Point => ({ x: col + dx, y: row + dy });
const cell = (col: number, row: number) => row * 8 + col;
/** An open board with the castle at the top left, and trees where asked. */
const open = (trees: number[] = [], more: Record<number, Tile> = {}): Tile[] =>
  Array.from({ length: CELLS }, (_, i): Tile => (i === 0 ? 'castle' : trees.includes(i) ? 'rock' : more[i] ?? 'plain'));
/** The path after the finger went through these points, starting on the castle. */
const through = (ground: { tiles: Tile[]; axe?: boolean; fences?: number[] }, points: Point[], path = [0]) =>
  points.reduce(({ path: p, from }, to) => ({ path: drag(ground, p, from, to), from: to }), { path, from: at(0, 0) }).path;

describe('dragging him', () => {
  it('visits every tile of a fast straight line', () => {
    expect(through({ tiles: open() }, [at(5, 0), at(5, 3)])).toEqual([0, 1, 2, 3, 4, 5, 13, 21, 29]);
  });
  it('steps back one by one along his path', () => {
    const tiles = open(), there = through({ tiles }, [at(3, 0), at(3, 1)]);
    expect(there).toEqual([0, 1, 2, 3, 11]);
    expect(drag({ tiles }, there, at(3, 1), at(3, 0))).toEqual([0, 1, 2, 3]);
    expect([at(3, 0), at(0, 0)].reduce(({ p, from }, to) => ({ p: drag({ tiles }, p, from, to), from: to }), { p: there, from: at(3, 1) }).p).toEqual([0]);
  });
  it('does nothing while the finger only brushes a tile', () => {
    expect(through({ tiles: open() }, [at(1, 0, 0.05)])).toEqual([0]);
  });
  it('goes around a corner that the finger cut, by the way that is open', () => {
    expect(through({ tiles: open([1]) }, [at(1, 1)])).toEqual([0, 8, 9]);
    expect(through({ tiles: open([8]) }, [at(1, 1)])).toEqual([0, 1, 9]);
  });
  it('waits at trees, and goes on when the finger comes to a tile he can enter', () => {
    const tiles = open([2, 10, 18]);
    expect(through({ tiles }, [at(1, 0), at(4, 0)])).toEqual([0, 1]);
    expect(through({ tiles }, [at(1, 0), at(4, 0), at(4, 1), at(1, 1)])).toEqual([0, 1, 9]);
  });
  it('keeps going when the finger slides along the trees beside his way', () => {
    // Trees all along the second row, and the finger a quarter of a tile inside them.
    const tiles = open([8, 9, 10, 11, 12, 13]);
    expect(through({ tiles }, [at(0, 0, 0.5, 0.9), at(1, 1, 0.2, 0.25), at(5, 1, 0.5, 0.25)])).toEqual([0, 1, 2, 3, 4, 5]);
  });
  it('keeps going when the finger slides off the board', () => {
    expect(through({ tiles: open() }, [{ x: 0.5, y: -0.4 }, { x: 4.5, y: -0.6 }])).toEqual([0, 1, 2, 3, 4]);
  });
  it('never uses the axe for a slip, only when the finger is well inside the trees', () => {
    const ground = { tiles: open([1, 9]), axe: true };
    expect(through(ground, [at(1, 0, 0.2)])).toEqual([0]);
    expect(through(ground, [at(1, 0)])).toEqual([0, 1]);
    expect(through({ tiles: open([1, 8]), axe: true }, [{ x: 1.2, y: 1.2 }])).toEqual([0]);
  });
  it('does not go through fences, locks without a key, or straight back over a church', () => {
    expect(through({ tiles: open(), fences: [edge(1, 2)] }, [at(4, 0)])).toEqual([0, 1]);
    expect(through({ tiles: open([], { 2: 'lock' }) }, [at(4, 0)])).toEqual([0, 1]);
    const tiles = open([], { 1: 'church' });
    expect(drag({ tiles }, [0, 1, 2], at(2, 0), at(1, 0))).toEqual([0, 1]);
    expect(through({ tiles }, [at(1, 0), at(2, 0), at(2, 1), at(1, 1), at(1, 0)])).toEqual([0, 1, 2, 10, 9, 1]);
  });
  it('crosses a tile he has visited only by going back', () => {
    const tiles = open(), path = [0, 1, 2, 10, 9];
    expect(drag({ tiles }, path, at(1, 1), at(1, 0))).toEqual(path);
  });
  it('only ever draws legal steps, wherever the finger goes', () => {
    let seed = 7;
    const rand = () => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return seed / 2 ** 32; };
    for (let game = 0; game < 60; game++) {
      const trees = Array.from({ length: 14 }, () => 1 + Math.floor(rand() * 63));
      const ground = { tiles: open(trees, { 20: 'church', 30: 'key', 33: 'lock' }), axe: game % 2 === 0, fences: [edge(1, 2), edge(12, 20)] };
      let path = [0], from = at(0, 0);
      for (let n = 0; n < 60; n++) {
        const to = { x: Math.min(8.4, Math.max(-0.4, from.x + (rand() - 0.45) * 4)), y: Math.min(8.4, Math.max(-0.4, from.y + (rand() - 0.45) * 4)) };
        path = drag(ground, path, from, to);
        from = to;
        const steps = path.every((i, k) => !k || tryStep(ground.tiles, path.slice(0, k), i, ground.axe, ground.fences) === 'ok');
        expect(steps).toBe(true);
      }
    }
  });
});
