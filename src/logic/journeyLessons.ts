import { FOES, isFoe, neighbors, tryStep, type Item, type Journey, type Knight, type Refusal, type Tile } from './journey';
import { readFence } from './journeyFences';
import { toJourney } from './journeyMaps';

/**
 * The tutorials of Hero's Journey: three small maps among the trees, each with one way home like any other map. A window
 * says what each is about, and after that captions beside the tiles answer what the player does.
 */

/** Where a caption points: a tile, his axe in the pack, or the panel with the monsters. */
export type Spot = number | 'axe' | 'hunt';
export interface Tip { id: string; text: string; at: Spot; /** Marks the tile as one he can't enter. */ no?: boolean }

/** What a caption can depend on. */
export interface Scene {
  journey: Journey; path: number[]; knight: Knight;
  /** The tile he stands on. */
  here: Tile;
  /** Tiles beside him that he can enter, and why he can't enter the others that he hasn't been on. */
  open: number[]; shut: Map<number, Refusal>;
  /** How far his path agrees with the way home, as the place in the path of the last right tile. */
  right: number;
}
/** A caption, or null while there is no reason for it. Each is shown once, the first one that applies. */
type Rule = [id: string, tip: (s: Scene) => Omit<Tip, 'id'> | null];
export interface Lesson { id: string; name: string; note: string; title: string; about: string; map: string[]; fences?: string[]; axe?: boolean; rules: Rule[] }

export function sceneOf(journey: Journey, path: number[], knight: Knight): Scene {
  const { tiles, solution, axe, fences } = journey, at = path[path.length - 1], open: number[] = [], shut = new Map<number, Refusal>();
  for (const i of neighbors(at)) {
    const step = tryStep(tiles, path, i, axe, fences, knight);
    if (step === 'ok') open.push(i); else if (step) shut.set(i, step);
  }
  let right = 0;
  while (right + 1 < path.length && path[right + 1] === solution[right + 1]) right++;
  return { journey, path, knight, here: tiles[at], open, shut, right };
}

const last = (s: Scene) => s.path[s.path.length - 1];
/** A tile of a kind that he hasn't been on yet. */
const ahead = (s: Scene, kind: Tile) => { const i = s.journey.tiles.findIndex((t, n) => t === kind && !s.path.includes(n)); return i < 0 ? null : i; };
/** A tile beside him that he can't enter for this reason. */
const barred = (s: Scene, ...why: Refusal[]) => [...s.shut].find(([, r]) => why.includes(r))?.[0] ?? null;
const barredFoe = (s: Scene, foe?: Tile) => [...s.shut.keys()].find((i) => (foe ? s.journey.tiles[i] === foe : isFoe(s.journey.tiles[i]))) ?? null;
/** The rule for a caption at a tile, for as long as there is one. */
const say = (id: string, text: string, where: (s: Scene) => Spot | null, no = false): Rule =>
  [id, (s) => { const at = where(s); return at === null ? null : { text, at, ...(no ? { no } : {}) }; }];
/** Beside a tile he can't enter. */
const blocked = (id: string, text: string, where: (s: Scene) => Spot | null) => say(id, text, where, true);
/** The first time he carries something. */
const carries = (id: Item, text: string, at: (s: Scene) => Spot | null = last) => say(id, text, (s) => (s.knight.pack[id] ? at(s) : null));

