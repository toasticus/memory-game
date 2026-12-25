import type { Tile } from './journey';
import { canWrite, mapText } from './journeyEditor';

/** A name of five letters for each map, to talk about them. There are no vowels, so that none of them is a word. */
const LETTERS = 'BCDFGHJKLMNPQRSTVWXZ';
export const CODE_LENGTH = 5;

/** The name of a map given as its 64 letters. It is worked out from them, so a map keeps it wherever it is shown. */
export function mapName(map: string): string {
  let h = 2166136262;
  for (let i = 0; i < map.length; i++) h = Math.imul(h ^ map.charCodeAt(i), 16777619);
  let n = (h >>> 0) % LETTERS.length ** CODE_LENGTH, name = '';
  for (let k = 0; k < CODE_LENGTH; k++) {
    name = LETTERS[n % LETTERS.length] + name;
    n = Math.floor(n / LETTERS.length);
  }
  return name;
}

/** The name of a board, or null for one from an old version with tiles that have no letters. */
export const boardName = (tiles: Tile[]) => (canWrite(tiles) ? mapName(mapText(tiles).replaceAll('\n', '')) : null);
