import { describe, expect, it } from 'vitest';
import { CLUE_TILES, clueTiles } from './journeyClues';
import { LESSONS, lessonJourney } from './journeyLessons';

describe('clueTiles', () => {
  const solution = Array.from({ length: 51 }, (_, i) => i);
  it('shows eight tiles from the middle', () => {
    expect(clueTiles({ solution }, 'middle')).toEqual([21, 22, 23, 24, 25, 26, 27, 28]);
    expect(clueTiles({ solution: solution.slice(0, 50) }, 'middle')).toEqual([21, 22, 23, 24, 25, 26, 27, 28]);
  });
  it('shows the first eight tiles after the castle', () => {
    expect(clueTiles({ solution }, 'start')).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
  });
  it('never shows the castle in the middle of a real map', () => {
    for (const lesson of LESSONS) {
      const journey = lessonJourney(lesson), middle = clueTiles(journey, 'middle');
      expect(middle).toHaveLength(CLUE_TILES);
      expect(middle).not.toContain(journey.solution[0]);
    }
  });
});
