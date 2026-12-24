import { CELLS, SIZE, neighbors, startOf, type Tile } from './journey';

/** A quick solver for boards without energy, for the map editor and for making maps (tools/journey). */

/** Tiles as numbers, which is a lot quicker. */
export type Codes = Int8Array;
export const TILES: Tile[] = ['plain', 'rock', 'start', 'castle', 'shovel', 'hole', 'key', 'lock', 'sword', 'candle', 'garlic', 'zombie', 'ghost', 'vampire'];
export const PLAIN = 0, ROCK = 1, START = 2, CASTLE = 3, SHOVEL = 4, HOLE = 5, KEY = 6, LOCK = 7, SWORD = 8, CANDLE = 9, GARLIC = 10, ZOMBIE = 11, GHOST = 12, VAMPIRE = 13;
export const toFoe = (code: number) => code >= ZOMBIE;

/** What he carries is one bit each: shovel 1, key 2, sword 4, candle 8, garlic 16. By tile: what it takes, gives and uses up. */
export const NEEDS = [0, 0, 0, 0, 0, 1, 0, 2, 0, 0, 0, 4, 8, 20];
export const GIVES = [0, 0, 0, 0, 1, 0, 2, 0, 4, 8, 16, 0, 0, 0];
export const USES = [0, 0, 0, 0, 0, 1, 0, 2, 0, 0, 0, 0, 0, 0];
/** His pack after stepping onto a tile, or -1 if he can't. The same rules as `enter`. */
export const step = (pack: number, code: number) =>
  ((pack & NEEDS[code]) !== NEEDS[code] || (pack & GIVES[code]) ? -1 : (pack | GIVES[code]) & ~USES[code]);

export const NEIGHBORS = Array.from({ length: CELLS }, (_, i) => neighbors(i));
export const beside = (a: number, b: number) => NEIGHBORS[a].includes(b);

// The solver keeps the tiles still to visit as bits in two halves, so that a check of the whole board takes a few operations.
const BESIDE_LO = new Int32Array(CELLS), BESIDE_HI = new Int32Array(CELLS);
NEIGHBORS.forEach((ns, i) => ns.forEach((j) => { if (j < 32) BESIDE_LO[i] |= 1 << j; else BESIDE_HI[i] |= 1 << (j - 32); }));
export const lowBit = (i: number) => (i < 32 ? 1 << i : 0), highBit = (i: number) => (i < 32 ? 0 : 1 << (i - 32));
/** The last column, whose bits must not spill into the next row. */
const EDGE = 0x80808080 | 0;

/** Every tile that hangs together with one, among the tiles given. */
export function spread(lo: number, hi: number, from: number): [number, number] {
  let rlo = lowBit(from), rhi = highBit(from);
  for (;;) {
    const glo = (rlo | ((rlo & ~EDGE) << 1) | ((rlo >>> 1) & ~EDGE) | (rlo << SIZE) | (rlo >>> SIZE) | (rhi << 24)) & lo;
    const ghi = (rhi | ((rhi & ~EDGE) << 1) | ((rhi >>> 1) & ~EDGE) | (rhi << SIZE) | (rhi >>> SIZE) | (glo >>> 24)) & hi;
    if (glo === rlo && ghi === rhi) return [rlo, rhi];
    rlo = glo;
    rhi = ghi;
  }
}

