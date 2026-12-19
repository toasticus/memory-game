import { describe, expect, it } from 'vitest';
import { generateRegion } from './generate';
import { checkBank } from './check';
import { usa } from './content/usa';
import { philippines } from './content/philippines';
import type { ContentBank } from '../../src/model/types';

describe('identity bank', () => {
  for (const seed of ['v1', 'test-a', 'test-b']) {
    it(`passes every relationship rule (seed ${seed})`, () => {
      const bank: ContentBank = { version: 1, generatedAt: '', regions: [], identities: [], faces: [] };
      for (const c of [usa, philippines]) {
        const out = generateRegion(c, 200, seed);
        bank.regions.push(c.region); bank.identities.push(...out.identities); bank.faces.push(...out.faces);
      }
      expect(checkBank(bank).errors).toEqual([]);
    });
  }
});
