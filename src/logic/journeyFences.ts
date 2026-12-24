import { CELLS, SIZE } from './journey';

/** Fences on the edges between tiles, which he can't cross. They never stand on the way home, so they can't change the solution. */

/** The edge between two tiles beside each other, as one number. */
export const edge = (a: number, b: number) => Math.min(a, b) * CELLS + Math.max(a, b);
/** The tiles on both sides of an edge. The first one is on the left or above. */
export const sidesOf = (fence: number): [number, number] => [Math.floor(fence / CELLS), fence % CELLS];

/** "D2r" is the fence on the right side of column D, row 2, and "D2d" the one below it. */
export function fenceText(fence: number): string {
  const [a, b] = sidesOf(fence);
  return `${String.fromCharCode(65 + (a % SIZE))}${Math.floor(a / SIZE) + 1}${b === a + 1 ? 'r' : 'd'}`;
}
export function readFence(text: string): number {
  const a = (Number(text[1]) - 1) * SIZE + text.charCodeAt(0) - 65;
  return edge(a, text[2] === 'r' ? a + 1 : a + SIZE);
}

/** The corners of the board where a fence begins and ends, as column and row. */
export function endsOf(fence: number): [[number, number], [number, number]] {
  const [a, b] = sidesOf(fence), col = a % SIZE, row = Math.floor(a / SIZE);
  return b === a + 1 ? [[col + 1, row], [col + 1, row + 1]] : [[col, row + 1], [col + 1, row + 1]];
}
