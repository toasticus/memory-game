import { CELLS } from '../../src/logic/journey';
import { edge, endsOf } from '../../src/logic/journeyFences';
import { CASTLE, NEIGHBORS, ROCK, step, type Codes } from '../../src/logic/journeySolver';

/**
 * Picks fences for a map. A false way is interesting when he meets things in a different order than on the right way, and
 * dull when the order is right but he used the empty tiles wrongly. On hard maps fences only take away dull ones. On medium
 * and easy maps they may take some of the interesting ones too, and break up big empty areas.
 */

/** Fences that touch each other, at most. */
export const LONGEST_RUN = 3;
/** So many moves at the start of an easy map can't leave a dead end, so that nobody has to go all the way back for it. */
export const SAFE_MOVES = 3;
/** The fewest ways to make those moves. */
export const OPENINGS = 2;

/** The tiles he can step to from each tile. */
const besides = (fences: number[]) => {
  const closed = new Set(fences);
  return NEIGHBORS.map((near, i) => near.filter((j) => !closed.has(edge(i, j))));
};

/** The tiles still to visit can all be passed through on the way to the castle. */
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

/** No area is left with a single entrance, which he couldn't get into and out of again. */
function noPockets(beside: number[][], left: Uint8Array, at: number, castle: number): boolean {
  const seen = new Uint8Array(CELLS), stack: number[] = [];
  for (let gate = 0; gate < CELLS; gate++) {
    if (!left[gate] || gate === castle) continue;
    seen.fill(0);
    seen[gate] = 1;
    // Without the gate, everything has to hang together with his tile or with the castle.
    for (const from of [at, castle]) {
      if (seen[from]) continue;
      seen[from] = 1;
      stack.push(from);
      while (stack.length) for (const j of beside[stack.pop()!]) if (left[j] && !seen[j]) { seen[j] = 1; stack.push(j); }
    }
    if (left.some((l, i) => l && !seen[i])) return false;
  }
  return true;
}

export interface FalseWays {
  /** Every wrong order in which he can meet things, as strings of one letter for each, with the last step he can get to in it. */
  orders: Map<string, number>;
  /** Positions off the right way with everything met in the right order so far. */
  dull: number;
  /** All positions he can get to. */
  positions: number;
}

/**
 * What can go wrong for a player who sees dead ends and tiles he cut off. A `skilled` one also sees areas with a single
 * entrance, and looks one move ahead.
 */
export function falseWays(tiles: Codes, solution: number[], fences: number[] = [], skilled = false): FalseWays {
  const castle = solution[0], left = new Uint8Array(CELLS), beside = besides(fences);
  solution.forEach((i) => { left[i] = 1; });
  const letter = (i: number) => (tiles[i] > CASTLE ? String.fromCharCode(48 + i) : ''), right = solution.map(letter).join('');
  const out: FalseWays = { orders: new Map(), dull: 0, positions: 0 };
  const fine = (at: number, todo: number) => hopeful(beside, left, todo, at, castle) && (!skilled || noPockets(beside, left, at, castle));
  /** Whether some move from a tile isn't plainly wrong. */
  const goesOn = (at: number, todo: number, pack: number) => beside[at].some((to) => {
    if (!left[to] || to === castle || step(pack, tiles[to]) < 0) return false;
    left[to] = 0;
    const ok = fine(to, todo - 1);
    left[to] = 1;
    return ok;
  });
  const go = (at: number, todo: number, pack: number, order: string, on: boolean, n: number) => {
    out.positions++;
    if (!right.startsWith(order)) out.orders.set(order, Math.max(n, out.orders.get(order) ?? 0)); else if (!on) out.dull++;
    if (todo === 1) return;
    for (const to of beside[at]) {
      if (!left[to] || to === castle) continue;
      const after = step(pack, tiles[to]);
      if (after < 0) continue;
      left[to] = 0;
      if (fine(to, todo - 1) && (!skilled || todo === 2 || goesOn(to, todo - 1, after))) go(to, todo - 1, after, order + letter(to), on && solution[n + 1] === to, n + 1);
      left[to] = 1;
    }
  };
  go(castle, solution.length - 1, 0, '', true, 0);
  return out;
}

/** The wrong orders that aren't just the beginning of another. */
export function whole(orders: Map<string, number>): string[] {
  const begun = new Set<string>();
  for (const o of orders.keys()) for (let n = 1; n < o.length; n++) begun.add(o.slice(0, n));
  return [...orders.keys()].filter((o) => !begun.has(o));
}

/** The ways to make the first moves: how many are fine, and how many leave a tile with a single open side on the way. */
export function openings(tiles: Codes, castle: number, fences: number[], moves: number): { fine: number; dead: number } {
  const left = Uint8Array.from(tiles, (code) => (code === ROCK ? 0 : 1)), beside = besides(fences), out = { fine: 0, dead: 0 };
  const go = (at: number, n: number, pack: number) => {
    if (n > moves) { out.fine++; return; }
    for (const to of beside[at]) {
      if (!left[to] || to === castle) continue;
      const after = step(pack, tiles[to]);
      if (after < 0) continue;
      left[to] = 0;
      // Only tiles beside the one he leaves lose an open side.
      if (beside[at].some((i) => left[i] && i !== castle && beside[i].filter((j) => left[j] || j === to).length < 2)) out.dead++;
      else go(to, n + 1, after);
      left[to] = 1;
    }
  };
  go(castle, 1, 0);
  return out;
}

