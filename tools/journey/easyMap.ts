import { CELLS, SIZE, isDoorway } from '../../src/logic/journey';
import { CANDLE, CASTLE, GARLIC, GIVES, KEY, LOCK, NEEDS, PLAIN, ROCK, SWORD, waysHome, type Codes } from '../../src/logic/journeySolver';
import { SAFE_MOVES, easyFences, falseWays, openings, whole } from './fences';
import { EMPTY_BLOCK, emptyBlock, fightOrder, growLoop, noKeys } from './generate';

/**
 * Makes maps for the easy level, where new players learn to visit every tile: no holes, one or two locks, many blocked tiles
 * and several fences. Zack solved ten of them in 21 seconds each, about four times as fast as the maps before 2.2.
 */

type Rand = () => number;
/** The fewest tiles between two monsters, and the fewest steps between two fights. */
const FOE_SPACE = 3, FIGHT_GAP = 5;
/** Wrong orders he can go for at least, so that there is something to find out. */
export const EASY_ORDERS = 2;
/** Positions besides those on the way home that a skilled player can get to, at most. */
export const EASY_POSITIONS = 12;
/** The same for one who only sees dead ends, counting the way home. */
export const EASY_ALL_POSITIONS = 90;

const distance = (a: number, b: number) => Math.abs(Math.floor(a / SIZE) - Math.floor(b / SIZE)) + Math.abs((a % SIZE) - (b % SIZE));

/** A map with one solution, still without fences. */
function lay(rocks: number, locks: number, rand: Rand): { tiles: Codes; path: number[] } {
  const upTo = (n: number) => Math.floor(rand() * n), size = CELLS - rocks;
  for (;;) {
    const loop = growLoop(size, rand), open = new Uint8Array(CELLS), empty = new Int8Array(CELLS).fill(ROCK);
    loop.forEach((i) => { open[i] = 1; empty[i] = PLAIN; });
    const doors = new Set(loop.filter((i) => isDoorway(i, (x) => !open[x])));
    for (let start = 0; start < 8; start++) {
      const from = upTo(size), way = rand() < 0.5 ? 1 : size - 1, path = Array.from({ length: size + 1 }, (_, n) => loop[(from + way * n) % size]);
      const spots = path.flatMap((i, n) => (doors.has(i) && n > 3 && n < size - 8 ? [n] : []));
      if (spots.length < locks) continue;
      const bare = empty.slice();
      bare[path[0]] = CASTLE;
      // The rocks alone must never give the answer away.
      if (waysHome(bare, path[0], path[0], 3, 40_000).ways.length < 3) continue;
      for (let tries = 0; tries < 25; tries++) {
        const at = Array.from({ length: locks }, () => spots[upTo(spots.length)]).sort((a, b) => a - b);
        if (locks > 1 && at[1] - at[0] < 6) continue;
        const tiles = bare.slice(), noKey = noKeys(open, new Set(at.map((n) => path[n])));
        at.forEach((n) => { tiles[path[n]] = LOCK; });
        /** Puts something on an empty tile between two steps, if it finds one. */
        const put = (code: number, first: number, last: number) => {
          for (let k = 0; k < 12 && first <= last; k++) {
            const i = path[first + upTo(last - first + 1)];
            if (tiles[i] === PLAIN && !(code === KEY && noKey[i])) { tiles[i] = code; return true; }
          }
          return false;
        };
        if (!at.every((n, k) => put(KEY, k ? at[k - 1] + 1 : 2, n - 1))) continue;
        const foes = fightOrder(rand), first = 8 + upTo(12), second = first + FIGHT_GAP + upTo(10), last = second + FIGHT_GAP + upTo(10), fights = [first, second, last];
        if (last > size - 3 || last < size - 10 || fights.some((n) => tiles[path[n]] !== PLAIN)) continue;
        const [a, b, c] = fights.map((n) => path[n]);
        if (Math.min(distance(a, b), distance(b, c), distance(a, c)) < FOE_SPACE) continue;
        fights.forEach((n, k) => { tiles[path[n]] = foes[k]; });
        const neededAt = (weapon: number) => fights.find((_, k) => NEEDS[foes[k]] & GIVES[weapon])!;
        if (![SWORD, CANDLE, GARLIC].every((weapon) => put(weapon, 3, neededAt(weapon) - 2))) continue;
        if (emptyBlock((i) => tiles[i] === PLAIN) > EMPTY_BLOCK) continue;
        const { ways, sure } = waysHome(tiles, path[0], path[0], 2, 60_000);
        if (sure && ways.length === 1) return { tiles, path };
      }
    }
  }
}

/** Whether a map with its fences is easy, but not a walk without a choice. */
export function isEasy(tiles: Codes, path: number[], fences: number[]): boolean {
  if (openings(tiles, path[0], fences, SAFE_MOVES + 1).dead) return false;
  const { positions, orders } = falseWays(tiles, path, fences);
  return positions <= EASY_ALL_POSITIONS && whole(orders).length >= EASY_ORDERS
    && falseWays(tiles, path, fences, true).positions - path.length + 1 <= EASY_POSITIONS;
}

/** A new easy map with fences and its only solution. */
export function makeEasyMap(rocks: number, locks: number, rand: Rand): { tiles: Codes; path: number[]; fences: number[] } {
  for (;;) {
    const { tiles, path } = lay(rocks, locks, rand), fences = easyFences(tiles, path);
    if (fences && isEasy(tiles, path, fences)) return { tiles, path, fences };
  }
}
