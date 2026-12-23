import { describe, expect, it } from 'vitest';
import { CALLS, renderCall, type Take } from './animalSounds';
import { ANIMALS, type Animal } from './kingdom';

describe('animal calls', () => {
  for (const animal of Object.keys(ANIMALS) as Animal[]) {
    it(`${animal}: every version is audible, never clips and ends before the next tile`, () => {
      for (const take of Object.keys(CALLS[animal]) as Take[]) {
        const d = renderCall(animal, take, 22050);
        const peak = d.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
        expect(peak).toBeGreaterThan(0.2);
        expect(peak).toBeLessThanOrEqual(0.86);
        expect(d.length / 22050).toBeLessThan(0.85);
      }
    });
  }
});
