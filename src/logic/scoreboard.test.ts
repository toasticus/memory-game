import { describe, expect, it } from 'vitest';
import { comparablePoints, dailyBoard, runDetails, runMistakes, weeklyBoard, weeklyJourney } from './scoreboard';
import type { PlayRecord } from './journeyRecords';
import type { ActivityId, Answer, RoundResult } from '../model/types';

const run = (startedAt: number, points: number, more: Partial<RoundResult> = {}): RoundResult => ({
  activity: 'food-chain', day: '2026-12-24', startedAt, durationMs: 60_000, input: 'typing', points, answers: [], ...more,
});
const answer = (more: Partial<Answer>): Answer => ({
  personId: 'x', correct: true, close: false, lastNameBonus: false, ms: 1, given: '', points: 0, ...more,
});

describe('daily board', () => {
  it('lists the five latest runs, newest first, and keeps a best that has scrolled off', () => {
    const rounds = [run(1, 99), ...[2, 3, 4, 5, 6, 7].map((t) => run(t, t))];
    const b = dailyBoard(rounds, 'food-chain', '2026-12-24');
    expect(b.recent.map((r) => r.startedAt)).toEqual([7, 6, 5, 4, 3]);
    expect(b.best?.points).toBe(99);
    expect(b.played).toBe(7);
  });
  it('ignores other days and other activities', () => {
    const rounds = [run(1, 50, { day: '2026-12-23' }), run(2, 60, { activity: 'hidden-pipes' as ActivityId })];
    expect(dailyBoard(rounds, 'food-chain', '2026-12-24')).toEqual({ best: null, recent: [], played: 0 });
  });
  it('breaks a tie with the faster run', () => {
    const rounds = [run(1, 80, { durationMs: 90_000 }), run(2, 80, { durationMs: 70_000 }), run(3, 80, { durationMs: 95_000 })];
    expect(dailyBoard(rounds, 'food-chain', '2026-12-24').best?.startedAt).toBe(2);
  });
  it('keeps a zero-point run as the best when it is the only one', () => {
    expect(dailyBoard([run(1, 0)], 'food-chain', '2026-12-24').best?.points).toBe(0);
  });
});

describe('weekly board', () => {
  const at = (day: number, hour: number) => new Date(2026, 11, day, hour).getTime();
  const week = '2026-12-21';
  const pipes = (level: number) => ({ level, placed: 24, total: 24, end: 'cleared' as const, mistakes: 0, visible: 2, rotate: false });
  const kingdom = (startedAt: number, points: number, durationMs = 60_000) => run(startedAt, points, { activity: 'animal-kingdom', durationMs });
  it('ranks the week by score, the faster run first on a tie', () => {
    const rounds = [kingdom(at(21, 5), 50), kingdom(at(22, 9), 80, 90_000), kingdom(at(23, 9), 80, 70_000), ...[10, 20, 30, 40].map((p, i) => kingdom(at(24, 9 + i), p))];
    const b = weeklyBoard(rounds, 'animal-kingdom', week);
    expect(b.best?.durationMs).toBe(70_000);
    expect(b.next.map((r) => r.points)).toEqual([80, 50, 40, 30, 20]);
    expect(b.played).toBe(7);
  });
  it('runs from Monday 4 AM to Monday 4 AM', () => {
    const rounds = [kingdom(at(21, 3), 99), kingdom(at(21, 4), 1), kingdom(at(28, 3), 2), kingdom(at(28, 4), 98)];
    const b = weeklyBoard(rounds, 'animal-kingdom', week);
    expect([b.best, ...b.next].map((r) => r?.points)).toEqual([2, 1]);
  });
  it('leaves out Food Chain and Hidden Pipes runs from before the scoring change, and only those', () => {
    const before = Date.UTC(2026, 11, 22, 14), after = Date.UTC(2026, 11, 22, 15);
    const p = (startedAt: number, points: number, level: number) => run(startedAt, points, { activity: 'hidden-pipes', pipes: pipes(level) });
    // The second one was played after the change on a phone that still had the old version.
    const b = weeklyBoard([p(before, 100, 0), p(after, 160, 2), p(after + 1, 150, 2)], 'hidden-pipes', week);
    expect(b).toMatchObject({ best: { points: 150 }, next: [], played: 1 });
    expect(weeklyBoard([kingdom(before, 70)], 'animal-kingdom', week).played).toBe(1);
  });
  it('finds the fastest finished journey at a level', () => {
    const j = (day: number, ms: number, more: Partial<PlayRecord> = {}) => ({ endedAt: at(day, 12), ms, level: 'hard', end: 'home', ...more }) as PlayRecord;
    const records = [j(24, 90_000), j(24, 80_000), j(24, 10_000, { end: 'left' }), j(24, 20_000, { level: 'easy' }), j(24, 30_000, { level: undefined }), j(20, 40_000)];
    expect(weeklyJourney(records, 'hard', week)).toMatchObject({ fastest: { ms: 80_000 }, played: 2 });
    expect(weeklyJourney(records, 'medium', week)).toBeNull();
  });
});

