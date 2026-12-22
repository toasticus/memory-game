import { describe, expect, it } from 'vitest';
import type { Bank } from '../data/bank';
import type { Person, RoundResult } from '../model/types';
import { gallery, metDate, recordWith } from './people';

const bank = { identity: new Map([['a', { region: 'usa' }], ['b', { region: 'philippines' }], ['c', { region: 'usa' }]]) } as unknown as Bank;
const person = (id: string, metAt: number, status = 'active') => ({ id, identityId: id, metAt, status }) as Person;
const people = [person('a', 1, 'retired'), person('b', 2), person('c', 3)];

describe('people gallery', () => {
  it('lists the newest first and keeps retired people', () => {
    expect(gallery(bank, people, ['usa', 'philippines']).map((p) => p.id)).toEqual(['c', 'b', 'a']);
  });
  it('shows only the chosen regions', () => {
    expect(gallery(bank, people, ['philippines']).map((p) => p.id)).toEqual(['b']);
    expect(gallery(bank, people, [])).toEqual([]);
  });
  it('counts right answers across rounds', () => {
    const round = (...a: [string, boolean][]) => ({ answers: a.map(([personId, correct]) => ({ personId, correct })) }) as RoundResult;
    const rounds = [round(['a', true], ['b', false]), round(['a', false], ['a', true]), round()];
    expect(recordWith(rounds, 'a')).toEqual({ right: 2, asked: 3 });
    expect(recordWith(rounds, 'c')).toEqual({ right: 0, asked: 0 });
  });
  it('writes the day you met', () => {
    expect(metDate('2026-12-19', '2026-12-22')).toBe('Dec 19');
    expect(metDate('2026-12-19', '2027-01-02')).toBe('Dec 19, 2026');
  });
});
