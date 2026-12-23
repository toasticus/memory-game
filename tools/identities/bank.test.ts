import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { generateRegion, REGIONS } from './generate';
import { checkBank } from './check';
import type { ContentBank } from '../../src/model/types';

describe('identity bank', () => {
  for (const seed of ['v1', 'test-a', 'test-b']) {
    it(`passes every relationship rule (seed ${seed})`, () => {
      const bank: ContentBank = { version: 1, generatedAt: '', regions: [], identities: [], faces: [] };
      for (const c of REGIONS) {
        const out = generateRegion(c, 200, seed);
        bank.regions.push(c.region); bank.identities.push(...out.identities); bank.faces.push(...out.faces);
      }
      expect(checkBank(bank).errors).toEqual([]);
    });
  }
  it('has a picture for every face in the shipped bank', () => {
    const bank = JSON.parse(readFileSync('public/content/bank.json', 'utf8')) as ContentBank;
    const missing = bank.faces.flatMap((f) => f.images).filter((im) => !existsSync(`public/content/faces/${im.file}`));
    expect(missing.map((im) => im.file)).toEqual([]);
  });
});
