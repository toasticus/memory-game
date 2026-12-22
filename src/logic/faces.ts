/** Levels, scoring and the six faces for Face to Name and Name to Face. */
import type { Bank } from '../data/bank';
import type { Person } from '../model/types';
import { acceptedNames, normalize } from './names';
import { shuffle } from './rng';

export interface FaceLevel {
  name: string;
  /** Facts shown with each question. */
  facts: number;
  /** Name to Face: seconds to pick a face. */
  pickS: number;
  /** Points for one right answer. */
  points: number;
}

/** Ten right answers reach Excellent, Brilliant, Mental Juggernaut and Cosmic Genius. */
export const FACE_LEVELS: FaceLevel[] = [
  { name: 'Easy', facts: 4, pickS: 20, points: 8 },
  { name: 'Medium', facts: 2, pickS: 15, points: 10 },
  { name: 'Hard', facts: 1, pickS: 10, points: 13 },
  { name: 'Very Hard', facts: 0, pickS: 5, points: 17 },
];
/** From this level on, the six faces are also close in age. */
const SIMILAR_AGES_FROM = 2;

/** Rank from which a face is of another region or gender than the one asked for. */
const UNLIKE = 2000;

export const ROUND_SIZE = 10;
export const CHOICES = 6;

/** Share of a person's points that seeing your own clue costs. */
export const CLUE_COST = 0.2;
const MISSPELLING_COST = 0.2;
/** Extras add at most a tenth in all, so a round with a miss never catches up with a perfect one. */
const EXTRA = 0.1;

/** 1 up to `fullMs`, falling to 0 at `zeroMs`. */
const speed = (ms: number, fullMs: number, zeroMs: number) => Math.min(1, Math.max(0, (zeroMs - ms) / (zeroMs - fullMs)));
const round2 = (n: number) => Math.round(n * 100) / 100;

/** Face to Name. Five seconds counts as instant: that's recognizing the face at once, plus typing. */
export function namePoints(level: number, a: { correct: boolean; close: boolean; lastName: boolean; ms: number; usedClue: boolean }): number {
  if (!a.correct) return 0;
  const kept = 1 - (a.usedClue ? CLUE_COST : 0) - (a.close ? MISSPELLING_COST : 0);
  const extra = (EXTRA / 2) * speed(a.ms, 5000, 15_000) + (a.lastName ? EXTRA / 2 : 0);
  return round2(FACE_LEVELS[level].points * (kept + extra));
}

/** Name to Face. */
export function pickPoints(level: number, a: { correct: boolean; ms: number; usedClue: boolean }): number {
  if (!a.correct) return 0;
  const l = FACE_LEVELS[level];
  return round2(l.points * (1 - (a.usedClue ? CLUE_COST : 0) + EXTRA * speed(a.ms, 1500, l.pickS * 1000)));
}

/** One of the faces to pick from. */
export interface Choice { identityId: string; faceId: string }

/**
 * The target and five others, shuffled, all of the target's gender and region. The others are people you've met, active
 * before retired. While you know too few people like the target, faces you haven't met fill the grid.
 */
export function pickChoices(bank: Bank, people: Person[], target: Person, level: number, rand = Math.random): Choice[] {
  const t = bank.identity.get(target.identityId)!;
  const names = new Set(acceptedNames(t).map(normalize));
  const faces = new Set([target.faceId]);
  const usable = (identityId: string, faceId: string) =>
    !faces.has(faceId) && !acceptedNames(bank.identity.get(identityId)!).some((n) => names.has(normalize(n)));

  const rank = (identityId: string, retired: boolean) => {
    const i = bank.identity.get(identityId)!;
    // The jitter varies who appears; on the harder levels it's small enough to keep ages close.
    const age = level >= SIMILAR_AGES_FROM ? Math.abs(i.age - t.age) + rand() * 6 : rand() * 100;
    return (i.gender === t.gender ? 0 : 4000) + (i.region === t.region ? 0 : UNLIKE) + (retired ? 1000 : 0) + age;
  };
  const best = (list: { c: Choice; rank: number }[]) => list.sort((a, b) => a.rank - b.rank).map((x) => x.c);

  const out: Choice[] = [{ identityId: target.identityId, faceId: target.faceId }];
  const fill = (list: Choice[]) => {
    for (const c of list) {
      if (out.length >= CHOICES) return;
      if (usable(c.identityId, c.faceId)) { out.push(c); faces.add(c.faceId); }
    }
  };
  const known = people.map((p) => ({ c: { identityId: p.identityId, faceId: p.faceId }, rank: rank(p.identityId, p.status === 'retired') }));
  const met = new Set(people.map((p) => p.identityId));
  const strangers = bank.raw.identities.filter((i) => !met.has(i.id))
    .map((i) => ({ c: { identityId: i.id, faceId: i.faceId }, rank: rank(i.id, false) }));
  const alike = (x: { rank: number }) => x.rank < UNLIKE;
  // Strangers from the same place come before people you know from elsewhere: one Egyptian face
  // among five others would give away an Egyptian name.
  fill(best(known.filter(alike)));
  fill(best(strangers.filter(alike)));
  fill(best(known));
  fill(best(strangers));
  return shuffle(out, rand);
}