describe('points for personal bests', () => {
  const fc = { level: 3, placed: 24, total: 24, end: 'cleared' as const, mistakes: 0, hideMs: 2000 };
  it("rescores old rounds with today's multipliers", () => {
    expect(comparablePoints(run(1, 250, { foodChain: fc }))).toBe(180);
    expect(comparablePoints(run(1, 160, { activity: 'hidden-pipes', pipes: { ...fc, level: 2, rotate: false } }))).toBe(150);
  });
  it('leaves out rounds where nothing hid, and other games as they are', () => {
    expect(comparablePoints(run(1, 250, { foodChain: { ...fc, hideMs: null } }))).toBeNull();
    expect(comparablePoints(run(1, 88, { activity: 'sprint' }))).toBe(88);
  });
});

describe('run details', () => {
  it('describes each game', () => {
    expect(runDetails(run(1, 1, { foodChain: { level: 1, placed: 28, total: 30, end: 'cleared', mistakes: 2, hideMs: 2000 } })))
      .toBe('28 of 30 tiles · medium');
    expect(runDetails(run(1, 1, { pipes: { level: 0, placed: 24, total: 24, end: 'cleared', mistakes: 0, hideMs: null, rotate: false } })))
      .toBe('24 of 24 pieces · easy');
    expect(runDetails(run(1, 1, { hidden: { n: 4, bonus: 0, studiedS: 60, calls: [
      { target: 12, total: 3, found: 3, mistakes: 0, end: 'all' }, { target: 15, total: 4, found: 2, mistakes: 1, end: 'done' }] } })))
      .toBe('5 of 7 lines · 4×4 · second call');
    const answers = [answer({ lastNameBonus: true, cluesUsed: 1 }), answer({ correct: false, cluesUsed: 4 })];
    expect(runDetails(run(1, 1, { activity: 'sprint', answers }))).toBe('1 of 2 named · 1 last name');
    expect(runDetails(run(1, 1, { activity: 'facts', answers }))).toBe('1 of 2 named · 2.5 clues · 1 last name');
    const kingdom = { level: 3, hideMs: 4000, answerMs: 20_000, askedSpread: 'far' as const, animalsRight: 2, mealsRight: 3, mealsNear: 1 };
    expect(runDetails(run(1, 1, { kingdom: { ...kingdom, total: 6 } }))).toBe('5 of 6 right · 1 close · expert');
    // Before 1.9 this level had eight answers.
    expect(runDetails(run(1, 1, { kingdom }))).toBe('5 of 8 right · 1 close · expert');
    expect(runDetails(run(1, 1, { activity: 'sprint', answers, faceLevel: 3 }))).toBe('1 of 2 · very hard · 1 last name');
    expect(runDetails(run(1, 1, { activity: 'name-face', answers: [answer({ usedClue: true })], faceLevel: 0 }))).toBe('1 of 1 · easy · 1 clue');
  });
  it('copes with rounds saved by older versions', () => {
    expect(runDetails(run(1, 1, { hidden: { level: 1, unusedS: 3 } as never }))).toBe('');
    expect(runDetails(run(1, 1, { foodChain: { level: 0, placed: 9, total: 30, end: 'no-food' } }))).toBe('9 of 30 tiles · easy');
  });
});

describe('run mistakes', () => {
  it('gives one count per set of three allowed', () => {
    expect(runMistakes(run(1, 1, { foodChain: { level: 1, placed: 28, total: 30, end: 'cleared', mistakes: 2 } }))).toEqual([2]);
    expect(runMistakes(run(1, 1, { hidden: { n: 4, bonus: 0, studiedS: 60, calls: [
      { target: 12, total: 3, found: 3, mistakes: 0, end: 'all' }, { target: 15, total: 4, found: 2, mistakes: 3, end: 'mistakes' }] } }))).toEqual([0, 3]);
  });
  it('is empty when a game has no mistake limit or an old round did not record it', () => {
    expect(runMistakes(run(1, 1, { activity: 'sprint', answers: [answer({ correct: false })] }))).toEqual([]);
    expect(runMistakes(run(1, 1, { foodChain: { level: 0, placed: 9, total: 30, end: 'no-food' } }))).toEqual([]);
    expect(runMistakes(run(1, 1, { hidden: { level: 1, unusedS: 3 } as never }))).toEqual([]);
  });
});
