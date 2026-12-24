import { CELLS, SIZE, isDoorway, type Tile } from '../../src/logic/journey';
import {
  CANDLE, CASTLE, GARLIC, GHOST, GIVES, HOLE, KEY, LOCK, NEEDS, NEIGHBORS, PLAIN, ROCK, SHOVEL, SWORD, TILES, VAMPIRE, ZOMBIE,
  axeWays, beside, step, toFoe, waysHome, type Codes,
} from '../../src/logic/journeySolver';
import { carefulPositions, firstFights, measure, usefulWeapons, wallSize, wrongTrees, wrongWays, type Measures } from './measure';

/**
 * Makes maps for Hero's Journey, too slowly for a phone. It grows a round trip first and turns the tiles it misses into
 * rocks, picks doorways for the locks so that they stand in one wall, lays items and monsters along the way where the rules
 * allow them, and finally swaps them around to make the map more interesting.
 */

/** What sets one kind of map apart from another. Steps are counted on the way home. */
export interface Style {
  rocks: number;
  /** How many locks and holes there are, with a key or a shovel for each. */
  locks: number; holes: number;
  /** The locks stand in one wall with at most one free gap, and this is the fewest tiles on either side of it. 0 for locks anywhere. */
  wall: number;
  /** The last step for the first fight, and the fewest steps between two fights and from the last one to the castle. */
  firstFight: number; fightGap: number; homeGap: number;
  /** The fewest tiles from one monster to another, across and down. When two are close, the rest of the way is too easy to guess. */
  foeSpace: number;
  /** The first weapon he needs is never a gift: real choices before it, and the first and last step for it. */
  weaponChoices: number; weaponFrom: number; weaponBy: number;
  /** How many weapons have to matter: with one of those from the start, there would be more than one solution. */
  usefulWeapons: number;
  /** The fewest and the most wrong ways that still reach the first weapon he needs. */
  wrongToWeapon: [number, number];
  /** The fewest steps for the longest wrong way after that weapon, so that he can still go astray then. */
  wrongLater: number;
  /** The fewest real choices on the way home, between moves that leave no dead end. */
  choices: number;
  /** The most positions a careful player could meet, and more than `afterFight` after the first fight for one trying everything. */
  positions: number; afterFight: number;
  /** The fewest tiles closed by rocks and locks in some row or column inside the board. A line across it gives a sense of direction. */
  line: number;
  /** He stands beside a monster with all he needs to defeat it, but has to leave it for at least this many steps. */
  leaveFoe: number;
  /** A hole he could fill soon after setting out, but has to leave for at least this many steps. */
  leaveHole: number;
}
const TRICKY = { wrongToWeapon: [3, Infinity] as [number, number], wrongLater: 10, choices: 9, positions: 3000, afterFight: 1500, line: 5, leaveFoe: 0, leaveHole: 0 };
/** The locks divide the board, and the first weapon is neither close nor far. */
export const DIVIDED: Style = { rocks: 12, locks: 3, holes: 2, wall: 16, firstFight: 20, fightGap: 6, homeGap: 5, foeSpace: 4, weaponChoices: 3, weaponFrom: 5, weaponBy: 13, usefulWeapons: 1, ...TRICKY };
/** After a map that Zack drew: the right way to the first weapon is so long that it looks wrong, and most weapons matter. */
export const LATE_WEAPON: Style = { rocks: 10, locks: 3, holes: 2, wall: 0, firstFight: 32, fightGap: 5, homeGap: 3, foeSpace: 3, weaponChoices: 5, weaponFrom: 18, weaponBy: 30, usefulWeapons: 2, ...TRICKY };
/** A gentler map of either kind, for a change: a little tricky, but not enough to be stumped. */
export const gentle = (style: Style): Style => ({ ...style, wrongToWeapon: [1, 2], wrongLater: 0 });

/** A simpler map, with a lock or a hole fewer, or both. */
export const simpler = (style: Style, locks: number, holes: number): Style => ({ ...style, locks, holes });
/** The easiest kind: less to choose from, and few wrong ways that look right for long. */
export const easy = (style: Style): Style => ({ ...style, wrongToWeapon: [0, 2], wrongLater: 0, choices: 6, positions: 300, afterFight: 300, usefulWeapons: 1 });
/** Two jokes to play on him, on some of the maps. They wear off when they come too often. */
export const teased = (style: Style): Style => ({ ...style, leaveFoe: 15 });
export const baited = (style: Style): Style => ({ ...style, leaveHole: 20 });
/** The most steps from the castle by way of a shovel to a hole that is tempting to fill at once. */
export const BAIT_AWAY = 4;

