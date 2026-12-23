import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Bank } from '../data/bank';
import type { ContentBank, Person } from '../model/types';
import { checkClue, writeOutEmojiHooks } from './clue';
import { CHOICES, FACE_LEVELS, ROUND_SIZE, namePoints, pickChoices, pickPoints } from './faces';
import { seeded } from './rng';
import { newPerson, pickNewPeople } from './schedule';
import { labelFor } from './scoring';

const raw = JSON.parse(readFileSync('public/content/bank.json', 'utf8')) as ContentBank;
const bank: Bank = { raw, identity: new Map(raw.identities.map((i) => [i.id, i])), face: new Map(raw.faces.map((f) => [f.id, f])) };
const day = '2026-12-22';

describe('face game scoring', () => {
  const slowRight = { correct: true, close: false, lastName: false, ms: 60_000, usedClue: false };
  const best = { ...slowRight, lastName: true, ms: 0 };
  const labels = ['Excellent', 'Brilliant', 'Mental Juggernaut', 'Cosmic Genius'];

  it('gives each level its label for a perfect round at any speed, and never with a miss', () => {
    FACE_LEVELS.forEach((_, level) => {
      expect(labelFor(Math.round(ROUND_SIZE * namePoints(level, slowRight)))).toBe(labels[level]);
      expect(labelFor(Math.round(ROUND_SIZE * pickPoints(level, slowRight)))).toBe(labels[level]);
      expect(labelFor(Math.round(ROUND_SIZE * namePoints(level, best)))).toBe(labels[level]);
      expect(labelFor(Math.round((ROUND_SIZE - 1) * namePoints(level, best)))).not.toBe(labels[level]);
      expect(labelFor(Math.round((ROUND_SIZE - 1) * pickPoints(level, best)))).not.toBe(labels[level]);
    });
  });
  it('treats anything up to five seconds as the fastest typing', () => {
    expect(namePoints(1, { ...slowRight, ms: 5000 })).toBe(namePoints(1, { ...slowRight, ms: 500 }));
    expect(namePoints(1, { ...slowRight, ms: 8000 })).toBeLessThan(namePoints(1, { ...slowRight, ms: 5000 }));
  });
  it('takes a fifth for using your clue', () => {
    expect(namePoints(1, { ...slowRight, usedClue: true })).toBe(8);
    expect(pickPoints(1, { ...slowRight, usedClue: true })).toBe(8);
    expect(namePoints(1, { ...best, correct: false })).toBe(0);
  });
});

describe('the six faces', () => {
  const people = (n: number) => raw.identities.filter((_, k) => k % 7 === 0).slice(0, n).map((i) => newPerson(i, day));
  it('are distinct, include the target, and match its gender and region when enough people are known', () => {
    const known = people(57);
    const rand = seeded('six');
    for (const target of known) for (const level of [0, 3]) {
      const c = pickChoices(bank, known, target, level, rand);
      expect(new Set(c.map((x) => x.faceId)).size).toBe(CHOICES);
      expect(c.some((x) => x.identityId === target.identityId)).toBe(true);
      const t = bank.identity.get(target.identityId)!;
      for (const x of c) {
        const i = bank.identity.get(x.identityId)!;
        expect(known.some((p) => p.identityId === x.identityId)).toBe(true);
        expect([i.gender, i.region]).toEqual([t.gender, t.region]);
      }
    }
  });
  it('are closer in age on the harder levels', () => {
    const known = people(57);
    const rand = seeded('ages');
    const gap = (level: number) => known.reduce((s, t) => s + pickChoices(bank, known, t, level, rand)
      .reduce((g, c) => g + Math.abs(bank.identity.get(c.identityId)!.age - bank.identity.get(t.identityId)!.age), 0), 0);
    expect(gap(3)).toBeLessThan(gap(0) * 0.7);
  });
  it('still make six on the first day', () => {
    const known = people(5);
    const c = pickChoices(bank, known, known[0], 0, seeded('first'));
    expect(new Set(c.map((x) => x.faceId)).size).toBe(CHOICES);
  });
  it('never single out the target by region or gender, however few people you know from there', () => {
    const known = [...people(57), ...raw.identities.filter((i) => i.region === 'egypt').slice(0, 2).map((i) => newPerson(i, day))];
    for (const target of known.slice(-2)) {
      const t = bank.identity.get(target.identityId)!;
      for (const x of pickChoices(bank, known, target, 3, seeded(t.id))) {
        const i = bank.identity.get(x.identityId)!;
        expect([i.gender, i.region]).toEqual([t.gender, t.region]);
      }
    }
  });
  it('never include someone with the same first name', () => {
    const some = raw.identities.filter((i) => i.firstName === 'Michelle' || i.firstName === 'Gina' || i.firstName === 'Rafael');
    const known = [...some.map((i) => newPerson(i, day)), ...people(20)];
    for (const t of known.slice(0, some.length)) {
      const first = bank.identity.get(t.identityId)!.firstName;
      const c = pickChoices(bank, known, t, 0, seeded(t.id));
      expect(c.filter((x) => bank.identity.get(x.identityId)!.firstName === first)).toHaveLength(1);
    }
  });
});

