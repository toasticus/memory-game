import { describe, expect, it } from 'vitest';
import { PATTERNS, REWARDS, SCHEMES, newUnlocks, unlockedRewards } from './themes';

describe('rewards', () => {
  it('have unique ids and leave out the free starting look', () => {
    const ids = REWARDS.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).not.toContain('ivory');
    expect(ids).not.toContain('lattice');
  });
  it('unlock exactly at their milestone, cheapest first', () => {
    expect(unlockedRewards(99)).toEqual([]);
    expect(unlockedRewards(100).map((r) => r.id).sort()).toEqual(['fans', 'porcelain']);
    expect(unlockedRewards(1000).map((r) => r.unlockAt)).toEqual([100, 100, 250, 500, 1000]);
  });
  it('are listed cheapest first on the Rewards page', () => {
    for (const list of [SCHEMES, PATTERNS]) {
      const at = list.map((r) => r.unlockAt);
      expect(at).toEqual([...at].sort((a, b) => a - b));
    }
  });
  it('are announced only once, including several at a time', () => {
    expect(newUnlocks(500, ['porcelain', 'fans']).map((r) => r.id)).toEqual(['chevron', 'wisteria']);
    expect(newUnlocks(500, ['porcelain', 'fans', 'chevron', 'wisteria'])).toEqual([]);
  });
});
