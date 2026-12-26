import type { KingdomRoundStats } from '../model/types';
import { FC_LEVELS } from './foodchain';
import { shuffle } from './rng';

/**
 * Animal Kingdom's board: a 7 × 7 grid with scenery that stays in view, three or four groups of hidden animals, and a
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

/** How a group is laid out: together in one section of the board, or well apart. */
export type Spread = 'close' | 'far';
/** The far group comes second, to split up the close ones. */
const FAR_GROUP = 1;
/** Animals of a far group are at least this many steps from each other. */
export const FAR_STEPS = 3;

/** Easy to Expert. The multipliers are Food Chain's, so the top scores match its own. */
export const KINGDOM_LEVELS: {
  name: string; groups: number; groupSize: number; mult: number;
  /** How long a full group stays in view, and the time to answer each question (null = no limit), in ms. */
  hideMs: number; answerMs: number | null;
  /** Close groups whose section must touch the edge of the board. */
  onBorder: number[];
  /** The most squares the third group's section may share with the first's. */
  maxShared: number;
}[] = [
  { name: 'Easy', groups: 3, groupSize: 3, mult: FC_LEVELS[0].mult, hideMs: 8000, answerMs: null, onBorder: [0, 2], maxShared: 4 },
  { name: 'Medium', groups: 3, groupSize: 4, mult: FC_LEVELS[1].mult, hideMs: 6000, answerMs: 30_000, onBorder: [0], maxShared: 6 },
  { name: 'Hard', groups: 3, groupSize: 5, mult: FC_LEVELS[2].mult, hideMs: 5000, answerMs: 20_000, onBorder: [], maxShared: 8 },
  { name: 'Expert', groups: 4, groupSize: 4, mult: FC_LEVELS[3].mult, hideMs: 4000, answerMs: 16_000, onBorder: [0, 2], maxShared: 8 },
];
export const DEFAULT_LEVEL = 1;

/** Every section of one shape (rows × columns) that fits on the board. */
const sections = (rows: number, cols: number) => CELLS.filter((i) => rowOf(i) + rows <= SIZE && colOf(i) + cols <= SIZE)
  .map((corner) => CELLS.filter((i) => rowOf(i) >= rowOf(corner) && rowOf(i) < rowOf(corner) + rows
    && colOf(i) >= colOf(corner) && colOf(i) < colOf(corner) + cols));
/** A close group's section is 4 × 4 half the time, and otherwise 3 × 5 or 5 × 3. */
const SHAPES = [sections(4, 4), sections(4, 4), sections(3, 5), sections(5, 3)];
/** Squares left empty in a section once its group is in. */
export const SECTION_ROOM = 3;
export const shared = (a: number[], b: number[]) => a.filter((i) => b.includes(i)).length;

/** Whether an animal stands between two animals of other kinds, above and below it or left and right of it. */
export function boxedIn(i: number, kindAt: Map<number, unknown>): boolean {
  const other = (j: number) => kindAt.has(j) && kindAt.get(j) !== kindAt.get(i);
  return (rowOf(i) > 0 && rowOf(i) < SIZE - 1 && other(i - SIZE) && other(i + SIZE))
    || (colOf(i) > 0 && colOf(i) < SIZE - 1 && other(i - 1) && other(i + 1));
}

export interface KingdomGame {
  scenery: Map<number, Scenery>;
  /** In the order they appear, each with its squares in the order they appear. */
  groups: { animal: Animal; spread: Spread; cells: number[]; /** The part of the board a close group is in; never shown. */ section: number[] | null }[];
  /** Every square the lion steps on, in order. */
  path: number[];
  /** Where the lion eats, in order: one animal of each kind. */
  meals: number[];
  /** The kind to find in the first question. */
  asked: Animal;
}

const pick = <T,>(xs: T[], rand: () => number) => xs[Math.floor(rand() * xs.length)];

const MIN_PATH = 16, MAX_PATH = 28;
/** Animals the lion walks over without eating them, at the least, so its route doesn't give its meals away. */
const MIN_SPARED = 2;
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

/** Stops on the path, one per kind, spaced out; null if this path has none. */
function chooseMeals(path: number[], kindAt: Map<number, Animal>, kinds: Animal[], rand: () => number): number[] | null {
  const stops = kinds.map((k) => path.flatMap((cell, at) => (kindAt.get(cell) === k ? [at] : [])));
  if (stops.some((s) => !s.length) || stops.flat().length < kinds.length + MIN_SPARED) return null;
  for (let tries = 0; tries < 12; tries++) {
    const at = stops.map((s) => pick(s, rand)).sort((a, b) => a - b);
    if (at[0] >= EDGE_GAP && path.length - 1 - at[at.length - 1] >= EDGE_GAP
      && at.every((x, i) => i === 0 || x - at[i - 1] >= MEAL_GAP)) return at.map((x) => path[x]);
  }
  return null;
}

