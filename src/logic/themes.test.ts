import { describe, expect, it } from 'vitest';
import { REWARDS, newUnlocks, unlockedRewards } from './themes';

describe('rewards', () => {
  it('have unique ids and leave out the free starting look', () => {
    const ids = REWARDS.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).not.toContain('ivory');
    expect(ids).not.toContain('lattice');
  });
  it('unlock exactly at their milestone, cheapest first', () => {
    expect(unlockedRewards(999)).toEqual([]);
    expect(unlockedRewards(1000).map((r) => r.id)).toEqual(['sunburst']);
    expect(unlockedRewards(2500).map((r) => r.id)).toEqual(['sunburst', 'midnight']);
  });
  it('are announced only once, including several at a time', () => {
    expect(newUnlocks(4000, ['sunburst']).map((r) => r.id)).toEqual(['midnight', 'pinstripe']);
    expect(newUnlocks(4000, ['sunburst', 'midnight', 'pinstripe'])).toEqual([]);
  });
});
