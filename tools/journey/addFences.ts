import { readMap } from '../../src/logic/journeyEditor';
import { fenceText } from '../../src/logic/journeyFences';
import { readFileSync } from 'node:fs';
import { TILES, checkMap } from '../../src/logic/journeySolver';
import { pickFences } from './fences';

/**
 * Puts fences on every other map of a file and prints them all: npm run fences -- <file> [part] [of]
 * The others stay without, to compare them. The most a map can get goes from 3 to 8 in turn. It takes a second or so for each
 * map, so run a few parts at once and put them together in order.
 */
const [file, part = '1', of = '1'] = process.argv.slice(2);
const lines = readFileSync(file, 'utf8').trim().split('\n');
const size = Math.ceil(lines.length / Number(of)), from = (Number(part) - 1) * size;
lines.slice(from, from + size).forEach((line, n) => {
  if (line.startsWith('= ') || (from + n) % 2) { console.log(line.split(' ')[0] === '=' ? line : line.slice(0, 64)); return; }
  const tiles = readMap(line.slice(0, 64)), codes = Int8Array.from(tiles, (t) => TILES.indexOf(t));
  const fences = pickFences(codes, checkMap(tiles).ways[0], 3 + (((from + n) / 2) % 6));
  console.log([line.slice(0, 64), ...fences.map(fenceText)].join(' '));
});