/** He can walk to at least this many keys from the start without crossing an obstacle. One is enough when there are only two. */
export const NEAR_KEYS = 2;
/** The most tiles left between the last fight and the castle, so that the end isn't a long empty walk. */
export const MOST_AFTER_FIGHTS = 9;
/** The fewest monsters that could fall first, for all a careful player can tell. */
export const FIRST_FOES = 2;
/** A room closed off by locks has to be at least this big to hold a key. */
export const KEY_ROOM = 8;
/** The fewest pairs of a key and the first lock he can open with it, by the number of locks. */
export const FIRST_PAIRS = [0, 1, 3, 5];
/** The last step for the first real choice, which is one between moves that leave no dead end. */
export const FIRST_CHOICE = 2;
/** The fewest steps to walk to the first weapon he needs, and to the others. */
export const FIRST_WEAPON_AWAY = 5;
export const WEAPON_AWAY = 3;
/** The biggest block of empty tiles, and the most turns in a row on empty tiles. More is dull zigzagging. */
export const EMPTY_BLOCK = 6;
export const EMPTY_TURNS = 7;

/** What a map has besides rocks and empty tiles. */
export const contents = ({ locks, holes }: Style): Partial<Record<Tile, number>> => ({
  castle: 1, shovel: holes, hole: holes, key: locks, lock: locks, sword: 1, candle: 1, garlic: 1, zombie: 1, ghost: 1, vampire: 1,
});
const nearEnough = (style: Style) => Math.min(NEAR_KEYS, style.locks - 1);

type Rand = () => number;
const upTo = (n: number, rand: Rand) => Math.floor(rand() * n);
const distance = (a: number, b: number) => Math.abs(Math.floor(a / SIZE) - Math.floor(b / SIZE)) + Math.abs((a % SIZE) - (b % SIZE));

/** Changes to a round trip before it counts as random enough. */
const MIXING = 3000;

/** A random round trip of `size` tiles, grown from a square by pushing edges outward, pulling bumps back in and flipping corners. */
export function growLoop(size: number, rand: Rand): number[] {
  const next = new Int8Array(CELLS).fill(-1), prev = new Int8Array(CELLS).fill(-1);
  const link = (...cells: number[]) => cells.slice(1).forEach((b, n) => { next[cells[n]] = b; prev[b] = cells[n]; });
  const drop = (i: number) => { next[i] = prev[i] = -1; };
  const corner = upTo(SIZE - 1, rand) * SIZE + upTo(SIZE - 1, rand);
  link(corner, corner + 1, corner + SIZE + 1, corner + SIZE, corner);
  let count = 4;
  for (let n = 0; n < MIXING || count !== size; n++) {
    const a = upTo(CELLS, rand);
    if (next[a] < 0) continue;
    const b = next[a], kind = rand();
    if (kind < 0.5) { // a b c around a corner becomes a d c, the other way around it
      const c = next[b], d = a + c - b;
      if (Math.abs(a - c) === 2 || Math.abs(a - c) === 2 * SIZE || next[d] >= 0) continue;
      drop(b);
      link(a, d, c);
    } else if (kind < 0.93) { // a b becomes a c d b
      if (count >= size) continue;
      const side = (Math.abs(a - b) === 1 ? SIZE : 1) * (rand() < 0.5 ? 1 : -1), c = a + side, d = b + side;
      if (!beside(a, c) || !beside(b, d) || next[c] >= 0 || next[d] >= 0) continue;
      link(a, c, d, b);
      count += 2;
    } else { // a b c d becomes a d
      const c = next[b], d = next[c];
      if (count < 8 || !beside(a, d)) continue;
      drop(b);
      drop(c);
      link(a, d);
      count -= 2;
    }
  }
  const loop = [next.findIndex((i) => i >= 0)];
  for (let i = next[loop[0]]; i !== loop[0]; i = next[i]) loop.push(i);
  return loop;
}

function oneWayHome(tiles: Codes, path: number[]): boolean {
  const { ways, sure } = waysHome(tiles, path[0], path[path.length - 1], 2, 60_000);
  return sure && ways.length === 1;
}

