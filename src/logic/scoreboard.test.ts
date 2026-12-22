import { describe, expect, it } from 'vitest';
import { comparablePoints, dailyBoard, runDetails, runMistakes } from './scoreboard';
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
