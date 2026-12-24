import { CELLS } from '../../src/logic/journey';
import {
  CANDLE, CASTLE, GARLIC, GHOST, GIVES, HOLE, LOCK, NEIGHBORS, PLAIN, ROCK, SWORD, cutDown, highBit, hopeful, lowBit, spread, step, toFoe, type Codes,
} from '../../src/logic/journeySolver';

/**
 * What a map is like for a careful player, one who never leaves a tile behind with a single open side. Only the castle may
 * have one, so such a move is plainly wrong and not a real choice.
 */

/** The weapon he needs first: the candle if the ghost is the first to fall, or else the sword. */
export const firstWeapon = (tiles: Codes, path: number[]) => (tiles[path.find((i) => toFoe(tiles[i]))!] === GHOST ? CANDLE : SWORD);

/** Moves a careful player would consider. `left` marks the tiles still to visit, and `todo` counts them. */
function realMoves(tiles: Codes, left: Uint8Array, todo: number, at: number, pack: number, castle: number): number[] {
  return NEIGHBORS[at].filter((to) => {
    if (!left[to] || (to === castle && todo > 1) || step(pack, tiles[to]) < 0) return false;
    // Only tiles beside the one he leaves lose an open side.
    return NEIGHBORS[at].every((i) => {
      if (i === to || !left[i] || i === castle) return true;
      let sides = 0;
      for (const j of NEIGHBORS[i]) if (j === to || (left[j] && j !== i)) sides++;
      return sides > 1;
    });
  });
}

const toVisit = (path: number[]) => { const left = new Uint8Array(CELLS); path.slice(1).forEach((i) => { left[i] = 1; }); return left; };

/** Visits positions a careful player could meet until `see` returns false. It gets his tile, his pack and what he carries over from the last position. */
function explore<T>(tiles: Codes, path: number[], carry: T, see: (at: number, carry: T) => T | null) {
  const left = toVisit(path), castle = path[path.length - 1];
  let stopped = false;
  const go = (at: number, todo: number, pack: number, carry: T) => {
    const next = see(at, carry);
    if (next === null) { stopped = true; return; }
    for (const to of realMoves(tiles, left, todo, at, pack, castle)) {
      left[to] = 0;
      go(to, todo - 1, step(pack, tiles[to]), next);
      left[to] = 1;
      if (stopped) return;
    }
  };
  go(path[0], path.length - 1, 0, carry);
}

/** Positions a careful player could meet, stopping once there are more than `most`. */
export function carefulPositions(tiles: Codes, path: number[], most: number): number {
  let count = 0;
  explore(tiles, path, 0, () => (++count > most ? null : 0));
  return count;
}

/** How many monsters he could fight first, and how many pairs he could fight first and second. */
export function firstFights(tiles: Codes, path: number[], effort = 20_000): { first: number; two: number } {
  const orders = new Set<string>();
  explore(tiles, path, '', (at, before) => {
    if (--effort < 0) return null;
    if (!toFoe(tiles[at])) return before;
    const order = `${before}${String.fromCharCode(65 + tiles[at])}`;
    orders.add(order);
    return order;
  });
  const long = (n: number) => [...orders].filter((o) => o.length === n).length;
  return { first: long(1), two: long(2) };
}

export interface Measures {
  /** Real choices on the way home, the step of the first one, and the things he picks up or clears before it. */
  choices: number; firstChoice: number; itemsBefore: number;
  /** Tiles between the last fight and the castle. */
  afterFights: number;
  /** The step where he gets the first weapon he needs and the real choices up to there. */
  weaponStep: number; weaponChoices: number;
  /** Steps to walk to that weapon and to the nearest of the others without crossing an obstacle, 40 if that's impossible. */
  weaponAway: number; othersAway: number;
}