/** False when some tile left to visit can no longer be passed through on the way to the castle. The tiles left are bits, without the one he stands on. */
export function hopeful(lo: number, hi: number, at: number, castle: number): boolean {
  // Ways into each tile from the west, east, north and south, counting the tile he stands on.
  const alo = lo | lowBit(at), ahi = hi | highBit(at);
  const wlo = (alo & ~EDGE) << 1, elo = (alo >>> 1) & ~EDGE, nlo = alo << SIZE, slo = (alo >>> SIZE) | (ahi << 24);
  const whi = (ahi & ~EDGE) << 1, ehi = (ahi >>> 1) & ~EDGE, nhi = (ahi << SIZE) | (alo >>> 24), shi = ahi >>> SIZE;
  const mlo = lo & ~lowBit(castle), mhi = hi & ~highBit(castle);
  // Every tile but the castle needs a way in and a way out.
  if (mlo & ~((wlo & elo) | (nlo & slo) | ((wlo | elo) & (nlo | slo)))) return false;
  if (mhi & ~((whi & ehi) | (nhi & shi) | ((whi | ehi) & (nhi | shi)))) return false;
  // He has to go next to a tile beside him with only two ways, so there can't be more than one.
  const flo = mlo & BESIDE_LO[at] & ~((wlo & elo & (nlo | slo)) | (nlo & slo & (wlo | elo)));
  const fhi = mhi & BESIDE_HI[at] & ~((whi & ehi & (nhi | shi)) | (nhi & shi & (whi | ehi)));
  if ((flo && fhi) || (flo & (flo - 1)) || (fhi & (fhi - 1))) return false;
  // All of them have to hang together: spread from his tile until nothing changes.
  let rlo = BESIDE_LO[at] & lo, rhi = BESIDE_HI[at] & hi;
  for (;;) {
    const glo = (rlo | ((rlo & ~EDGE) << 1) | ((rlo >>> 1) & ~EDGE) | (rlo << SIZE) | (rlo >>> SIZE) | (rhi << 24)) & lo;
    const ghi = (rhi | ((rhi & ~EDGE) << 1) | ((rhi >>> 1) & ~EDGE) | (rhi << SIZE) | (rhi >>> SIZE) | (glo >>> 24)) & hi;
    if (glo === rlo && ghi === rhi) return rlo === (lo | 0) && rhi === (hi | 0);
    rlo = glo;
    rhi = ghi;
  }
}

/** Ways home from the start, which can be the castle itself, at most `limit` of them. `sure` is false when it gave up after `effort` positions, so there may be more. */
export function waysHome(tiles: Codes, start: number, castle: number, limit: number, effort: number): { ways: number[][]; sure: boolean } {
  const found: number[][] = [], way = [start];
  let lo = 0, hi = 0, positions = 0;
  tiles.forEach((code, i) => { if (code !== ROCK && (i !== start || i === castle)) { lo |= lowBit(i); hi |= highBit(i); } });
  const go = (lo: number, hi: number, at: number, pack: number) => {
    positions++;
    for (const to of NEIGHBORS[at]) {
      const bitLo = lowBit(to), bitHi = highBit(to);
      if (!(lo & bitLo) && !(hi & bitHi)) continue;
      const restLo = lo & ~bitLo, restHi = hi & ~bitHi;
      if (to === castle) {
        if (!restLo && !restHi) found.push([...way, to]);
        continue;
      }
      const after = step(pack, tiles[to]);
      if (after < 0 || !hopeful(restLo, restHi, to, castle)) continue;
      way.push(to);
      go(restLo, restHi, to, after);
      way.pop();
      if (found.length >= limit || positions > effort) return;
    }
  };
  go(lo, hi, start, 0);
  return { ways: found, sure: positions <= effort };
}

/** What a map from the editor comes to: up to two ways home. Not `sure` when it is too open to try everything. */
export interface MapCheck { ways: number[][]; sure: boolean }
export function checkMap(tiles: Tile[], effort = 2_000_000): MapCheck {
  const { ways, sure } = waysHome(Int8Array.from(tiles, (t) => TILES.indexOf(t)), startOf(tiles), tiles.indexOf('castle'), 2, effort);
  return { ways, sure: sure || ways.length > 1 };
}

/** A board with one of its trees cut down. */
export function cutDown(tiles: Codes, tree: number): Codes {
  const out = tiles.slice();
  out[tree] = PLAIN;
  return out;
}
/**
 * Up to two ways home on a map where he has to use his axe once. A tree he cuts is one more tile to walk through, so it
 * comes down to trying the map without each of its trees. A round trip on a board like this always has an even number of
 * steps, so on a map with an odd number of open tiles the axe is needed, and on all others it only does harm.
 */
export function axeWays(tiles: Codes, effort = 300_000): MapCheck {
  const castle = tiles.indexOf(CASTLE), ways: number[][] = [];
  let sure = true;
  for (let tree = 0; tree < CELLS && ways.length < 2; tree++) {
    if (tiles[tree] !== ROCK) continue;
    const found = waysHome(cutDown(tiles, tree), castle, castle, 2 - ways.length, effort);
    ways.push(...found.ways);
    sure &&= found.sure;
  }
  return { ways, sure: sure || ways.length > 1 };
}
