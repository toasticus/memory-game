import { CELLS, SIZE, type Tile } from './journey';

/** The map being drawn in the editor. */

/** What can be painted, in the order of the palette. */
export const PALETTE: Tile[] = [
  'plain', 'rock', 'key', 'lock', 'shovel', 'hole', 'castle',
  'sword', 'candle', 'garlic', 'zombie', 'ghost', 'vampire',
];
/** A map has at most one of each of these. */
const SINGLE: Tile[] = ['castle', 'sword', 'candle', 'garlic', 'zombie', 'ghost', 'vampire'];
export const isSingle = (tile: Tile) => SINGLE.includes(tile);

/** An empty map with only the castle. */
export function blankMap(): Tile[] {
  const tiles = Array<Tile>(CELLS).fill('plain');
  tiles[CELLS - SIZE / 2 - 1] = 'castle';
  return tiles;
}

/** An older map with the rules of today: the candle takes the place of the shield, and he sets out from the castle. */
export const modern = (tiles: Tile[]): Tile[] => {
  const start: Tile = tiles.includes('castle') ? 'plain' : 'castle';
  return tiles.map((t) => (t === 'shield' ? 'candle' : t === 'start' ? start : t));
};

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
  plain: '.', rock: '#', start: 'S', castle: 'C', shovel: 'v', hole: 'o', key: 'k', lock: 'l', sword: 'd', candle: 'c', garlic: 'g', zombie: 'Z', ghost: 'G', vampire: 'V',
};
/** Whether every tile has a letter, which those of older boards don't. */
export const canWrite = (tiles: Tile[]) => tiles.every((t) => LETTERS[t]);
/** The map as eight lines of letters, to paste into a message. */
export const mapText = (tiles: Tile[]) =>
  Array.from({ length: SIZE }, (_, row) => tiles.slice(row * SIZE, (row + 1) * SIZE).map((t) => LETTERS[t]).join('')).join('\n');

/** The other way around. Line breaks don't matter. */
export function readMap(text: string): Tile[] {
  const kinds = Object.fromEntries(Object.entries(LETTERS).map(([tile, letter]) => [letter, tile as Tile]));
  return text.replace(/\s/g, '').split('').map((letter) => kinds[letter]);
}

const MAP_KEY = 'herosJourney.map', PAST_KEY = 'herosJourney.mapPast';
/** How many changes can be undone. */
export const MOST_UNDO = 50;
/** The map and what it was before each change, oldest first. */
export interface Draft { tiles: Tile[]; past: Tile[][] }

const isMap = (tiles: unknown): tiles is Tile[] =>
  Array.isArray(tiles) && tiles.length === CELLS && tiles.every((t) => PALETTE.includes(t)) && SINGLE.every((one) => tiles.filter((t) => t === one).length < 2);

/** A changed map that can be undone back to the one before. */
export function change(draft: Draft, tiles: Tile[]): Draft {
  if (tiles.every((t, i) => t === draft.tiles[i])) return draft;
  return { tiles, past: [...draft.past, draft.tiles].slice(-MOST_UNDO) };
}
export const undo = ({ tiles, past }: Draft): Draft => (past.length ? { tiles: past[past.length - 1], past: past.slice(0, -1) } : { tiles, past });

/** The last map edited, or a blank one. */
export function savedDraft(): Draft {
  const read = (key: string): unknown => { try { return JSON.parse(localStorage.getItem(key) ?? 'null'); } catch { return null; } };
  const saved = [read(MAP_KEY)].concat(read(PAST_KEY) ?? []).map((map) => (Array.isArray(map) ? modern(map) : map));
  return { tiles: isMap(saved[0]) ? saved[0] : blankMap(), past: saved.slice(1).filter(isMap) };
}
export function saveDraft({ tiles, past }: Draft) {
  try {
    localStorage.setItem(MAP_KEY, JSON.stringify(tiles));
    localStorage.setItem(PAST_KEY, JSON.stringify(past));
  } catch { /* private mode */ }
}