/** Positions a player trying every way on from a step of the path would meet, stopping once there are more than `most`. */
function positionsFrom(tiles: Codes, path: number[], from: number, most: number): number {
  const left = new Uint8Array(CELLS), castle = path[path.length - 1];
  let count = 0, pack = 0;
  path.forEach((i, n) => { if (n > from) left[i] = 1; else pack = step(pack, tiles[i]); });
  const go = (at: number, todo: number, pack: number) => {
    if (++count > most) return;
    for (const to of NEIGHBORS[at]) {
      if (!left[to] || (to === castle && todo > 1)) continue;
      const after = step(pack, tiles[to]);
      if (after < 0) continue;
      left[to] = 0;
      go(to, todo - 1, after);
      left[to] = 1;
      if (count > most) return;
    }
  };
  go(path[from], path.length - 1 - from, pack);
  return count;
}

/** Pairs of a key and the first lock he opens with it that he can really walk, stopping at `want`. Gives up on finding more after a while. */
function firstPairs(tiles: Codes, start: number, want: number, rand: Rand): number {
  const pairs = new Set<number>(), seen = new Uint8Array(CELLS);
  let effort = 4000;
  const go = (at: number, pack: number, key: number) => {
    if (--effort < 0 || pairs.size >= want) return;
    const ways = NEIGHBORS[at], first = upTo(ways.length, rand);
    for (let n = 0; n < ways.length; n++) {
      const to = ways[(first + n) % ways.length], code = tiles[to];
      if (seen[to] || code === ROCK || code === CASTLE) continue;
      const after = step(pack, code);
      if (after < 0) continue;
      if (code === LOCK) { pairs.add(key * CELLS + to); continue; }
      seen[to] = 1;
      go(to, after, code === KEY ? to : key);
      seen[to] = 0;
    }
  };
  seen[start] = 1;
  go(start, 0, 0);
  return pairs.size;
}

/** Whether there is plenty to work out: several ways to begin, still a lot open after the first fight, but not too much in all. */
function deep(style: Style, tiles: Codes, path: number[], rand: Rand): boolean {
  const pairs = FIRST_PAIRS[style.locks];
  return firstPairs(tiles, path[0], pairs, rand) >= pairs
    && positionsFrom(tiles, path, path.findIndex((i) => toFoe(tiles[i])), style.afterFight) > style.afterFight
    && carefulPositions(tiles, path, style.positions) <= style.positions;
}

/** Tiles where it would be too obvious which lock a key is for: beside a lock, or in a small room closed off by locks. */
export function noKeys(open: Uint8Array, doors: Set<number>): Uint8Array {
  const bad = new Uint8Array(CELLS), seen = new Uint8Array(CELLS);
  for (let i = 0; i < CELLS; i++) {
    if (!open[i] || doors.has(i)) continue;
    if (NEIGHBORS[i].some((j) => doors.has(j))) bad[i] = 1;
    if (seen[i]) continue;
    const room = [i];
    seen[i] = 1;
    for (const at of room) for (const j of NEIGHBORS[at]) if (!seen[j] && open[j] && !doors.has(j)) { seen[j] = 1; room.push(j); }
    if (room.length < KEY_ROOM) room.forEach((j) => { bad[j] = 1; });
  }
  return bad;
}

/** Keys he can walk to from the start without crossing an obstacle. */
function nearKeys(tiles: Codes, start: number): number {
  const seen = new Uint8Array(CELLS), stack = [start];
  let keys = 0;
  seen[start] = 1;
  while (stack.length) {
    for (const j of NEIGHBORS[stack.pop()!]) {
      const code = tiles[j];
      if (seen[j] || code === ROCK || code === CASTLE || code === HOLE || code === LOCK || toFoe(code)) continue;
      seen[j] = 1;
      if (code === KEY) keys++;
      stack.push(j);
    }
  }
  return keys;
}

const spaced = (space: number, a: number, b: number, c: number) => distance(a, b) >= space && distance(b, c) >= space && distance(a, c) >= space;

