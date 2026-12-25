import type { KingdomRoundStats } from '../model/types';
import { FC_LEVELS } from './foodchain';
import { shuffle } from './rng';

/**
 * Animal Kingdom's board: a 7 × 7 grid with scenery that stays in view, three groups of hidden animals, and a
 * lion that walks in from one edge, eats one animal of each kind and leaves over an edge. Squares are numbered
 * row by row from the top left.
 */
export const SIZE = 7;
const CELLS = Array.from({ length: SIZE * SIZE }, (_, i) => i);

export type Scenery = 'rock' | 'mushroom' | 'tree' | 'wheat';
export const SCENERY: Record<Scenery, string> = { rock: '🪨', mushroom: '🍄', tree: '🌳', wheat: '🌾' };
export const SCENERY_COUNT = 8;
export const MAX_MUSHROOMS = 1;
/** Scenery tiles that touch, corners included, form clumps of at most this many. */
export const MAX_CLUMP = 3;

export type Animal = 'mouse' | 'snake' | 'goat' | 'hippo' | 'orangutan' | 'giraffe' | 'zebra';
export const ANIMALS: Record<Animal, { emoji: string; one: string; many: string }> = {
  mouse: { emoji: '🐁', one: 'mouse', many: 'mice' },
  snake: { emoji: '🐍', one: 'snake', many: 'snakes' },
  goat: { emoji: '🐐', one: 'goat', many: 'goats' },
  hippo: { emoji: '🦛', one: 'hippo', many: 'hippos' },
  orangutan: { emoji: '🦧', one: 'orangutan', many: 'orangutans' },
  giraffe: { emoji: '🦒', one: 'giraffe', many: 'giraffes' },
  zebra: { emoji: '🦓', one: 'zebra', many: 'zebras' },
};
export const LION = '🦁';
/** Kinds of animal in a game, and so also the lion's meals. */
export const KINDS = 3;

export const GROUP_SIZES = [3, 4, 5, 6];
export const DEFAULT_GROUP = 4;
/** How long a full group stays in view; null = never hides, which is practice. */
export const KINGDOM_HIDE_CHOICES: (number | null)[] = [2000, 4000, 6000, 12000, null];
export const DEFAULT_KINGDOM_HIDE = 4000;
/** Time to answer each question; null = no limit. */
export const ANSWER_CHOICES: (number | null)[] = [5000, 10000, 20000, null];
export const DEFAULT_ANSWER = 20000;

export const rowOf = (i: number) => Math.floor(i / SIZE);
export const colOf = (i: number) => i % SIZE;
export const onEdge = (i: number) => rowOf(i) === 0 || colOf(i) === 0 || rowOf(i) === SIZE - 1 || colOf(i) === SIZE - 1;
const gap = (a: number, b: number) => [Math.abs(rowOf(a) - rowOf(b)), Math.abs(colOf(a) - colOf(b))];
/** Next to each other: above, below, left or right. */
export const adjacent = (a: number, b: number) => { const [r, c] = gap(a, b); return r + c === 1; };
export const diagonal = (a: number, b: number) => { const [r, c] = gap(a, b); return r === 1 && c === 1; };
/** Steps from one square to another; a diagonal is two. */
export const steps = (a: number, b: number) => { const [r, c] = gap(a, b); return r + c; };
const NEIGHBOURS = CELLS.map((i) => CELLS.filter((j) => adjacent(i, j)));

/**
 * Whether scenery on these squares leaves the board open: no clump of more than three tiles, and nothing diagonal
 * to a scenery tile on the edge. Checked over every layout of eight: none that passes cuts any square off.
 */
export function sceneryOk(cells: number[]): boolean {
  if (cells.some((a) => onEdge(a) && cells.some((b) => diagonal(a, b)))) return false;
  const seen = new Set<number>();
  for (const from of cells) {
    if (seen.has(from)) continue;
    const clump = [from];
    seen.add(from);
    for (const a of clump) {
      for (const b of cells) {
        if (!seen.has(b) && (adjacent(a, b) || diagonal(a, b))) { seen.add(b); clump.push(b); }
      }
    }
    if (clump.length > MAX_CLUMP) return false;
  }
  return true;
}