export function measure(tiles: Codes, path: number[]): Measures {
  const left = toVisit(path), castle = path[path.length - 1];
  const m: Measures = { choices: 0, firstChoice: path.length, itemsBefore: 0, afterFights: 0, weaponStep: 0, weaponChoices: 0, weaponAway: 40, othersAway: 40 };
  const weapon = firstWeapon(tiles, path);
  let pack = 0;
  for (let n = 1; n < path.length; n++) {
    const code = tiles[path[n]];
    if (realMoves(tiles, left, path.length - n, path[n - 1], pack, castle).length > 1 && ++m.choices === 1) m.firstChoice = n;
    if (!m.choices && code > CASTLE) m.itemsBefore++;
    if (code === weapon) { m.weaponStep = n; m.weaponChoices = m.choices; }
    if (toFoe(code)) m.afterFights = path.length - 2 - n;
    left[path[n]] = 0;
    pack = step(pack, code);
  }
  const away = new Int8Array(CELLS).fill(-1), reached = [path[0]];
  away[path[0]] = 0;
  for (const at of reached) {
    for (const to of NEIGHBORS[at]) {
      const code = tiles[to];
      if (away[to] >= 0 || code === ROCK || code === CASTLE || code === HOLE || code === LOCK || toFoe(code)) continue;
      away[to] = away[at] + 1;
      reached.push(to);
      if (code === weapon) m.weaponAway = away[to];
      else if (code === SWORD || code === CANDLE || code === GARLIC) m.othersAway = Math.min(m.othersAway, away[to]);
    }
  }
  return m;
}

/**
 * The wrong ways he could take without seeing right away that they fail: nothing left behind is cut off or a dead end.
 * `toWeapon` counts those that still reach the first weapon he needs, which is what makes a map hard to see through.
 * `later` is how many steps the longest one runs that parts from the right way after that weapon.
 */
export function wrongWays(tiles: Codes, path: number[], effort = 40_000): { toWeapon: number; later: number } {
  const castle = path[path.length - 1], weapon = firstWeapon(tiles, path);
  let toWeapon = 0, later = 0, armed = false, lo = 0, hi = 0, pack = 0;
  path.slice(1).forEach((i) => { lo |= lowBit(i); hi |= highBit(i); });
  /** Follows every way on from a tile but the one to `right`. `run` counts the steps off the right way. */
  const go = (lo: number, hi: number, at: number, pack: number, run: number, right = -1) => {
    if (--effort < 0) return;
    if (armed) later = Math.max(later, run);
    else if (run && tiles[at] === weapon) toWeapon++;
    for (const to of NEIGHBORS[at]) {
      if (to === right || to === castle || !((lo & lowBit(to)) | (hi & highBit(to)))) continue;
      const after = step(pack, tiles[to]), restLo = lo & ~lowBit(to), restHi = hi & ~highBit(to);
      if (after >= 0 && hopeful(restLo, restHi, to, castle)) go(restLo, restHi, to, after, run + 1);
    }
  };
  for (let n = 1; n < path.length; n++) {
    const to = path[n];
    go(lo, hi, path[n - 1], pack, 0, to);
    lo &= ~lowBit(to);
    hi &= ~highBit(to);
    pack = step(pack, tiles[to]);
    if (tiles[to] === weapon) armed = true;
  }
  return { toWeapon, later };
}

/** How many ways home a careful player finds, up to 2, starting out with some weapons. 2 if there is too much to try. */
function carefulWays(tiles: Codes, path: number[], weapons: number): number {
  const left = toVisit(path), castle = path[path.length - 1];
  let found = 0, effort = 20_000;
  const go = (at: number, todo: number, pack: number) => {
    if (--effort < 0) { found = 2; return; }
    if (!todo) { found++; return; }
    for (const to of realMoves(tiles, left, todo, at, pack, castle)) {
      left[to] = 0;
      if (hangsTogether(left, todo - 1, to)) go(to, todo - 1, step(pack, tiles[to]));
      left[to] = 1;
      if (found > 1) return;
    }
  };
  go(path[0], path.length - 1, weapons);
  return found;
}
function hangsTogether(left: Uint8Array, count: number, from: number): boolean {
  let lo = 0, hi = 0;
  left.forEach((l, i) => { if (l) { lo |= lowBit(i); hi |= highBit(i); } });
  return !count || size(spread(lo | lowBit(from), hi | highBit(from), from)) === count + 1;
}