/** Who falls when. The monsters and the weapons are shuffled together, so whoever takes the least is a little more likely to fall first. */
export function fightOrder(rand: Rand): number[] {
  for (;;) {
    const all = draw([SWORD, CANDLE, GARLIC, ZOMBIE, GHOST, VAMPIRE], 6, rand);
    let pack = 0;
    if (all.every((code) => (pack = step(pack, code)) >= 0)) return all.filter(toFoe);
  }
}

/** Lays everything along a path with its locks at the steps `locks`, or gives null if it doesn't fit. */
function furnish(style: Style, path: number[], locks: number[], foes: number[], bad: Uint8Array, rand: Rand): Codes | null {
  const tiles = new Int8Array(CELLS).fill(ROCK), castle = path.length - 1;
  path.forEach((i) => { tiles[i] = PLAIN; });
  locks.forEach((n) => { tiles[path[n]] = LOCK; });
  tiles[path[castle]] = CASTLE;
  /** Puts something on a random empty tile between two steps and returns which, or -1. */
  const put = (code: number, from: number, to: number): number => {
    for (let tries = 0; tries < 12 && from <= to; tries++) {
      const n = from + upTo(to - from + 1, rand), i = path[n];
      if (tiles[i] === PLAIN && !(code === KEY && bad[i])) { tiles[i] = code; return n; }
    }
    return -1;
  };
  // Every monster has a lock of its own before it, as long as there are enough locks.
  const lastStep = [style.firstFight, castle - style.homeGap - style.fightGap, castle - style.homeGap];
  let fights: number[] | null = null;
  for (let tries = 0; !fights && tries < 60; tries++) {
    const [a, b, c] = lastStep.map((last, k) => { const n = locks[Math.min(k, locks.length - 1)]; return n + 1 + upTo(last - n, rand); });
    if (b - a >= style.fightGap && c - b >= style.fightGap && spaced(style.foeSpace, path[a], path[b], path[c]) && [a, b, c].every((n) => tiles[path[n]] === PLAIN)) fights = [a, b, c];
  }
  if (!fights) return null;
  fights.forEach((n, k) => { tiles[path[n]] = foes[k]; });
  // He can carry one key, so there is one before each lock. A weapon only has to come before the first monster that takes it.
  const firstFor = (weapon: number) => fights.find((_, k) => NEEDS[foes[k]] & GIVES[weapon])!;
  if (locks.some((n, k) => put(KEY, k ? locks[k - 1] + 1 : 1, n - 1) < 0)) return null;
  const first = foes[0] === GHOST ? CANDLE : SWORD, others = [SWORD, CANDLE, GARLIC].filter((weapon) => weapon !== first);
  if (put(first, style.weaponFrom, Math.min(style.weaponBy, fights[0] - 1)) < 0) return null;
  if (others.some((weapon) => put(weapon, 1, firstFor(weapon) - 1) < 0)) return null;
  const digs = Array.from({ length: 2 * style.holes }, () => put(SHOVEL, 1, castle - 1)).sort((a, b) => a - b);
  if (digs[0] < 0) return null;
  digs.forEach((n, k) => { if (k % 2) tiles[path[n]] = HOLE; });
  return nearKeys(tiles, path[0]) >= nearEnough(style) ? tiles : null;
}

/** Whether a board still follows the rules after a swap. The locks never move. */
function allowed(style: Style, tiles: Codes, path: number[], foes: number[], bad: Uint8Array): boolean {
  const castle = path.length - 1, fights: number[] = [];
  let pack = 0, locks = 0;
  for (let n = 1; n < castle; n++) {
    const code = tiles[path[n]];
    pack = step(pack, code);
    if (pack < 0 || (code === KEY && bad[path[n]])) return false;
    if (code === LOCK) locks++;
    if (!toFoe(code)) continue;
    if (code !== foes[fights.length] || (fights.length >= locks && locks < style.locks) || castle - n < style.homeGap) return false;
    if (fights.length ? n - fights[fights.length - 1] < style.fightGap : n > style.firstFight) return false;
    fights.push(n);
  }
  return spaced(style.foeSpace, path[fights[0]], path[fights[1]], path[fights[2]]) && nearKeys(tiles, path[0]) >= nearEnough(style);
}

