import { CELLS, SIZE, neighbors, type Tile } from './journey';
import { seeded } from './rng';

/**
 * Blocked tiles are drawn as clumps of trees that close up where two of them touch. The same tile always grows the same
 * trees, so painting in the map editor doesn't stir the ones that are there already.
 */

/** Lengths are in hundredths of a tile. `x` and `y` are where the trunk meets the ground. */
export interface Tree { x: number; y: number; width: number; height: number; leafy: boolean; /** 0 to 1, for small differences in color. */ tone: number }

export const TILE = 100;
/** How far treetops may reach into an open tile above. */
export const MOST_OVER = 14;
/** What stays free along the other edges to open tiles and to the edge of the board. */
const MARGIN = 2;

/** Whether a tree stays over blocked tiles, apart from its top. */
export function fits({ x, y, width, height }: Tree, blocked: (i: number) => boolean): boolean {
  const left = x - width / 2 - MARGIN, right = x + width / 2 + MARGIN, top = y - height, bottom = y + MARGIN;
  if (left < 0 || right > SIZE * TILE || top < MARGIN || bottom > SIZE * TILE) return false;
  for (let row = Math.floor(top / TILE); row * TILE < bottom; row++) {
    for (let col = Math.floor(left / TILE); col * TILE < right; col++) {
      const i = row * SIZE + col, below = i + SIZE;
      if (!blocked(i) && !(below < CELLS && blocked(below) && (row + 1) * TILE - top <= MOST_OVER)) return false;
    }
  }
  return true;
}

/** Where the trees of a single tile stand, across and down. Fewer of them stand further apart. */
const CLUMPS: [number, number][][] = [
  [[50, 50], [26, 76], [73, 96]],
  [[53, 48], [75, 73], [28, 97]],
  [[28, 48], [73, 60], [40, 79], [74, 97]],
  [[69, 47], [29, 63], [66, 80], [27, 97]],
  [[29, 52], [71, 45], [52, 67], [25, 84], [75, 97]],
  [[72, 54], [31, 46], [50, 72], [76, 85], [27, 97]],
];

export function growForest(tiles: Tile[]): Tree[] {
  const blocked = (i: number) => tiles[i] === 'rock', trees: Tree[] = [];
  tiles.forEach((tile, i) => {
    if (tile !== 'rock') return;
    const rand = seeded(`trees ${i}`), left = (i % SIZE) * TILE, top = Math.floor(i / SIZE) * TILE;
    /** Plants a tree near a spot, moving and shrinking it until it fits. */
    const plant = (x: number, y: number) => {
      const leafy = rand() < Math.min(1, Math.max(0, (y / (SIZE * TILE) - 0.2) / 0.6)), tone = rand();
      const size = 58 + rand() * 13, dx = (rand() - 0.5) * 12, dy = (rand() - 0.5) * 12;
      for (let n = 0; n < 24; n++) {
        const height = size * (1 - (n % 6) * 0.05), near = 1 - Math.floor(n / 6) / 3;
        // Nudged into the tile first, as far as its size asks for.
        const width = height * (leafy ? 0.8 : 0.66), reach = width / 2 + MARGIN;
        const inX = near === 1 ? x + dx : Math.min(left + TILE - reach, Math.max(left + reach, x + dx * near));
        const inY = near === 1 ? Math.min(y + dy, y < top + TILE ? top + TILE - MARGIN : Infinity) : Math.min(top + TILE - MARGIN, Math.max(top + height - MOST_OVER + 1, y + dy * near));
        const tree = { x: inX, y: top === 0 ? Math.max(inY, height + MARGIN) : inY, width, height, leafy, tone };
        if (fits(tree, blocked)) { trees.push(tree); return; }
      }
    };
    for (const [x, y] of CLUMPS[Math.floor(rand() * CLUMPS.length)]) plant(left + x, top + y);
    // Over the edges shared with a blocked tile to the right and below.
    if (neighbors(i).includes(i + 1) && blocked(i + 1)) { plant(left + TILE, top + 48 + rand() * 20); plant(left + TILE, top + 78 + rand() * 18); }
    if (i + SIZE < CELLS && blocked(i + SIZE)) { plant(left + 32, top + TILE + 8 + rand() * 24); plant(left + 68, top + TILE + 8 + rand() * 24); }
  });
  // Trees further down stand in front.
  return trees.sort((a, b) => a.y - b.y);
}