/** How many fences hang together with one. */
export function runOf(fences: number[], fence: number): number {
  const run = new Set([fence]);
  for (const one of run) {
    const ends = endsOf(one).map(String);
    for (const other of fences) if (endsOf(other).some((e) => ends.includes(String(e)))) run.add(other);
  }
  return run.size;
}

/** The edges that a fence can stand on, without those on the way home. */
export function placesFor(tiles: Codes, solution: number[]): number[] {
  const used = new Set(solution.slice(1).map((to, n) => edge(solution[n], to)));
  return NEIGHBORS.flatMap((near, i) => near.filter((j) => j > i && tiles[i] !== ROCK && tiles[j] !== ROCK).map((j) => edge(i, j))).filter((e) => !used.has(e));
}

const MOST_HARD = 6;
/** Fences that only take away dull false ways: every wrong order stays, and he gets as far in it before a skilled player sees that it fails. */
export function hardFences(tiles: Codes, solution: number[]): number[] {
  const before = falseWays(tiles, solution, [], true).orders, wrong = whole(before), dullest = falseWays(tiles, solution).dull;
  const fences: number[] = [];
  for (let dull = dullest, places = placesFor(tiles, solution); fences.length < MOST_HARD;) {
    const tries = places.filter((p) => !fences.includes(p)).map((place) => ({ place, dull: falseWays(tiles, solution, [...fences, place]).dull }))
      .filter((t) => t.dull < dull).sort((a, b) => a.dull - b.dull);
    const best = tries.find(({ place }) => {
      if (runOf(fences, place) > LONGEST_RUN) return false;
      const { orders } = falseWays(tiles, solution, [...fences, place], true);
      return wrong.every((o) => orders.get(o) === before.get(o));
    });
    // Every fence has to be worth it.
    if (!best || dull - best.dull < Math.max(4, dullest * 0.06)) break;
    fences.push(best.place);
    dull = best.dull;
    places = tries.map((t) => t.place);
  }
  return fences;
}

const MOST_MEDIUM = 9;
/** At least this share of the wrong orders stays on a medium map. */
export const MEDIUM_KEEPS = 0.6;
export const mediumKeeps = (count: number) => Math.min(count, Math.max(2, Math.ceil(count * MEDIUM_KEEPS)));
/** Fences that take away all false ways they can, as long as enough of the wrong orders stay. */
export function mediumFences(tiles: Codes, solution: number[]): number[] {
  const wrong = whole(falseWays(tiles, solution, [], true).orders), keep = mediumKeeps(wrong.length), places = placesFor(tiles, solution);
  /** Some maps have a single way to begin even without fences. */
  const ways = Math.min(OPENINGS, openings(tiles, solution[0], [], SAFE_MOVES).fine);
  /** Lower is better. */
  const score = (fences: number[]) => {
    const { positions, dull } = falseWays(tiles, solution, fences), { fine, dead } = openings(tiles, solution[0], fences, SAFE_MOVES);
    return positions + 2 * dull + 30 * Math.min(dead, 6) + (fine < ways ? Infinity : 0);
  };
  const fences: number[] = [], first = score([]);
  for (let now = first; fences.length < MOST_MEDIUM;) {
    const best = places.filter((p) => !fences.includes(p) && runOf(fences, p) <= LONGEST_RUN).map((place) => ({ place, score: score([...fences, place]) }))
      .filter((t) => t.score < now - first * 0.03).sort((a, b) => a.score - b.score)
      .find(({ place }) => {
        const { orders } = falseWays(tiles, solution, [...fences, place], true);
        return wrong.filter((o) => orders.has(o)).length >= keep;
      });
    if (!best) break;
    fences.push(best.place);
    now = best.score;
  }
  return fences;
}

const MOST_EASY = 7;
/** Fences that leave few false ways and make the first moves safe, or null if that can't be done. */
export function easyFences(tiles: Codes, solution: number[]): number[] | null {
  interface Try { fences: number[]; safe: boolean; score: number }
  const look = (fences: number[]): Try | null => {
    const { fine, dead } = openings(tiles, solution[0], fences, SAFE_MOVES);
    if (fine < OPENINGS) return null;
    const { positions, dull, orders } = falseWays(tiles, solution, fences);
    const later = openings(tiles, solution[0], fences, SAFE_MOVES + 1).dead;
    return { fences, safe: !dead, score: 4 * Math.min(3, whole(orders).length) - 20 * dead - 2 * Math.min(later, 10) - positions / 8 - dull / 3 };
  };
  const places = placesFor(tiles, solution), bare = look([]);
  let tries = bare ? [bare] : [], best: Try | null = null;
  for (let n = 0; n < MOST_EASY && tries.length; n++) {
    const next = new Map<string, Try | null>();
    for (const { fences } of tries) for (const place of places) {
      if (fences.includes(place) || runOf(fences, place) > LONGEST_RUN) continue;
      const all = [...fences, place].sort((a, b) => a - b), key = all.join();
      if (!next.has(key)) next.set(key, look(all));
    }
    tries = [...next.values()].filter((t) => t !== null).sort((a, b) => b.score - a.score).slice(0, 3);
    if (tries[0]?.safe && (!best || tries[0].score > best.score + 0.5)) best = tries[0];
  }
  return best && best.fences;
}