/** Obstacles he passes before he can clear them and clears at least 5 steps later: "Oh, I can finally go here now!" */
function comebacks(tiles: Codes, path: number[]): number {
  const packs = [0];
  for (let n = 1; n < path.length; n++) packs.push(step(packs[n - 1], tiles[path[n]]));
  let count = 0;
  for (let n = 5; n < path.length; n++) {
    const code = tiles[path[n]];
    if (code !== HOLE && code !== LOCK && !toFoe(code)) continue;
    for (let k = 0; k + 5 <= n; k++) if (beside(path[k], path[n]) && step(packs[k], code) < 0) { count++; break; }
  }
  return count;
}

/** How tempting the other ways around the rocks are: ones that part early are good, ones that run on for long are not. */
function temptation(tiles: Codes, path: number[], others: number[][]): number {
  let longest = 0, early = 0;
  for (const other of others) {
    const parts = other.findIndex((i, n) => i !== path[n]);
    if (parts < 0) continue;
    if (parts <= 2) early++;
    let pack = 0, n = 1;
    for (; n < other.length; n++) if ((pack = step(pack, tiles[other[n]])) < 0) break;
    longest = Math.max(longest, n - parts);
  }
  return Math.min(early, 10) - Math.max(0, longest - 15);
}

/** The size of the biggest all-empty block at least 2 wide and 2 high. */
export function emptyBlock(isEmpty: (i: number) => boolean): number {
  let most = 0;
  for (let i = 0; i < CELLS; i++) {
    let width = SIZE - (i % SIZE);
    for (let high = 1; i + (high - 1) * SIZE < CELLS && width > 1; high++) {
      let run = 0;
      while (run < width && isEmpty(i + (high - 1) * SIZE + run)) run++;
      width = run;
      if (high > 1 && width > 1) most = Math.max(most, width * high);
    }
  }
  return most;
}

/** The most turns he makes in a row on empty tiles. */
export function emptyTurns(isEmpty: (i: number) => boolean, path: number[]): number {
  let most = 0, turns = 0;
  for (let n = 1; n + 1 < path.length; n++) {
    if (!isEmpty(path[n])) turns = 0;
    else if (path[n] - path[n - 1] !== path[n + 1] - path[n]) most = Math.max(most, ++turns);
  }
  return most;
}

/** How far a board is over the limits for empty space. */
function dullness(tiles: Codes, path: number[]): number {
  const isEmpty = (i: number) => tiles[i] === PLAIN;
  return Math.max(0, emptyBlock(isEmpty) - EMPTY_BLOCK) + Math.max(0, emptyTurns(isEmpty, path) - EMPTY_TURNS);
}

const over = (n: number, most: number) => Math.max(0, n - most);
const under = (n: number, least: number) => Math.max(0, least - n);
/** How far the weapons are from where they should be. */
const misplaced = (style: Style, m: Measures) => under(m.weaponAway, FIRST_WEAPON_AWAY) + under(m.weaponStep, style.weaponFrom) + over(m.weaponStep, style.weaponBy)
  + 2 * under(m.weaponChoices, style.weaponChoices) + under(m.othersAway, WEAPON_AWAY);
/** How far the wrong ways are from what the style asks for. */
const offTrack = ({ wrongToWeapon: [least, most], wrongLater }: Style, { toWeapon, later }: ReturnType<typeof wrongWays>) =>
  4 * under(toWeapon, least) + 4 * Math.min(over(toWeapon, most), 5) + under(later, wrongLater);

/** Whether a finished map is good enough to keep. */
export function goodMap(style: Style, tiles: Codes, path: number[]): boolean {
  const m = measure(tiles, path);
  return foeLeft(tiles, path) >= style.leaveFoe && holeLeft(tiles, path) >= style.leaveHole && !m.itemsBefore && m.firstChoice <= FIRST_CHOICE && m.choices >= style.choices && m.afterFights <= MOST_AFTER_FIGHTS
    && !misplaced(style, m) && !dullness(tiles, path) && firstFights(tiles, path).first >= FIRST_FOES && !offTrack(style, wrongWays(tiles, path)) && usefulWeapons(tiles, path) >= style.usefulWeapons;
}

/** The longest he has to leave a monster alone that he could have fought. */
export function foeLeft(tiles: Codes, path: number[]): number {
  const packs = [0];
  let most = 0;
  for (let n = 1; n < path.length; n++) {
    const code = tiles[path[n]];
    if (toFoe(code)) {
      const first = path.findIndex((i, k) => k > 0 && k + 1 < n && beside(i, path[n]) && step(packs[k], code) >= 0);
      if (first > 0) most = Math.max(most, n - first);
    }
    packs.push(step(packs[n - 1], code));
  }
  return most;
}

