import { mapText } from '../../src/logic/journeyEditor';
import { TILES } from '../../src/logic/journeySolver';
import { fenceText } from '../../src/logic/journeyFences';
import { makeEasyMap } from './easyMap';
import { DIVIDED, LATE_WEAPON, baited, easy, gentle, makeAxeMap, makeMap, simpler, teased } from './generate';

/**
 * Makes maps and prints them one per line, in the letters of the map editor: npm run maps -- <count> <seed> [divided|late-weapon] [gentle|easy] [teased|baited] [2-locks] [1-hole] [axe]
 * Maps for the easy level, with their fences: npm run maps -- <count> <seed> level-1
 * A map takes a few seconds, so run a few at once with different seeds and put the results together in
 * the journey...Maps.txt of their level in src/logic, with ` axe` after those made with `axe`, where he has to cut down a tree.
 * Then `npm run fences` puts fences on medium and hard ones.
 */
/** Random numbers that don't repeat. The app's own ones start over after 4 billion, which a few hundred maps use up. */
function randomFrom(text: string): () => number {
  let [a, b, c, n] = [1, 2, 3, 1].map((k) => { let h = 2166136261 ^ k; for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619 + 2 * k); return h | 0; });
  const next = () => {
    const sum = (((a + b) | 0) + n) | 0;
    n = (n + 1) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    c = (c + sum) | 0;
    return (sum >>> 0) / 4294967296;
  };
  for (let k = 0; k < 20; k++) next();
  return next;
}

const [count, seed] = [Number(process.argv[2] ?? 10), process.argv[3] ?? 'maps'];
const has = (word: string) => process.argv.slice(4).includes(word), rand = randomFrom(seed);
let style = has('late-weapon') ? LATE_WEAPON : DIVIDED;
if (has('gentle')) style = gentle(style);
if (has('easy')) style = easy(style);
style = simpler(style, has('2-locks') ? 2 : style.locks, has('1-hole') ? 1 : style.holes);
if (has('teased')) style = teased(style);
if (has('baited')) style = baited(style);
const text = (tiles: Int8Array) => mapText(Array.from(tiles, (code) => TILES[code])).replaceAll('\n', '');
for (let n = 0; n < count; n++) {
  if (has('level-1')) {
    // 18 or 20 rocks and 1 or 2 locks, in turn.
    const { tiles, fences } = makeEasyMap(n % 2 ? 20 : 18, n % 4 < 2 ? 1 : 2, rand);
    console.log([text(tiles), ...fences.map(fenceText)].join(' '));
  } else console.log(text((has('axe') ? makeAxeMap : makeMap)(style, rand).tiles));
}
