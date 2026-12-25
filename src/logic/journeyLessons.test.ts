import { describe, expect, it } from 'vitest';
import { CELLS, isFoe, legalPath, tryStep, walk, type Journey } from './journey';
import { LESSONS, lessonJourney, sceneOf, tipFor, type Lesson } from './journeyLessons';
import { checkAxeMap, checkMap } from './journeySolver';

const lessons = LESSONS.map((lesson) => ({ lesson, journey: lessonJourney(lesson) }));
const sceneAt = (j: Journey, path: number[]) => sceneOf(j, path, walk(j.tiles, path, j.axe));
/** The captions while walking a path from the castle, by name. */
function captions(lesson: Lesson, j: Journey, path: number[]): string[] {
  const seen = new Set<string>();
  for (let n = 1; n <= path.length; n++) { const tip = tipFor(lesson, sceneAt(j, path.slice(0, n)), seen); if (tip) seen.add(tip.id); }
  return [...seen];
}
/** Calls back for every path that can be walked. */
function everyPath(j: Journey, visit: (path: number[]) => void) {
  const go = (path: number[]) => {
    visit(path);
    if (path.length > 1 && j.tiles[path[path.length - 1]] === 'castle') return;
    for (const i of sceneAt(j, path).open) go([...path, i]);
  };
  go([j.solution[0]]);
}

describe('the tutorial maps', () => {
  it('have exactly one way home', () => {
    for (const { journey: { tiles, axe, fences, solution } } of lessons) {
      expect(tiles).toHaveLength(CELLS);
      expect(tiles.every(Boolean)).toBe(true);
      const found = axe ? checkAxeMap(tiles, fences) : checkMap(tiles, fences);
      expect([found.sure, found.ways.length, 'without' in found && found.without]).toEqual([true, 1, false]);
      expect(legalPath(tiles, solution, axe, fences)).toBe(true);
    }
  });
  it('have monsters only on the first, and the axe and churches only on the last', () => {
    expect(lessons.map(({ journey: { tiles } }) => tiles.filter(isFoe).length)).toEqual([3, 0, 0]);
    expect(lessons.map(({ journey: { axe } }) => !!axe)).toEqual([false, false, true]);
    expect(lessons.map(({ journey: { tiles } }) => tiles.includes('church'))).toEqual([false, false, true]);
    expect(lessons[1].journey.tiles).toEqual(expect.arrayContaining(['hole', 'lock', 'key', 'shovel']));
  });
  it('lead him past the zombie before he can get to the sword', () => {
    const { journey: j } = lessons[0], zombie = j.tiles.indexOf('zombie'), sword = j.tiles.indexOf('sword');
    everyPath(j, (path) => {
      if (path[path.length - 1] !== sword) return;
      expect(path.slice(0, -1).some((_, n) => tryStep(j.tiles, path.slice(0, n + 1), zombie) === 'noSword')).toBe(true);
    });
  });
  it('lead him past a second shovel while he still carries one', () => {
    const { journey: j } = lessons[1];
    expect(j.solution.some((_, n) => n > 0 && n < j.solution.length - 1 && [...sceneAt(j, j.solution.slice(0, n + 1)).shut.values()].includes('has-shovel'))).toBe(true);
  });
  it('use the church twice on the last', () => {
    const { journey: { tiles, solution } } = lessons[2];
    expect(solution.filter((i) => tiles[i] === 'church')).toHaveLength(2);
  });
});

describe('the captions', () => {
  it('tell everything along the way home', () => {
    expect(lessons.map(({ lesson, journey }) => captions(lesson, journey, journey.solution))).toMatchInlineSnapshot(`
      [
        [
          "start",
          "once",
          "zombie",
          "sword",
          "back",
          "hunt",
          "candle",
          "garlic",
          "home",
        ],
        [
          "start",
          "fence",
          "lock",
          "hole",
          "shovel",
          "full",
          "key",
          "used",
          "both",
        ],
        [
          "axe",
          "church",
          "again",
          "hole",
          "cut",
          "used",
        ],
      ]
    `);
  });
  it('point back to the last right tile wherever he gets stuck', () => {
    for (const { lesson, journey: j } of lessons) {
      let dead = 0;
      everyPath(j, (path) => {
        const s = sceneAt(j, path), tip = tipFor(lesson, s, new Set());
        if (path.length > 1 && s.here === 'castle') { expect(tip).toBeNull(); expect(path).toEqual(j.solution); return; }
        if (s.open.length) { expect(tip?.id).not.toBe('stuck'); return; }
        dead++;
        expect(tip!.id).toBe('stuck');
        const back = path.indexOf(tip!.at as number);
        expect(path.slice(0, back + 1)).toEqual(j.solution.slice(0, back + 1));
        expect(back).toBeLessThan(path.length - 1);
      });
      expect(dead).toBeGreaterThan(0);
    }
  });
});