/** Steps to walk from one tile to all others without crossing an obstacle or the castle, or -1. Obstacles have a number too, but end the walk. */
function walkFrom(tiles: Codes, from: number): Int8Array {
  const away = new Int8Array(CELLS).fill(-1), reached = [from];
  away[from] = 0;
  for (const at of reached) {
    const code = tiles[at];
    if (at !== from && (code === HOLE || code === LOCK || toFoe(code))) continue;
    for (const to of NEIGHBORS[at]) if (away[to] < 0 && tiles[to] !== ROCK && tiles[to] !== CASTLE) { away[to] = away[at] + 1; reached.push(to); }
  }
  return away;
}

/** The longest he has to leave a hole alone that is easy to fill early on. */
export function holeLeft(tiles: Codes, path: number[]): number {
  const from = walkFrom(tiles, path[0]);
  let most = 0;
  tiles.forEach((code, shovel) => {
    if (code !== SHOVEL || from[shovel] < 0 || from[shovel] >= BAIT_AWAY) return;
    const on = walkFrom(tiles, shovel);
    path.forEach((i, n) => {
      const away = from[shovel] + on[i];
      if (tiles[i] === HOLE && on[i] > 0 && away <= BAIT_AWAY) most = Math.max(most, n - away);
    });
  });
  return most;
}

/** The most tiles closed in a row or column that isn't at the edge. */
export function closedLine(closed: (i: number) => boolean): number {
  let most = 0;
  for (let a = 1; a + 1 < SIZE; a++) {
    let across = 0, down = 0;
    for (let b = 0; b < SIZE; b++) {
      if (closed(a * SIZE + b)) across++;
      if (closed(b * SIZE + a)) down++;
    }
    most = Math.max(most, across, down);
  }
  return most;
}

/** How many swaps to try on each map. */
const SWAPS = 1500;

/** Swaps tiles around, keeping each swap that makes the map better and leaves it with one solution. */
function improve(style: Style, tiles: Codes, path: number[], foes: number[], bad: Uint8Array, others: number[][], rand: Rand): Codes {
  // The score comes in parts, the quick ones first, so that most swaps can be turned down early.
  const quick = (t: Codes) => {
    const m = measure(t, path);
    return 4 * comebacks(t, path) + temptation(t, path, others) - 3 * dullness(t, path)
      + 3 * Math.min(m.choices, 14) - 10 * under(m.choices, style.choices) - 10 * m.itemsBefore - 3 * over(m.firstChoice, FIRST_CHOICE)
      - 3 * over(m.afterFights, MOST_AFTER_FIGHTS - 1) - 10 * misplaced(style, m)
      - 2 * (style.leaveFoe && under(foeLeft(t, path), style.leaveFoe)) - 2 * (style.leaveHole && under(holeLeft(t, path), style.leaveHole));
  };
  const fights = (t: Codes) => { const { first, two } = firstFights(t, path); return 16 * (Math.min(first, 3) - 1) + 3 * Math.min(two, 4); };
  const weaponWeight = 8 * style.usefulWeapons;
  const weapons = (t: Codes) => weaponWeight * usefulWeapons(t, path);
  const wrong = (t: Codes) => -3 * offTrack(style, wrongWays(t, path));
  const mostFights = 44, mostWeapons = 3 * weaponWeight;
  let best = tiles, bestScore = quick(tiles) + fights(tiles) + wrong(tiles) + weapons(tiles);
  for (let n = 0; n < SWAPS; n++) {
    const a = path[1 + upTo(path.length - 2, rand)], b = path[1 + upTo(path.length - 2, rand)];
    if (best[a] === best[b] || best[a] === LOCK || best[b] === LOCK) continue;
    const swapped = best.slice();
    swapped[a] = best[b];
    swapped[b] = best[a];
    if (!allowed(style, swapped, path, foes, bad)) continue;
    let score = quick(swapped);
    if (score + mostFights + mostWeapons <= bestScore) continue;
    score += fights(swapped);
    if (score + mostWeapons <= bestScore) continue;
    score += wrong(swapped);
    if (score + mostWeapons <= bestScore || !oneWayHome(swapped, path)) continue;
    score += weapons(swapped);
    if (score <= bestScore || !deep(style, swapped, path, rand)) continue;
    best = swapped;
    bestScore = score;
  }
  return best;
}

