import { CELLS, MONSTERS, NO_ENERGY, SIZE, isDoorway, neighbors, type Journey, type Tile } from './journey';

/**
 * Makes boards without energy. It grows a round trip first and turns the tiles it misses into rocks, then lays items and
 * monsters along it where the rules allow them, and finally swaps them around to make the board more interesting.
 */

/** Without energy, he can walk to at least this many keys from the start without crossing an obstacle. */
export const NEAR_KEYS = 2;
/** The fights are spread out: the last step for the first one, and the fewest steps between two and from the last to the castle. */
export const FIRST_FIGHT = 20;
export const FIGHT_GAP = 6;
export const HOME_GAP = 5;
/** The fewest tiles from one monster to another, across and down. When two are close, the rest of the way is too easy to guess. */
export const FOE_SPACE = 4;
/** A room closed off by locks has to be at least this big to hold a key. */
export const KEY_ROOM = 8;
/** The fewest pairs of a key and the first lock he can open with it. */
export const FIRST_PAIRS = 5;
/** How many positions a player trying everything could meet: at most this many in all, and more than this many after the first fight. */
export const MOST_POSITIONS = 100_000;
export const LEAST_AFTER_FIGHT = 1500;
/** The biggest block of empty tiles, and the most turns in a row on empty tiles. More is dull zigzagging. */
export const EMPTY_BLOCK = 6;
export const EMPTY_TURNS = 7;

type Rand = () => number;
/** Tiles as numbers, which is a lot quicker. */
type Codes = Int8Array;
const TILES: Tile[] = ['plain', 'rock', 'start', 'castle', 'shovel', 'hole', 'key', 'lock', 'sword', 'shield', 'garlic', 'zombie', 'ghost', 'vampire'];
const PLAIN = 0, ROCK = 1, START = 2, CASTLE = 3, SHOVEL = 4, HOLE = 5, KEY = 6, LOCK = 7, SWORD = 8, SHIELD = 9, GARLIC = 10, ZOMBIE = 11, GHOST = 12, VAMPIRE = 13;
const toFoe = (code: number) => code >= ZOMBIE;

/** What he carries is one bit each: shovel 1, key 2, sword 4, shield 8, garlic 16. By tile: what it takes, gives and uses up. */
const NEEDS = [0, 0, 0, 0, 0, 1, 0, 2, 0, 0, 0, 4, 12, 28];
const GIVES = [0, 0, 0, 0, 1, 0, 2, 0, 4, 8, 16, 0, 0, 0];
const USES = [0, 0, 0, 0, 0, 1, 0, 2, 0, 0, 0, 0, 0, 0];
/** His pack after stepping onto a tile, or -1 if he can't. The same rules as `enter`. */
const step = (pack: number, code: number) =>
  ((pack & NEEDS[code]) !== NEEDS[code] || (pack & GIVES[code]) ? -1 : (pack | GIVES[code]) & ~USES[code]);

const NEIGHBORS = Array.from({ length: CELLS }, (_, i) => neighbors(i));
const beside = (a: number, b: number) => NEIGHBORS[a].includes(b);
const upTo = (n: number, rand: Rand) => Math.floor(rand() * n);
const distance = (a: number, b: number) => Math.abs(Math.floor(a / SIZE) - Math.floor(b / SIZE)) + Math.abs((a % SIZE) - (b % SIZE));

/** Changes to a round trip before it counts as random enough. */
const MIXING = 3000;

