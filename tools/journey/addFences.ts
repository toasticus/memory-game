import { readFileSync } from 'node:fs';
import { readMap } from '../../src/logic/journeyEditor';
import { fenceText } from '../../src/logic/journeyFences';
import { TILES, checkMap } from '../../src/logic/journeySolver';
import { hardFences, mediumFences } from './fences';

/**
 * Picks new fences for all maps of a file and prints the maps with them: npm run fences -- <file> medium|hard [part] [of]
 * It takes less than a second for each map, so run a few parts at once and put them together in order.
 */
const [file, level, part = '1', of = '1'] = process.argv.slice(2);
if (level !== 'medium' && level !== 'hard') throw new Error('Say medium or hard');
const lines = readFileSync(file, 'utf8').trim().split('\n');
const size = Math.ceil(lines.length / Number(of)), from = (Number(part) - 1) * size;
for (const line of lines.slice(from, from + size)) {
  if (line.startsWith('= ')) { console.log(line); continue; }
  const map = line.slice(0, 64), tiles = readMap(map), codes = Int8Array.from(tiles, (t) => TILES.indexOf(t));
  const fences = (level === 'hard' ? hardFences : mediumFences)(codes, checkMap(tiles).ways[0]);
  console.log([map, ...fences.sort((a, b) => a - b).map(fenceText)].join(' '));
}