export const LESSONS: Lesson[] = [
  {
    id: 'monsters', name: 'Monsters', note: 'The basics: weapons, monsters, and the way home',
    title: 'Monsters and weapons',
    about: 'Lead the knight out of his castle, over every tile of the map, and back home. Three monsters stand in his way, and each takes its own weapons to defeat.',
    map: [
      '########',
      '########',
      '##.c...#',
      '##g###.#',
      '##G...Z#',
      '##.C#..#',
      '##V.#d.#',
      '########',
    ],
    rules: [
      say('start', 'Tap a tile with a blue outline to walk there, or drag the knight along.', (s) => (s.path.length === 1 ? s.journey.solution[1] : null)),
      blocked('zombie', 'You cannot move onto a monster tile without the weapons for it. The zombie takes a sword.', (s) => barredFoe(s, 'zombie')),
      carries('sword', 'This sword is enough to defeat the zombie. You keep your weapons until the end.', (s) => ahead(s, 'zombie') ?? last(s)),
      carries('candle', 'This candle is all you need to defeat the ghost.', (s) => ahead(s, 'ghost') ?? last(s)),
      ['garlic', (s) => (s.knight.pack.garlic && s.knight.pack.sword ? { text: 'The vampire takes both the sword and the garlic. Now you have them.', at: ahead(s, 'vampire') ?? last(s) } : null)],
      say('home', 'All monsters are defeated! Visit the tiles that are left, then go home to the castle.', (s) => (s.knight.beaten === FOES.length ? s.path[0] : null)),
      say('hunt', 'Well done! Up here you can see which weapons each monster takes.', (s) => (s.knight.beaten ? 'hunt' : null)),
      say('once', 'You can walk over each tile only once, and you have to reach every tile before you go home.', (s) => (s.path.length > 1 ? last(s) : null)),
      blocked('monster', 'You cannot move onto a monster tile without the weapons for it.', (s) => barredFoe(s)),
      say('back', 'You can retrace your steps as much as you want on any map. Tap any tile on your path to go back there.', (s) => (s.path.length > 6 ? s.path[s.path.length - 3] : null)),
    ],
  },
  {
    id: 'tools', name: 'Locks & holes', note: 'Keys, shovels, and a fence',
    title: 'Locks, holes and fences',
    about: 'No monsters this time. Keys open locks, and shovels get you across holes. A fence stands in the way too.',
    map: [
      '########',
      '########',
      '#v.....#',
      '#k.o##.#',
      '#v.l...#',
      '#.##..##',
      '#ko.#C.#',
      '###...l#',
    ],
    fences: ['F5d'],
    rules: [
      say('start', 'Reach every tile once and come back home, as always.', (s) => (s.path.length === 1 ? s.path[0] : null)),
      blocked('fence', 'You cannot climb over a fence. Find a way around it.', (s) => barred(s, 'fence')),
      blocked('lock', 'This tile is locked. You need a key to enter it.', (s) => barred(s, 'noKey')),
      blocked('hole', 'You need a shovel to get across a hole.', (s) => barred(s, 'noShovel')),
      blocked('full', 'You can carry only one of each tool at a time. Use the one you have before you take another.', (s) => barred(s, 'has-shovel', 'has-key')),
      carries('shovel', 'This shovel gets you across one hole, any one you like. Then it is used up.'),
      carries('key', 'This key opens one lock, any one you like. Then it is used up.'),
      say('used', 'Your shovel is used up, so now you can pick up another one.', (s) => (s.here === 'hole' ? ahead(s, 'shovel') : null)),
      say('both', 'You can carry a shovel and a key at the same time.', (s) => (s.knight.pack.shovel && s.knight.pack.key ? last(s) : null)),
    ],
  },
  {
    id: 'axe', name: 'Axe & church', note: 'Found on some of the harder maps',
    title: 'The axe and the church',
    about: 'Some of the harder maps give you an axe, and some have churches. This map has both, and no monsters.',
    map: [
      '########',
      '########',
      '##k...##',
      '#..oH.##',
      '###.C###',
      '#v#...##',
      '#.l...##',
      '########',
    ],
    axe: true,
    rules: [
      say('axe', 'You set out with an axe. It cuts a way through one tile of trees, and then it is used up.', (s) => (s.path.length === 1 ? 'axe' : null)),
      say('church', "This is a church. You can walk over it twice, but you don't have to. You just can't turn straight around onto it.", (s) => (s.here === 'church' ? last(s) : null)),
      say('cut', 'Only trees are left around you. Your axe can cut through one of these tiles. Which one leads on to more tiles?', (s) => (s.open.length && s.open.every((i) => s.journey.tiles[i] === 'rock') ? last(s) : null)),
      say('used', 'The axe is used up. Now you can walk on through here.', (s) => (s.here === 'rock' && s.open.length ? last(s) : null)),
      say('again', 'You have been on the church once. You can walk over it one more time, now or later.', (s) => {
        const i = s.open.find((n) => s.journey.tiles[n] === 'church');
        return i !== undefined && s.path.includes(i) ? i : null;
      }),
      blocked('hole', 'You need a shovel to get across a hole.', (s) => barred(s, 'noShovel')),
      blocked('lock', 'You need a key to enter a locked tile.', (s) => barred(s, 'noKey')),
    ],
  },
];

/** The board of a tutorial. */
export function lessonJourney({ map, axe, fences }: Lesson): Journey {
  const edges = fences?.map(readFence);
  return { ...toJourney(map.join(''), axe, edges), ...(axe ? { axe } : {}), ...(edges ? { fences: edges } : {}) };
}

/** With nowhere left to go: what is in the way, and the last tile that was right. */
function stuck(s: Scene, before: boolean): Tip {
  const cut = s.path.slice(s.right + 1).some((i) => s.journey.tiles[i] === 'rock');
  const why = [...s.shut.values()].includes('castle') ? 'You have to reach every tile before you can go home.'
    : barredFoe(s) !== null ? 'You cannot move onto a monster tile without the weapons for it.' : "You're stuck, there's no way on from here.";
  const more = cut ? ' Going back also gives you back your axe.' : before ? '' : ' You can retrace your steps as much as you want on any map.';
  return { id: 'stuck', text: `${why} Tap this tile to go back to it.${more}`, at: s.path[s.right] };
}

/** The next caption for where he stands, or null. `seen` has the names of those he has read. */
export function tipFor(lesson: Lesson, s: Scene, seen: ReadonlySet<string>): Tip | null {
  if (s.path.length > 1 && s.here === 'castle') return null;
  if (!s.open.length) return stuck(s, seen.has('stuck') || seen.has('back'));
  for (const [id, tip] of lesson.rules) {
    const found = !seen.has(id) && tip(s);
    if (found) return { id, ...found };
  }
  return null;
}

/** What to say when he taps a tile that he can't enter. */
export function refusal(why: Refusal, tile: Tile, at: number): Tip {
  const text = isFoe(tile) ? `You cannot move onto a monster tile without the weapons for it. ${{ zombie: 'The zombie takes a sword.', ghost: 'The ghost takes a candle.', vampire: 'The vampire takes a sword and garlic.' }[tile]}`
    : why === 'fence' ? 'You cannot climb over a fence.'
    : why === 'castle' ? 'You have to reach every tile before you can go home.'
    : why === 'noKey' ? 'You need a key to enter a locked tile.'
    : why === 'noShovel' ? 'You need a shovel to get across a hole.'
    : why === 'has-shovel' ? 'You can carry only one shovel at a time.'
    : why === 'has-key' ? 'You can carry only one key at a time.'
    : 'You cannot walk through trees.';
  return { id: 'refused', text, at, no: true };
}

const DONE_KEY = 'herosJourney.lessons';
export function lessonsDone(): string[] {
  try { const done = JSON.parse(localStorage.getItem(DONE_KEY) ?? '[]'); return Array.isArray(done) ? done : []; } catch { return []; }
}
export function finishLesson(id: string) {
  try { localStorage.setItem(DONE_KEY, JSON.stringify([...new Set([...lessonsDone(), id])])); } catch { /* private mode */ }
}
