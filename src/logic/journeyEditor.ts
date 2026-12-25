import { CELLS, SIZE, type Tile } from './journey';
import { edge, endsOf, fenceText } from './journeyFences';

/** The map being drawn in the editor. */

/** A fence goes on an edge and everything else on a tile. */
export type Brush = Tile | 'fence';
/** What can be painted, in the order of the palette. */
export const PALETTE: Brush[] = [
  'plain', 'rock', 'fence', 'key', 'lock', 'shovel', 'hole', 'castle',
  'church', 'sword', 'candle', 'garlic', 'zombie', 'ghost', 'vampire',
];
/** A map has at most one of each of these. */
const SINGLE: Tile[] = ['castle', 'sword', 'candle', 'garlic', 'zombie', 'ghost', 'vampire'];
export const isSingle = (tile: Brush) => (SINGLE as Brush[]).includes(tile);

/** Every edge between two tiles. */
const EDGES = Array.from({ length: CELLS }, (_, i) => [...(i % SIZE < SIZE - 1 ? [edge(i, i + 1)] : []), ...(i < CELLS - SIZE ? [edge(i, i + SIZE)] : [])]).flat();
/** The edge whose middle is closest to a point on the board, given in tiles from the top left. The outer border has none. */
export function nearestEdge(x: number, y: number): number {
  const away = (fence: number) => { const [[c1, r1], [c2, r2]] = endsOf(fence); return Math.hypot((c1 + c2) / 2 - x, (r1 + r2) / 2 - y); };
  return EDGES.reduce((best, fence) => (away(fence) < away(best) ? fence : best));
}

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
  church: 'H', plain: '.', rock: '#', start: 'S', castle: 'C', shovel: 'v', hole: 'o', key: 'k', lock: 'l', sword: 'd', candle: 'c', garlic: 'g', zombie: 'Z', ghost: 'G', vampire: 'V',
};
/** Whether every tile has a letter, which those of older boards don't. */
export const canWrite = (tiles: Tile[]) => tiles.every((t) => LETTERS[t]);
/** The map as eight lines of letters, to paste into a message. */
export const mapText = (tiles: Tile[]) =>
  Array.from({ length: SIZE }, (_, row) => tiles.slice(row * SIZE, (row + 1) * SIZE).map((t) => LETTERS[t]).join('')).join('\n');

/** The same with a line for the fences, if there are any, and one for the axe. */
export const planText = ({ tiles, fences, axe }: Plan) =>
  mapText(tiles) + (fences.length ? `\nFences: ${[...fences].sort((a, b) => a - b).map(fenceText).join(' ')}` : '') + (axe ? '\nAxe: yes' : '');

/** The other way around. Line breaks don't matter. */
export function readMap(text: string): Tile[] {
  const kinds = Object.fromEntries(Object.entries(LETTERS).map(([tile, letter]) => [letter, tile as Tile]));
  return text.replace(/\s/g, '').split('').map((letter) => kinds[letter]);
}

const MAP_KEY = 'herosJourney.map', PAST_KEY = 'herosJourney.mapPast';
/** How many changes can be undone. */
export const MOST_UNDO = 50;
/** A map with its fences, and whether he sets out with his axe. */
export interface Plan { tiles: Tile[]; fences: number[]; axe: boolean }
/** The map and what it was before each change, oldest first. */
export interface Draft extends Plan { past: Plan[] }

/** Puts a fence on an edge, or takes away the one that stands there. */
export const toggleFence = (fences: number[], fence: number) => (fences.includes(fence) ? fences.filter((f) => f !== fence) : [...fences, fence]);

const isMap = (tiles: unknown): tiles is Tile[] =>
  Array.isArray(tiles) && tiles.length === CELLS && tiles.every((t) => t !== 'fence' && PALETTE.includes(t)) && SINGLE.every((one) => tiles.filter((t) => t === one).length < 2);

/** A changed map that can be undone back to the one before. */
export function change(draft: Draft, { tiles = draft.tiles, fences = draft.fences, axe = draft.axe }: Partial<Plan>): Draft {
  if (axe === draft.axe && tiles.every((t, i) => t === draft.tiles[i]) && fences.length === draft.fences.length && fences.every((f) => draft.fences.includes(f))) return draft;
  return { tiles, fences, axe, past: [...draft.past, { tiles: draft.tiles, fences: draft.fences, axe: draft.axe }].slice(-MOST_UNDO) };
}
export const undo = ({ past, ...now }: Draft): Draft => (past.length ? { ...past[past.length - 1], past: past.slice(0, -1) } : { ...now, past });

/** A saved map. Before 2.3 it was only a list of tiles, and before 2.5 it had no axe. */
function readPlan(saved: unknown): Plan | null {
  const { tiles, fences, axe } = Array.isArray(saved) ? { tiles: saved, fences: [], axe: false } : ((saved ?? {}) as Partial<Plan>);
  const now = Array.isArray(tiles) ? modern(tiles) : tiles;
  return isMap(now) ? { tiles: now, fences: Array.isArray(fences) ? fences.filter((f) => EDGES.includes(f)) : [], axe: axe === true } : null;
}

/** The last map edited, or a blank one. */
export function savedDraft(): Draft {
  const read = (key: string): unknown => { try { return JSON.parse(localStorage.getItem(key) ?? 'null'); } catch { return null; } };
  const past = read(PAST_KEY);
  return { ...(readPlan(read(MAP_KEY)) ?? { tiles: blankMap(), fences: [], axe: false }), past: (Array.isArray(past) ? past : []).map(readPlan).filter((p) => p !== null) };
}
export function saveDraft({ past, ...now }: Draft) {
  try {
    localStorage.setItem(MAP_KEY, JSON.stringify(now));
    localStorage.setItem(PAST_KEY, JSON.stringify(past));
  } catch { /* private mode */ }
}