/** Takes up to `count` random ones out of a list. */
function draw<T>(list: T[], count: number, rand: Rand): T[] {
  const rest = list.slice(), out: T[] = [];
  while (out.length < count && rest.length) out.push(rest.splice(upTo(rest.length, rand), 1)[0]);
  return out;
}

/** The round trip walked from every tile and either way, where the locks leave room for the fights after them. */
function startsOn(style: Style, loop: number[], doors: Set<number>): { path: number[]; locks: number[] }[] {
  const castle = loop.length;
  return [loop, loop.slice().reverse()].flatMap((way) => way.flatMap((_, from) => {
    const path = [...way.slice(from), ...way.slice(0, from), way[from]];
    const locks = path.flatMap((i, n) => (doors.has(i) ? [n] : []));
    const room = locks[0] > 0 && locks[0] < style.firstFight && locks[1] < castle - style.homeGap - style.fightGap && locks[locks.length - 1] < castle - style.homeGap;
    return room ? [{ path, locks }] : [];
  }));
}

/** A new map as codes, with its only solution. */
export function makeMap(style: Style, rand: Rand): { tiles: Codes; path: number[] } {
  const foes = fightOrder(rand);
  for (;;) {
    const loop = growLoop(CELLS - style.rocks, rand), open = new Uint8Array(CELLS);
    loop.forEach((i) => { open[i] = 1; });
    const spots = loop.filter((i) => isDoorway(i, (x) => !open[x]));
    if (spots.length < style.locks) continue;
    let doors = new Set<number>(), starts: ReturnType<typeof startsOn> = [];
    for (let tries = 0; tries < 30 && !starts.length; tries++) {
      doors = new Set(draw(spots, style.locks, rand));
      if (closedLine((i) => !open[i] || doors.has(i)) < style.line) continue;
      starts = draw(startsOn(style, loop, doors), 6, rand).filter(({ path }) => !style.wall || wallSize(open, [...doors], path[0]) >= style.wall);
    }
    const bad = noKeys(open, doors), empty = Int8Array.from(open, (o) => (o ? PLAIN : ROCK));
    for (const { path, locks } of starts) {
      let tiles: Codes | null = null;
      for (let tries = 0; !tiles && tries < 6; tries++) {
        tiles = furnish(style, path, locks, foes, bad, rand);
        if (tiles && !(oneWayHome(tiles, path) && deep(style, tiles, path, rand))) tiles = null;
      }
      if (!tiles) continue;
      // The rocks alone must never give the answer away.
      const others = waysHome(empty, path[0], path[path.length - 1], 60, 4000).ways;
      if (others.length < 2) continue;
      const best = improve(style, tiles, path, foes, bad, others, rand);
      if (goodMap(style, best, path)) return { tiles: best, path };
    }
  }
}

/** On a map for the axe, at least this many wrong trees let him get this many steps before he can tell. */
export const WRONG_TREES = 5;
export const FAR = 35;

/** Whether nothing gives away that a tree has to go: every open tile can be walked through and none is cut off. */
export function looksWhole(tiles: Codes): boolean {
  const open = Array.from(tiles.keys()).filter((i) => tiles[i] !== ROCK), seen = new Set([open[0]]);
  for (const at of seen) for (const to of NEIGHBORS[at]) if (tiles[to] !== ROCK) seen.add(to);
  return seen.size === open.length && open.every((i) => NEIGHBORS[i].filter((j) => tiles[j] !== ROCK).length > 1);
}

/** A map where he has to cut down one tree: another one with a tree planted on the way home. */
export function makeAxeMap(style: Style, rand: Rand): { tiles: Codes; path: number[] } {
  for (;;) {
    const { tiles, path } = makeMap(style, rand);
    for (const tree of draw(path.filter((i) => tiles[i] === PLAIN), CELLS, rand)) {
      const planted = tiles.slice();
      planted[tree] = ROCK;
      if (!looksWhole(planted) || nearKeys(planted, path[0]) < nearEnough(style)) continue;
      const { ways, sure } = axeWays(planted);
      if (sure && ways.length === 1 && wrongTrees(planted, path, FAR) >= WRONG_TREES) return { tiles: planted, path };
    }
  }
}
