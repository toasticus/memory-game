import { CELLS, SIZE, type Tile } from './journey';

/** The map being drawn in the editor. It is played without energy. */

/** What can be painted, in the order of the palette. */
export const PALETTE: Tile[] = [
  'plain', 'rock', 'key', 'lock', 'shovel', 'hole', 'start',
  'sword', 'shield', 'garlic', 'zombie', 'ghost', 'vampire', 'castle',
];
/** A map has at most one of each of these. */
const SINGLE: Tile[] = ['start', 'castle', 'sword', 'shield', 'garlic', 'zombie', 'ghost', 'vampire'];
export const isSingle = (tile: Tile) => SINGLE.includes(tile);

/** An empty map with the hero beside his castle. */
export function blankMap(): Tile[] {
  const tiles = Array<Tile>(CELLS).fill('plain');
  tiles[CELLS - SIZE / 2 - 1] = 'castle';
  tiles[CELLS - SIZE / 2] = 'start';
  return tiles;
}

/** Paints a tile. If there can only be one of it, it moves there. */
export function paint(tiles: Tile[], i: number, tile: Tile): Tile[] {
  if (tiles[i] === tile) return tiles;
  const out = isSingle(tile) ? tiles.map((t) => (t === tile ? 'plain' : t)) : tiles.slice();
  out[i] = tile;
  return out;
}

/** The tiles from one to another in a straight line, so that a quick drag leaves no gaps. */
export function line(from: number, to: number): number[] {
  const row = Math.floor(from / SIZE), col = from % SIZE, down = Math.floor(to / SIZE) - row, across = (to % SIZE) - col;
  const steps = Math.max(Math.abs(down), Math.abs(across), 1);
  return Array.from({ length: steps + 1 }, (_, n) => (row + Math.round((down * n) / steps)) * SIZE + col + Math.round((across * n) / steps));
}

const LETTERS: Partial<Record<Tile, string>> = {
  plain: '.', rock: '#', start: 'S', castle: 'C', shovel: 'v', hole: 'o', key: 'k', lock: 'l', sword: 'd', shield: 'p', garlic: 'g', zombie: 'Z', ghost: 'G', vampire: 'V',
};
/** The map as eight lines of letters, to paste into a message. */
export const mapText = (tiles: Tile[]) =>
  Array.from({ length: SIZE }, (_, row) => tiles.slice(row * SIZE, (row + 1) * SIZE).map((t) => LETTERS[t]).join('')).join('\n');

const MAP_KEY = 'herosJourney.map';
/** The last map edited, or a blank one. */
export function savedMap(): Tile[] {
  try {
    const tiles = JSON.parse(localStorage.getItem(MAP_KEY) ?? 'null') as Tile[] | null;
    const valid = Array.isArray(tiles) && tiles.length === CELLS && tiles.every((t) => PALETTE.includes(t))
      && SINGLE.every((one) => tiles.filter((t) => t === one).length < 2);
    return valid ? tiles : blankMap();
  } catch { return blankMap(); }
}
export function saveMap(tiles: Tile[]) {
  try { localStorage.setItem(MAP_KEY, JSON.stringify(tiles)); } catch { /* private mode */ }
}
