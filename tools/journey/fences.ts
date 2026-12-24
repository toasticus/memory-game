import { CELLS } from '../../src/logic/journey';
import { edge, endsOf } from '../../src/logic/journeyFences';
import { CASTLE, NEIGHBORS, ROCK, step, type Codes } from '../../src/logic/journeySolver';

/**
 * Picks fences for a map. A false way is interesting when he meets things in a different order than on the right way, and
 * dull when the order is right but he used the empty tiles wrongly. Fences should take away the dull ones and leave the
 * interesting ones.
 */

/** Fences that touch each other, at most. */
export const LONGEST_RUN = 3;
/** The share of the interesting false ways that all fences of a map may take away together. */
export const MOST_LOST = 0.15;

/** The tiles still to visit can all be passed through on the way to the castle. `beside` has the tiles he can step to from each. */
function hopeful(beside: number[][], left: Uint8Array, todo: number, at: number, castle: number): boolean {
  let forced = 0;
  for (let i = 0; i < CELLS; i++) {
    if (!left[i] || i === castle) continue;
    let ways = 0, next = false;
    for (const j of beside[i]) if (j === at) { ways++; next = true; } else if (left[j]) ways++;
    if (ways < 2 || (next && ways === 2 && ++forced > 1)) return false;
  }
  const seen = new Uint8Array(CELLS), stack = [at];
  let count = 0;
  while (stack.length) for (const j of beside[stack.pop()!]) if (left[j] && !seen[j]) { seen[j] = 1; count++; if (j !== castle) stack.push(j); }
  return count === todo;
}

export interface FalseWays {
  /** Every wrong order in which he can meet things before he sees that he is stuck, as strings of one letter for each. */
  orders: Set<string>;
  /** Positions off the right way with everything met in the right order so far. */
  dull: number;
  /** All positions he can get to. */
  positions: number;
}

/** What can go wrong for a player who sees dead ends and tiles he cut off. */
export function falseWays(tiles: Codes, solution: number[], fences: Iterable<number> = []): FalseWays {
  const closed = new Set(fences), castle = solution[0], left = new Uint8Array(CELLS);
  const beside = NEIGHBORS.map((near, i) => near.filter((j) => !closed.has(edge(i, j))));
  solution.forEach((i) => { left[i] = 1; });
  const letter = (i: number) => (tiles[i] > CASTLE ? String.fromCharCode(48 + i) : ''), right = solution.map(letter).join('');
  const out: FalseWays = { orders: new Set(), dull: 0, positions: 0 };
  const go = (at: number, todo: number, pack: number, order: string, on: boolean, n: number) => {
    out.positions++;
    if (!right.startsWith(order)) out.orders.add(order); else if (!on) out.dull++;
    if (todo === 1) return;
    for (const to of beside[at]) {
      if (!left[to] || to === castle) continue;
      const after = step(pack, tiles[to]);
      if (after < 0) continue;
      left[to] = 0;
      if (hopeful(beside, left, todo - 1, to, castle)) go(to, todo - 1, after, order + letter(to), on && solution[n + 1] === to, n + 1);
      left[to] = 1;
    }
  };
  go(castle, solution.length - 1, 0, '', true, 0);
  return out;
}

/** The longest of the wrong orders: those that aren't just the beginning of another. */
export const whole = (orders: Set<string>) => {
  const begun = new Set<string>();
  for (const o of orders) for (let n = 1; n < o.length; n++) begun.add(o.slice(0, n));
  return [...orders].filter((o) => !begun.has(o));
};

/** How many fences hang together with one. */
export function runOf(fences: Iterable<number>, fence: number): number {
  const all = new Set(fences), run = new Set([fence]), stack = [fence];
  while (stack.length) {
    const ends = endsOf(stack.pop()!).map(String);
    for (const other of all) if (!run.has(other) && endsOf(other).some((e) => ends.includes(String(e)))) { run.add(other); stack.push(other); }
  }
  return run.size;
}

/** How many interesting false ways may go. A map with only a few of them keeps them all. */
export const mayLose = (count: number) => Math.floor(count * MOST_LOST);

/** Edges in the open: with nothing blocked at either end, so that a fence there breaks up an empty area. */
const inTheOpen = (tiles: Codes, fence: number) => endsOf(fence).every(([col, row]) =>
  [[-1, -1], [0, -1], [-1, 0], [0, 0]].every(([x, y]) => col + x >= 0 && col + x < 8 && row + y >= 0 && row + y < 8 && tiles[(row + y) * 8 + col + x] !== ROCK));

/** The best places for up to `most` fences, fewer if there are no more good ones. */
export function pickFences(tiles: Codes, solution: number[], most: number): number[] {
  const used = new Set(solution.slice(1).map((to, n) => edge(solution[n], to)));
  const places = NEIGHBORS.flatMap((near, i) => near.filter((j) => j > i && tiles[i] !== ROCK && tiles[j] !== ROCK).map((j) => edge(i, j))).filter((e) => !used.has(e));
  const before = falseWays(tiles, solution), ways = whole(before.orders), allowed = mayLose(ways.length);
  interface Try { fences: number[]; score: number }
  let tries: Try[] = [{ fences: [], score: 0 }], best = tries[0];
  for (let n = 0; n < most; n++) {
    const next = new Map<string, Try>();
    for (const { fences } of tries) for (const place of places) {
      if (fences.includes(place) || runOf(fences, place) > LONGEST_RUN) continue;
      const all = [...fences, place].sort((a, b) => a - b), key = all.join();
      if (next.has(key)) continue;
      const after = falseWays(tiles, solution, all), lost = ways.filter((o) => !after.orders.has(o)).length;
      if (lost > allowed) continue;
      const score = (before.positions - after.positions) / before.positions + (before.dull - after.dull) / Math.max(1, before.dull)
        - 1.5 * (lost / Math.max(1, ways.length)) + 0.03 * all.filter((e) => inTheOpen(tiles, e)).length;
      next.set(key, { fences: all, score });
    }
    tries = [...next.values()].sort((a, b) => b.score - a.score).slice(0, 3);
    // Every fence has to be worth it.
    if (!tries.length || tries[0].score < best.score + 0.01) break;
    best = tries[0];
  }
  return best.fences;
}