/** The section for a close group, given the sections chosen before it; null if none of the shape drawn fits. */
function chooseSection(g: number, level: number, chosen: (number[] | null)[], isFree: (i: number) => boolean, rand: () => number): number[] | null {
  const { groupSize, onBorder, maxShared } = KINGDOM_LEVELS[level];
  let fits = pick(SHAPES, rand).filter((s) => s.filter(isFree).length >= groupSize + SECTION_ROOM
    && (!onBorder.includes(g) || s.some(onEdge)));
  if (g === 2) fits = fits.filter((s) => shared(s, chosen[0]!) <= maxShared);
  if (g === 3) {
    // The fourth group goes where the first and third left the most of the board unused.
    const unused = (s: number[]) => s.filter((i) => !chosen[0]!.includes(i) && !chosen[2]!.includes(i)).length;
    const most = Math.max(...fits.map(unused));
    fits = fits.filter((s) => unused(s) === most);
  }
  return fits.length ? pick(fits, rand) : null;
}

/**
 * Squares for each group, in order of appearance, so that no animal ends up boxed in, and the close groups'
 * sections. The whole board is planned before anything shows. The far group is placed first, while there is room.
 * Null if a group runs out of squares.
 */
function placeGroups(level: number, blocked: Set<number>, rand: () => number): { cells: number[]; section: number[] | null }[] | null {
  const { groups: count, groupSize } = KINGDOM_LEVELS[level];
  const groups: number[][] = Array.from({ length: count }, () => []);
  const chosen: (number[] | null)[] = groups.map(() => null);
  const groupAt = new Map<number, number>();
  const isFree = (i: number) => !blocked.has(i) && !groupAt.has(i);
  for (const g of [FAR_GROUP, ...groups.keys()].filter((g, k) => k === 0 || g !== FAR_GROUP)) {
    const mine = groups[g];
    if (g !== FAR_GROUP) {
      chosen[g] = chooseSection(g, level, chosen, isFree, rand);
      if (!chosen[g]) return null;
    }
    while (mine.length < groupSize) {
      const open = (chosen[g] ?? CELLS).filter((i) => {
        if (!isFree(i)) return false;
        if (g === FAR_GROUP && !mine.every((m) => steps(m, i) >= FAR_STEPS)) return false;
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
  return groups.map((cells, g) => ({ cells, section: chosen[g] }));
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

/** A board for a level, an index into KINGDOM_LEVELS. */
export function makeKingdom(level: number, rand: () => number = Math.random): KingdomGame {
  for (;;) {
    const rocks = shuffle(CELLS, rand).slice(0, SCENERY_COUNT);
    if (!sceneryOk(rocks)) continue;
    const animals = shuffle(Object.keys(ANIMALS) as Animal[], rand).slice(0, KINGDOM_LEVELS[level].groups);
    const blocked = new Set(rocks);
    // Nearly every try works; the rare board where a group runs out of squares starts over.
    const placed = placeGroups(level, blocked, rand);
    if (!placed) continue;
    const groups = animals.map((animal, k) => ({ animal, spread: k === FAR_GROUP ? 'far' as const : 'close' as const, ...placed[k] }));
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

/** What a near miss is worth, and the bonus for a game with every answer right, both counted in right answers. */
export const NEAR_WORTH = 0.5, PERFECT_BONUS = 2;
export const answerCount = (level: number) => KINGDOM_LEVELS[level].groupSize - 1 + KINGDOM_LEVELS[level].groups;

/** Every answer is worth the same, and all of them right earns the bonus: 100 points in all, times the level. */
export function kingdomPoints(s: Pick<KingdomRoundStats, 'level' | 'animalsRight' | 'mealsRight' | 'mealsNear'>): number {
  const total = answerCount(s.level), right = s.animalsRight + s.mealsRight;
  const earned = right + s.mealsNear * NEAR_WORTH + (right === total ? PERFECT_BONUS : 0);
  return Math.round((earned / (total + PERFECT_BONUS)) * 100 * KINGDOM_LEVELS[s.level].mult);
}

/**
 * Whether the phase panel shows a group's kind at a stage of the game (the groups come first, then the lion, then the
 * questions). Easy always shows it, Medium from its turn until the lion has left, Hard from its turn until the lion
 * comes, and Expert only during its turn.
 */
export function showsKind(level: number, group: number, stage: number): boolean {
  const lion = KINGDOM_LEVELS[level].groups;
  if (level === 0) return true;
  if (level === 3) return stage === group;
  return stage >= group && (level === 1 ? stage <= lion : stage < lion);
}