describe('new people', () => {
  it('come only from the chosen regions, and evenly from both', () => {
    const known = raw.identities.filter((i) => i.region === 'usa').slice(0, 15).map((i) => newPerson(i, day));
    expect(pickNewPeople(bank, known, ['philippines'], 5, seeded('a')).map((i) => i.region)).toEqual(Array(5).fill('philippines'));
    const both = pickNewPeople(bank, known, ['usa', 'philippines'], 4, seeded('b')).map((i) => i.region);
    expect(both.filter((r) => r === 'usa')).toHaveLength(2);
  });
});

describe('clue check', () => {
  const close = (clue: string, firstName: string, nickname?: string) => checkClue(clue, { firstName, nickname }).tooClose;
  it('stops the name, its short forms, misspellings and phrases holding it', () => {
    expect(close('Donald', 'Donald')).toBe(true);
    expect(close('donald duck', 'Donald')).toBe(true);
    expect(close("Donald's hat", 'Donald')).toBe(true);
    expect(close('McDonalds', 'Donald')).toBe(true);
    expect(close('Bill', 'William')).toBe(true);
    expect(close('Bill Gates', 'William')).toBe(true);
    expect(close('Jenny', 'Jennifer')).toBe(true);
    expect(close('Jenifer', 'Jennifer')).toBe(true);
    expect(close('José', 'José')).toBe(true);
    expect(close('Grace Kelly', 'Mary Grace')).toBe(true);
    expect(close('June bug, Jun', 'Rogelio', 'Jun')).toBe(true);
    expect(close('Eunji', 'Eun-ji')).toBe(true);
  });
  it('lets associations through', () => {
    expect(close('Duck', 'Donald')).toBe(false);
    expect(close('car', 'Carlo')).toBe(false);
    expect(close('leaf', 'Lea')).toBe(false);
    expect(close('chicken', 'Ken')).toBe(false);
    expect(close('grape juice', 'Grace')).toBe(false);
    expect(close('Mason jar', 'Jason')).toBe(false);
    expect(close('', 'Donald')).toBe(false);
  });
});

describe('old emoji hooks', () => {
  it('become words unless a clue was typed', () => {
    const p = (more: object) => ({ ...newPerson(raw.identities[0], day), ...more }) as Person;
    const people = [p({ hookEmoji: '🦉' }), p({ hookEmoji: '🌹', hookNote: 'red coat' }), p({ hookEmoji: undefined }), p({ hookNote: 'duck' })];
    expect(writeOutEmojiHooks(people)).toHaveLength(3);
    expect(people.map((x) => x.hookNote)).toEqual(['owl', 'red coat', undefined, 'duck']);
    expect(people.some((x) => 'hookEmoji' in x)).toBe(false);
  });
});