/** How a group is laid out: one loose cluster, or well apart. */
export type Spread = 'close' | 'far';
/** In order of appearance: the far group comes second, to split up the close ones. */
const SPREADS: Spread[] = ['close', 'far', 'close'];
/** Each animal of a close group is at most this many steps from one placed before it. */
export const CLOSE_STEPS = 2;
/** Animals of a far group are at least this many steps from each other. */
export const FAR_STEPS = 3;

/** Whether an animal stands between two animals of other kinds, above and below it or left and right of it. */
export function boxedIn(i: number, kindAt: Map<number, unknown>): boolean {
  const other = (j: number) => kindAt.has(j) && kindAt.get(j) !== kindAt.get(i);
  return (rowOf(i) > 0 && rowOf(i) < SIZE - 1 && other(i - SIZE) && other(i + SIZE))
    || (colOf(i) > 0 && colOf(i) < SIZE - 1 && other(i - 1) && other(i + 1));
}

export interface KingdomGame {
  scenery: Map<number, Scenery>;
  /** In the order they appear, each with its squares in the order they appear. */
  groups: { animal: Animal; spread: Spread; cells: number[] }[];
  /** Every square the lion steps on, in order. */
  path: number[];
  /** Where the lion eats, in order: one animal of each kind. */
  meals: number[];
  /** The kind to find in the first question. */
  asked: Animal;
}

const pick = <T,>(xs: T[], rand: () => number) => xs[Math.floor(rand() * xs.length)];

const MIN_PATH = 16, MAX_PATH = 28;
/** Animals the lion walks over in all, so its route doesn't give its meals away. */
const MIN_CROSSED = KINDS + 2;
/** Steps between two meals, and from an edge to the nearest one. */
const MEAL_GAP = 3, EDGE_GAP = 2;

/** One try at a walk from edge to edge that never repeats a square, or null if it ran into a dead end. */
function walk(blocked: Set<number>, rand: () => number): number[] | null {
  const path = [pick(CELLS.filter((i) => onEdge(i) && !blocked.has(i)), rand)];
  const goal = MIN_PATH + Math.floor(rand() * 9);
  while (path.length < goal || !onEdge(path[path.length - 1])) {
    const open = NEIGHBOURS[path[path.length - 1]].filter((j) => !blocked.has(j) && !path.includes(j));
    if (!open.length || path.length >= MAX_PATH) return null;
    path.push(pick(open, rand));
  }
  return path;
}

/** Three stops on the path, one per kind, spaced out; null if this path has none. */
function chooseMeals(path: number[], kindAt: Map<number, Animal>, kinds: Animal[], rand: () => number): number[] | null {
  const stops = kinds.map((k) => path.flatMap((cell, at) => (kindAt.get(cell) === k ? [at] : [])));
  if (stops.some((s) => !s.length) || stops.flat().length < MIN_CROSSED) return null;
  for (let tries = 0; tries < 12; tries++) {
    const at = stops.map((s) => pick(s, rand)).sort((a, b) => a - b);
    if (at[0] >= EDGE_GAP && path.length - 1 - at[at.length - 1] >= EDGE_GAP
      && at.every((x, i) => i === 0 || x - at[i - 1] >= MEAL_GAP)) return at.map((x) => path[x]);
  }
  return null;
}

/**
 * Squares for each group, in the order given, so that no animal ends up boxed in. The whole board is planned before
 * anything shows. The far group is placed first, while there is room. Null if a group runs out of squares.
 */
function placeGroups(spreads: Spread[], size: number, blocked: Set<number>, rand: () => number): number[][] | null {
  const groups: number[][] = spreads.map(() => []);
  const groupAt = new Map<number, number>();
  const order = [...spreads.keys()].sort((a, b) => Number(spreads[b] === 'far') - Number(spreads[a] === 'far'));
  for (const g of order) {
    const mine = groups[g];
    while (mine.length < size) {
      const open = CELLS.filter((i) => {
        if (blocked.has(i) || groupAt.has(i)) return false;
        if (mine.length && !(spreads[g] === 'close' ? mine.some((m) => steps(m, i) <= CLOSE_STEPS) : mine.every((m) => steps(m, i) >= FAR_STEPS))) return false;
        // Neither this animal nor a neighbor may become boxed in.
        groupAt.set(i, g);
        const boxes = [i, ...NEIGHBOURS[i]].some((j) => groupAt.has(j) && boxedIn(j, groupAt));
        groupAt.delete(i);
        return !boxes;
      });
      if (!open.length) return null;
      const cell = pick(open, rand);
      mine.push(cell);
      groupAt.set(cell, g);
    }
  }
  return groups;
}