/** A random round trip of `size` tiles, grown from a square by pushing edges outward, pulling bumps back in and flipping corners. */
function growLoop(size: number, rand: Rand): number[] {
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

// The solver keeps the tiles still to visit as bits in two halves, so that a check of the whole board takes a few operations.
const BESIDE_LO = new Int32Array(CELLS), BESIDE_HI = new Int32Array(CELLS);
NEIGHBORS.forEach((ns, i) => ns.forEach((j) => { if (j < 32) BESIDE_LO[i] |= 1 << j; else BESIDE_HI[i] |= 1 << (j - 32); }));
const lowBit = (i: number) => (i < 32 ? 1 << i : 0), highBit = (i: number) => (i < 32 ? 0 : 1 << (i - 32));
/** The last column, whose bits must not spill into the next row. */
const EDGE = 0x80808080 | 0;

/** False when some tile left to visit can no longer be passed through on the way to the castle. */
function hopeful(lo: number, hi: number, at: number, castle: number): boolean {
  // Ways into each tile from the west, east, north and south, counting the tile he stands on.
  const alo = lo | lowBit(at), ahi = hi | highBit(at);
  const wlo = (alo & ~EDGE) << 1, elo = (alo >>> 1) & ~EDGE, nlo = alo << SIZE, slo = (alo >>> SIZE) | (ahi << 24);
  const whi = (ahi & ~EDGE) << 1, ehi = (ahi >>> 1) & ~EDGE, nhi = (ahi << SIZE) | (alo >>> 24), shi = ahi >>> SIZE;
  const mlo = lo & ~lowBit(castle), mhi = hi & ~highBit(castle);
  // Every tile but the castle needs a way in and a way out.
  if (mlo & ~((wlo & elo) | (nlo & slo) | ((wlo | elo) & (nlo | slo)))) return false;
  if (mhi & ~((whi & ehi) | (nhi & shi) | ((whi | ehi) & (nhi | shi)))) return false;
  // He has to go next to a tile beside him with only two ways, so there can't be more than one.
  const flo = mlo & BESIDE_LO[at] & ~((wlo & elo & (nlo | slo)) | (nlo & slo & (wlo | elo)));
  const fhi = mhi & BESIDE_HI[at] & ~((whi & ehi & (nhi | shi)) | (nhi & shi & (whi | ehi)));
  if ((flo && fhi) || (flo & (flo - 1)) || (fhi & (fhi - 1))) return false;
  // All of them have to hang together: spread from his tile until nothing changes.
  let rlo = BESIDE_LO[at] & lo, rhi = BESIDE_HI[at] & hi;
  for (;;) {
    const glo = (rlo | ((rlo & ~EDGE) << 1) | ((rlo >>> 1) & ~EDGE) | (rlo << SIZE) | (rlo >>> SIZE) | (rhi << 24)) & lo;
    const ghi = (rhi | ((rhi & ~EDGE) << 1) | ((rhi >>> 1) & ~EDGE) | (rhi << SIZE) | (rhi >>> SIZE) | (glo >>> 24)) & hi;
    if (glo === rlo && ghi === rhi) return rlo === (lo | 0) && rhi === (hi | 0);
    rlo = glo;
    rhi = ghi;
  }
}

/** Ways home from the start, at most `limit` of them. `sure` is false when it gave up after `effort` positions, so there may be more. */
function waysHome(tiles: Codes, start: number, castle: number, limit: number, effort: number): { ways: number[][]; sure: boolean } {
  const found: number[][] = [], way = [start];
  let lo = 0, hi = 0, positions = 0;
  tiles.forEach((code, i) => { if (code !== ROCK && i !== start) { lo |= lowBit(i); hi |= highBit(i); } });
  const go = (lo: number, hi: number, at: number, pack: number) => {
    positions++;
    for (const to of NEIGHBORS[at]) {
      const bitLo = lowBit(to), bitHi = highBit(to);
      if (!(lo & bitLo) && !(hi & bitHi)) continue;
      const restLo = lo & ~bitLo, restHi = hi & ~bitHi;
      if (to === castle) {
        if (!restLo && !restHi) found.push([...way, to]);
        continue;
      }
      const after = step(pack, tiles[to]);
      if (after < 0 || !hopeful(restLo, restHi, to, castle)) continue;
      way.push(to);
      go(restLo, restHi, to, after);
      way.pop();
      if (found.length >= limit || positions > effort) return;
    }
  };
  go(lo, hi, start, 0);
  return { ways: found, sure: positions <= effort };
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
function deep(tiles: Codes, path: number[], rand: Rand): boolean {
  return firstPairs(tiles, path[0], FIRST_PAIRS, rand) >= FIRST_PAIRS
    && positionsFrom(tiles, path, path.findIndex((i) => toFoe(tiles[i])), LEAST_AFTER_FIGHT) > LEAST_AFTER_FIGHT
    && positionsFrom(tiles, path, 0, MOST_POSITIONS) <= MOST_POSITIONS;
}

/** Tiles where it would be too obvious which lock a key is for: beside a lock, or in a small room closed off by locks. */
function noKeys(open: Uint8Array, doors: Set<number>): Uint8Array {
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

const spaced = (a: number, b: number, c: number) => distance(a, b) >= FOE_SPACE && distance(b, c) >= FOE_SPACE && distance(a, c) >= FOE_SPACE;

/** Who falls when: the vampire last on 80% of boards, and the ghost second on 80% of those. */
export function fightOrder(rand: Rand): number[] {
  if (rand() < 0.8) return rand() < 0.8 ? [ZOMBIE, GHOST, VAMPIRE] : [GHOST, ZOMBIE, VAMPIRE];
  const other = rand();
  return other < 0.6 ? [ZOMBIE, VAMPIRE, GHOST] : other < 0.8 ? [GHOST, VAMPIRE, ZOMBIE] : other < 0.9 ? [VAMPIRE, ZOMBIE, GHOST] : [VAMPIRE, GHOST, ZOMBIE];
}

/** Lays everything along a path with its locks at the steps `locks`, or gives null if it doesn't fit. */
function furnish(path: number[], locks: number[], foes: number[], bad: Uint8Array, rand: Rand): Codes | null {
  const tiles = new Int8Array(CELLS).fill(ROCK), castle = path.length - 1;
  path.forEach((i) => { tiles[i] = PLAIN; });
  locks.forEach((n) => { tiles[path[n]] = LOCK; });
  tiles[path[0]] = START;
  tiles[path[castle]] = CASTLE;
  /** Puts something on a random empty tile between two steps and returns which, or -1. */
  const put = (code: number, from: number, to: number): number => {
    for (let tries = 0; tries < 12 && from <= to; tries++) {
      const n = from + upTo(to - from + 1, rand), i = path[n];
      if (tiles[i] === PLAIN && !(code === KEY && bad[i])) { tiles[i] = code; return n; }
    }
    return -1;
  };
  // Every monster has a lock of its own before it.
  const lastStep = [FIRST_FIGHT, castle - HOME_GAP - FIGHT_GAP, castle - HOME_GAP];
  let fights: number[] | null = null;
  for (let tries = 0; !fights && tries < 60; tries++) {
    const [a, b, c] = locks.map((n, k) => n + 1 + upTo(lastStep[k] - n, rand));
    if (b - a >= FIGHT_GAP && c - b >= FIGHT_GAP && spaced(path[a], path[b], path[c]) && [a, b, c].every((n) => tiles[path[n]] === PLAIN)) fights = [a, b, c];
  }
  if (!fights) return null;
  fights.forEach((n, k) => { tiles[path[n]] = foes[k]; });
  // He can carry one key, so there is one before each lock. A weapon only has to come before the first monster that takes it.
  const firstFor = (weapon: number) => fights.find((_, k) => NEEDS[foes[k]] & GIVES[weapon])!;
  if (locks.some((n, k) => put(KEY, k ? locks[k - 1] + 1 : 1, n - 1) < 0)) return null;
  if ([SWORD, SHIELD, GARLIC].some((weapon) => put(weapon, 1, firstFor(weapon) - 1) < 0)) return null;
  const digs = [0, 0, 0, 0].map(() => put(SHOVEL, 1, castle - 1)).sort((a, b) => a - b);
  if (digs[0] < 0) return null;
  tiles[path[digs[1]]] = tiles[path[digs[3]]] = HOLE;
  return nearKeys(tiles, path[0]) >= NEAR_KEYS ? tiles : null;
}

/** Whether a board still follows the rules after a swap. The locks never move. */
function allowed(tiles: Codes, path: number[], foes: number[], bad: Uint8Array): boolean {
  const castle = path.length - 1, fights: number[] = [];
  let pack = 0, locks = 0;
  for (let n = 1; n < castle; n++) {
    const code = tiles[path[n]];
    pack = step(pack, code);
    if (pack < 0 || (code === KEY && bad[path[n]])) return false;
    if (code === LOCK) locks++;
    if (!toFoe(code)) continue;
    if (code !== foes[fights.length] || fights.length >= locks || castle - n < HOME_GAP) return false;
    if (fights.length ? n - fights[fights.length - 1] < FIGHT_GAP : n > FIRST_FIGHT) return false;
    fights.push(n);
  }
  return spaced(path[fights[0]], path[fights[1]], path[fights[2]]) && nearKeys(tiles, path[0]) >= NEAR_KEYS;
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

/** How many swaps to try on each board. */
const SWAPS = 600;

/** Swaps tiles around, keeping each swap that makes the board better and leaves it with one solution. */
function improve(tiles: Codes, path: number[], foes: number[], bad: Uint8Array, others: number[][], rand: Rand): Codes {
  const score = (t: Codes) => 4 * comebacks(t, path) + temptation(t, path, others) - 3 * dullness(t, path);
  let best = tiles, bestScore = score(tiles);
  for (let n = 0; n < SWAPS; n++) {
    const a = path[1 + upTo(path.length - 2, rand)], b = path[1 + upTo(path.length - 2, rand)];
    if (best[a] === best[b] || best[a] === LOCK || best[b] === LOCK) continue;
    const swapped = best.slice();
    swapped[a] = best[b];
    swapped[b] = best[a];
    if (!allowed(swapped, path, foes, bad)) continue;
    const swappedScore = score(swapped);
    if (swappedScore <= bestScore || !oneWayHome(swapped, path) || !deep(swapped, path, rand)) continue;
    best = swapped;
    bestScore = swappedScore;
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
function startsOn(loop: number[], doors: Set<number>): { path: number[]; locks: number[] }[] {
  const castle = loop.length - 1;
  return [loop, loop.slice().reverse()].flatMap((way) => way.flatMap((_, from) => {
    const path = [...way.slice(from), ...way.slice(0, from)];
    const locks = path.flatMap((i, n) => (doors.has(i) ? [n] : []));
    const room = locks[0] > 0 && locks[0] < FIRST_FIGHT && locks[1] < castle - HOME_GAP - FIGHT_GAP && locks[2] < castle - HOME_GAP;
    return room ? [{ path, locks }] : [];
  }));
}

/** A new board without energy, with exactly one solution. */
export function makeMap(rand: Rand = Math.random): Journey {
  const foes = fightOrder(rand);
  for (;;) {
    const loop = growLoop(CELLS - NO_ENERGY.rocks, rand), open = new Uint8Array(CELLS);
    loop.forEach((i) => { open[i] = 1; });
    const doors = new Set(draw(loop.filter((i) => isDoorway(i, (x) => !open[x])), NO_ENERGY.counts.lock!, rand));
    if (doors.size < NO_ENERGY.counts.lock!) continue;
    const bad = noKeys(open, doors), empty = Int8Array.from(open, (o) => (o ? PLAIN : ROCK));
    for (const { path, locks } of draw(startsOn(loop, doors), 12, rand)) {
      let tiles: Codes | null = null;
      for (let tries = 0; !tries || (!tiles && tries < 6); tries++) {
        tiles = furnish(path, locks, foes, bad, rand);
        if (tiles && !(oneWayHome(tiles, path) && deep(tiles, path, rand))) tiles = null;
      }
      if (!tiles) continue;
      // The rocks alone must never give the answer away.
      const others = waysHome(empty, path[0], path[path.length - 1], 60, 4000).ways;
      if (others.length < 2) continue;
      const best = improve(tiles, path, foes, bad, others, rand);
      if (dullness(best, path)) continue;
      return { tiles: Array.from(best, (code) => TILES[code]), solution: path, monster: MONSTERS[0] };
    }
  }
}

/** What a map from the editor comes to: up to two ways home. Not `sure` when it is too open to try everything. */
export interface MapCheck { ways: number[][]; sure: boolean }
export function checkMap(tiles: Tile[], effort = 400_000): MapCheck {
  const { ways, sure } = waysHome(Int8Array.from(tiles, (t) => TILES.indexOf(t)), tiles.indexOf('start'), tiles.indexOf('castle'), 2, effort);
  return { ways, sure: sure || ways.length > 1 };
}
