import { beforeEach, describe, expect, it, vi } from 'vitest';
import { legalPath, type SavedJourney } from './journey';
import { CHALLENGES, challengeByCode, challengeJourney, challengeProgress, finishChallenge, saveChallenge } from './journeyChallenges';
import { newTrack, record } from './journeyRecords';
import { TILES, axeWays, checkMap } from './journeySolver';
import veryHard from './journeyVeryHardMaps.txt?raw';

beforeEach(() => {
  const kept = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v) });
});

describe('the challenge maps', () => {
  it.each(CHALLENGES)('$title has exactly one solution', (challenge) => {
    const { tiles, solution, axe, fences } = challengeJourney(challenge);
    const { ways, sure } = axe ? axeWays(Int8Array.from(tiles, (t) => TILES.indexOf(t)), fences) : checkMap(tiles, fences);
    expect([ways.length, sure]).toEqual([1, true]);
    expect(legalPath(tiles, solution, axe, fences)).toBe(true);
  });
  it('are found by the code shown below them', () => {
    expect(challengeByCode('JVZHB')?.id).toBe('peacetime');
    expect(challengeByCode('HVTMG')).toBeUndefined();
  });
  it('have their own ids and are not among the random ones', () => {
    expect(new Set(CHALLENGES.map((c) => c.id)).size).toBe(CHALLENGES.length);
    for (const { line } of CHALLENGES) expect(veryHard).not.toContain(line.split(' ')[0]);
  });
});

describe('challengeProgress', () => {
  const [one, two] = CHALLENGES;
  const board = (n: number): SavedJourney => { const journey = challengeJourney(CHALLENGES[n]); return { journey, path: journey.solution.slice(0, 5), elapsedMs: 4000 }; };
  it('keeps every map apart', () => {
    saveChallenge(one.id, board(0));
    saveChallenge(two.id, board(1));
    finishChallenge(one.id, 90_000);
    saveChallenge(one.id, null);
    const progress = challengeProgress();
    expect(progress[one.id]).toEqual({ best: 90_000 });
    expect(progress[two.id].left).toMatchObject({ elapsedMs: 4000, path: board(1).path });
    expect(progress[two.id].best).toBeUndefined();
  });
  it('keeps the best time', () => {
    for (const ms of [90_000, 60_000, 70_000]) finishChallenge(one.id, ms);
    expect(challengeProgress()[one.id].best).toBe(60_000);
  });
  it('counts a win from before there were challenges, but not a solution he looked at', () => {
    const { tiles } = challengeJourney(two), other = challengeJourney(one);
    record({ tiles }, '2.6', 'home', newTrack(), [0], 1_397_000);
    record({ tiles: other.tiles }, '2.6', 'solution', newTrack(), [0], 5000);
    expect(challengeProgress()[two.id]).toEqual({ best: 1_397_000 });
    expect(challengeProgress()[one.id]).toEqual({});
  });
  it('survives nonsense in the storage', () => {
    localStorage.setItem('herosJourney.challenges', JSON.stringify({ [one.id]: { left: { path: [1] }, best: 'x' } }));
    expect(challengeProgress()[one.id]).toEqual({});
  });
});