/** Gives each scenery square its look, with at most one mushroom. */
function dress(cells: number[], rand: () => number): Map<number, Scenery> {
  const looks = Object.keys(SCENERY) as Scenery[];
  let mushrooms = 0;
  return new Map(cells.map((i) => {
    const look = pick(mushrooms < MAX_MUSHROOMS ? looks : looks.filter((x) => x !== 'mushroom'), rand);
    if (look === 'mushroom') mushrooms++;
    return [i, look];
  }));
}

export function makeKingdom(groupSize: number, rand: () => number = Math.random): KingdomGame {
  for (;;) {
    const rocks = shuffle(CELLS, rand).slice(0, SCENERY_COUNT);
    if (!sceneryOk(rocks)) continue;
    const animals = shuffle(Object.keys(ANIMALS) as Animal[], rand).slice(0, KINDS);
    const blocked = new Set(rocks);
    // Nearly every try works; the rare board where a group runs out of squares starts over.
    const placed = placeGroups(SPREADS, groupSize, blocked, rand);
    if (!placed) continue;
    const groups = animals.map((animal, k) => ({ animal, spread: SPREADS[k], cells: placed[k] }));
    const kindAt = new Map(groups.flatMap((g) => g.cells.map((i) => [i, g.animal] as const)));
    // A walk usually turns up within 20 tries. A board that needs far more is dropped for a new one.
    for (let tries = 0; tries < 2000; tries++) {
      const path = walk(blocked, rand);
      const meals = path && chooseMeals(path, kindAt, animals, rand);
      if (!path || !meals) continue;
      return { scenery: dress(rocks, rand), groups, path, meals, asked: pick(animals, rand) };
    }
  }
}

/** The asked animals the lion left: the answers to the first question. */
export function remaining(g: KingdomGame): number[] {
  return g.groups.find((x) => x.animal === g.asked)!.cells.filter((i) => !g.meals.includes(i));
}

/** Which way from a wrong lion answer to the meal beside it. */
export type Direction = 'up' | 'down' | 'left' | 'right';

/**
 * A wrong lion answer directly above, below, left or right of a square where the lion ate is a near miss, unless the
 * player found that square: this is the way to it, or null if there is none. `picks` are all the player's answers.
 */
export function nearMiss(cell: number, meals: number[], picks: number[]): Direction | null {
  if (meals.includes(cell)) return null;
  const to = meals.find((m) => adjacent(m, cell) && !picks.includes(m));
  if (to === undefined) return null;
  if (rowOf(to) !== rowOf(cell)) return rowOf(to) < rowOf(cell) ? 'up' : 'down';
  return colOf(to) < colOf(cell) ? 'left' : 'right';
}

/** Easy to Very Hard are groups of 3 to 6. The multipliers are Food Chain's, so the top scores match its own. */
const KINGDOM_NAMES = ['Easy', 'Medium', 'Hard', 'Very Hard'];
export const KINGDOM_LEVELS = GROUP_SIZES.map((groupSize, k) => ({ name: KINGDOM_NAMES[k], groupSize, mult: FC_LEVELS[k].mult }));
/** What a near miss is worth, and the bonus for a game with every answer right, both counted in right answers. */
export const NEAR_WORTH = 0.5, PERFECT_BONUS = 2;
export const answerCount = (level: number) => KINGDOM_LEVELS[level].groupSize - 1 + KINDS;

/** Every answer is worth the same, and all of them right earns the bonus: 100 points in all, times the level. */
export function kingdomPoints(s: Pick<KingdomRoundStats, 'level' | 'animalsRight' | 'mealsRight' | 'mealsNear'>): number {
  const total = answerCount(s.level), right = s.animalsRight + s.mealsRight;
  const earned = right + s.mealsNear * NEAR_WORTH + (right === total ? PERFECT_BONUS : 0);
  return Math.round((earned / (total + PERFECT_BONUS)) * 100 * KINGDOM_LEVELS[s.level].mult);
}
