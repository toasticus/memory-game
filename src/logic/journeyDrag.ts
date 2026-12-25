import { SIZE, neighbors, tryStep, type Journey } from './journey';

/** Moving the knight by dragging him. The finger is given in tiles from the top left of the board. */

export interface Point { x: number; y: number }
type Ground = Pick<Journey, 'tiles' | 'axe' | 'fences'>;

/** How far into a tile the finger has to be before it counts, so that brushing a corner does nothing. */
const EDGE = 0.12;
/** The same for trees, where he would use up his axe. */
const TREE_EDGE = 0.3;
/** How far beside the tile that was meant the finger may slide. */
const SLIP = 0.35;
/** The longest straight line he walks at once when the finger has got ahead of him. */
const AHEAD = 3;
/** How far apart the points are that are looked at along the finger's way. */
const SAMPLE = 0.12;

/** How far a point is from a tile, 0 inside it. */
function away({ x, y }: Point, i: number): number {
  const dx = x - (i % SIZE), dy = y - Math.floor(i / SIZE);
  return Math.hypot(Math.max(-dx, 0, dx - 1), Math.max(-dy, 0, dy - 1));
}

/** The path with the finger at one point: a step or two on, a step back, or no change where no legal move can be meant. */
function follow({ tiles, axe, fences }: Ground, path: number[], at: Point): number[] {
  const head = path[path.length - 1], before = path[path.length - 2];
  if (path.length > 1 && tiles[head] === 'castle') return path;
  const col = Math.floor(at.x), row = Math.floor(at.y), cell = row * SIZE + col;
  if (cell === head) return path;
  const can = (p: number[], to: number) => tryStep(tiles, p, to, axe, fences) === 'ok';
  const dx = at.x - col, dy = at.y - row, deep = Math.min(dx, 1 - dx, dy, 1 - dy) >= (tiles[cell] === 'rock' ? TREE_EDGE : EDGE);

  if (cell === before) return deep ? path.slice(0, -1) : path;
  if (can(path, cell)) return deep ? [...path, cell] : path;
  // From here on the finger is somewhere he can't go to in one step. He never uses his axe on a guess.
  const guess = (p: number[], to: number) => tiles[to] !== 'rock' && can(p, to);
  if (deep) {
    const across = col - (head % SIZE), down = row - Math.floor(head / SIZE);
    if (Math.abs(across) === 1 && Math.abs(down) === 1) {
      // It cut a corner. If he can go either way around, the finger is closer to the one that was meant.
      const corners = [head + across, head + down * SIZE].filter((c) => guess(path, c) && guess([...path, c], cell)).sort((a, b) => away(at, a) - away(at, b));
      if (corners.length) return [...path, corners[0], cell];
      if (path[path.length - 3] === cell) return path.slice(0, -2);
    } else if (!across || !down) {
      const steps = Math.abs(across + down), by = across ? Math.sign(across) : Math.sign(down) * SIZE;
      if (steps <= AHEAD) {
        let on = path;
        for (let n = 1; n <= steps && on.length; n++) on = guess(on, head + by * n) ? [...on, head + by * n] : [];
        if (on.length) return on;
      }
    }
  }
  // It slid beside the tile that was meant.
  const near = neighbors(head).filter((i) => away(at, i) <= SLIP && away(at, i) < away(at, head) && (i === before || guess(path, i)))
    .sort((a, b) => away(at, a) - away(at, b))[0];
  return near === undefined ? path : near === before ? path.slice(0, -1) : [...path, near];
}

/** The path after the finger went from one point to another in a straight line. Beside the board it counts as on its edge. */
export function drag(ground: Ground, path: number[], from: Point, to: Point): number[] {
  const count = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / SAMPLE));
  const inside = (v: number) => Math.min(SIZE - 0.5, Math.max(0.5, v));
  // Only the last half tile is moved inward, so that the points in between stay where they are.
  const onBoard = (v: number) => (v < 0 || v >= SIZE ? inside(v) : v);
  let now = path;
  for (let n = 1; n <= count; n++) {
    now = follow(ground, now, { x: onBoard(from.x + ((to.x - from.x) * n) / count), y: onBoard(from.y + ((to.y - from.y) * n) / count) });
  }
  return now;
}