/** How many of the weapons matter: if he had one from the start, there would be more than one solution. */
export const usefulWeapons = (tiles: Codes, path: number[]) =>
  [SWORD, CANDLE, GARLIC].filter((weapon) => carefulWays(tiles.map((code) => (code === weapon ? PLAIN : code)), path, GIVES[weapon]) !== 1).length;

const bits = (x: number) => { let n = 0; for (; x; x &= x - 1) n++; return n; };
const size = ([lo, hi]: [number, number]) => bits(lo) + bits(hi);

/**
 * Whether the locks stand in one wall: with at most one more tile closed, the board falls into two parts that meet only at
 * the locks. Gives the size of the smaller part, or 0. The start doesn't count, as he never comes back to it.
 */
export function wallSize(open: ArrayLike<number>, locks: number[], start: number): number {
  let lo = 0, hi = 0, best = 0;
  for (let i = 0; i < CELLS; i++) if (open[i] && !locks.includes(i) && i !== start) { lo |= lowBit(i); hi |= highBit(i); }
  const sides = locks.map((i) => NEIGHBORS[i].filter((j) => open[j] && j !== start));
  if (sides.some((s) => s.length !== 2)) return 0;
  for (let gap = -1; gap < CELLS; gap++) {
    const gapLo = gap < 0 ? 0 : lowBit(gap), gapHi = gap < 0 ? 0 : highBit(gap);
    if (gap >= 0 && (!((lo & gapLo) | (hi & gapHi)) || sides.some((s) => s.includes(gap)))) continue;
    const one = spread(lo & ~gapLo, hi & ~gapHi, sides[0][0]);
    const inOne = (i: number) => ((one[0] & lowBit(i)) | (one[1] & highBit(i))) !== 0;
    if (sides.some(([a, b]) => inOne(a) === inOne(b))) continue;
    const across = sides.map(([a, b]) => (inOne(a) ? b : a)), two = spread(lo & ~gapLo, hi & ~gapHi, across[0]);
    if (across.every((i) => (two[0] & lowBit(i)) | (two[1] & highBit(i)))) best = Math.max(best, Math.min(size(one), size(two)));
  }
  return best;
}

/** The most steps a player gets who sees dead ends and areas he cut off, but nothing else. */
export function deepest(tiles: Codes, castle: number, effort = 50_000): number {
  let most = 0, lo = 0, hi = 0;
  tiles.forEach((code, i) => { if (code !== ROCK) { lo |= lowBit(i); hi |= highBit(i); } });
  const go = (lo: number, hi: number, at: number, pack: number, steps: number) => {
    most = Math.max(most, steps);
    if (--effort < 0) return;
    for (const to of NEIGHBORS[at]) {
      if (to === castle || !((lo & lowBit(to)) | (hi & highBit(to)))) continue;
      const after = step(pack, tiles[to]), restLo = lo & ~lowBit(to), restHi = hi & ~highBit(to);
      if (after >= 0 && hopeful(restLo, restHi, to, castle)) go(restLo, restHi, to, after, steps + 1);
    }
  };
  go(lo, hi, castle, 0, 0);
  return most;
}

/** Trees he could cut by mistake and still get far, `far` steps or more. */
export const wrongTrees = (tiles: Codes, path: number[], far: number) =>
  Array.from(tiles.keys()).filter((i) => tiles[i] === ROCK && !path.includes(i) && deepest(cutDown(tiles, i), path[0]) >= far).length;
