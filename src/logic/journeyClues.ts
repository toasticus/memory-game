import type { Journey } from './journey';

/** Pieces of the right path that he can ask to see, a gentle one first. */

/** The middle of the path, or its beginning. */
export type ClueKind = 'middle' | 'start';
/** In the order he gets them. */
export const CLUES: ClueKind[] = ['middle', 'start'];
/** How many tiles each one shows. */
export const CLUE_TILES = 8;

/** The tiles of a clue, one beside the other. The beginning also has the castle, which he leaves from. */
export function clueTiles({ solution }: Pick<Journey, 'solution'>, kind: ClueKind): number[] {
  if (kind === 'start') return solution.slice(0, CLUE_TILES + 1);
  const from = Math.max(0, Math.floor((solution.length - CLUE_TILES) / 2));
  return solution.slice(from, from + CLUE_TILES);
}
