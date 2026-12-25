import type { ActivityId, HiddenRoundStats, RoundResult } from '../model/types';
import { weekKey } from './day';
import { FACE_LEVELS } from './faces';
import { FC_LEVELS, fcPoints } from './foodchain';
import { KINGDOM_LEVELS, answerCount } from './kingdom';
import type { Level } from './journey';
import type { PlayRecord } from './journeyRecords';
import { PIPE_LEVELS, pipesPoints } from './pipes';

/** The daily scoreboard: the day's top run of an activity and its latest runs. */
export const RECENT_RUNS = 5;

export interface DailyBoard {
  /** Highest score of the day; the faster run wins a tie. */
  best: RoundResult | null;
  /** Up to RECENT_RUNS runs, newest first. */
  recent: RoundResult[];
  /** Every run of the day, including those no longer listed. */
  played: number;
}

export function dailyBoard(rounds: RoundResult[], activity: ActivityId, day: string): DailyBoard {
  const runs = rounds.filter((r) => r.activity === activity && r.day === day).sort((a, b) => b.startedAt - a.startedAt);
  const best = runs.reduce<RoundResult | null>((top, r) =>
    (!top || r.points > top.points || (r.points === top.points && r.durationMs < top.durationMs) ? r : top), null);
  return { best, recent: runs.slice(0, RECENT_RUNS), played: runs.length };
}

/** When the first version with today's level multipliers went live. Before it, Food Chain and Hidden Pipes paid more at the harder levels. */
const RESCORED_AT = Date.UTC(2026, 11, 22, 14, 48);

/**
 * Whether a round was scored under today's rules. The points are checked too, since a phone may have kept the old
 * version for a while after the change.
 */
const scoredAsToday = (r: RoundResult) =>
  !(r.foodChain ?? r.pipes) || (r.startedAt >= RESCORED_AT && comparablePoints(r) === r.points);

export interface WeeklyBoard {
  /** Highest score of the week; the faster run wins a tie. */
  best: RoundResult | null;
  /** Up to RECENT_RUNS runs that come after it, best first. */
  next: RoundResult[];
  /** Every run that was ranked. */
  played: number;
}

/** `week` is the day key of its Monday. */
export function weeklyBoard(rounds: RoundResult[], activity: ActivityId, week: string): WeeklyBoard {
  const runs = rounds.filter((r) => r.activity === activity && weekKey(new Date(r.startedAt)) === week && scoredAsToday(r))
    .sort((a, b) => b.points - a.points || a.durationMs - b.durationMs);
  return { best: runs[0] ?? null, next: runs.slice(1, 1 + RECENT_RUNS), played: runs.length };
}

/** The week's fastest finished journey at a level, and how many there were. Null if there were none. */
export function weeklyJourney(records: PlayRecord[], level: Level, week: string): { fastest: PlayRecord; played: number } | null {
  const runs = records.filter((r) => r.end === 'home' && r.level === level && weekKey(new Date(r.endedAt)) === week);
  return runs.length ? { fastest: runs.reduce((a, b) => (b.ms < a.ms ? b : a)), played: runs.length } : null;
}

/**
 * What a saved round would score under today's rules, for personal bests: the level multipliers have changed, and
 * an old score could otherwise be out of reach. Null for rounds where nothing hid, which are now unscored practice.
 * The saved points themselves, and so lifetime points and rewards, stay as they were earned.
 */
export function comparablePoints(r: RoundResult): number | null {
  const s = r.foodChain ?? r.pipes;
  if (!s) return r.points;
  if (s.hideMs === null) return null;
  return r.foodChain ? fcPoints(r.foodChain) : pipesPoints(r.pipes!);
}

const count = (n: number, one: string, many = `${one}s`) => `${n === 0 ? 'no' : n} ${n === 1 ? one : many}`;

/**
 * Mistakes made, one number per set of three allowed: Hidden Numbers has a fresh set for its second call.
 * Empty for games without a mistake limit, and for old rounds that didn't record mistakes.
 */
export function runMistakes(r: RoundResult): number[] {
  if (r.hidden) return ((r.hidden as Partial<HiddenRoundStats>).calls ?? []).map((c) => c.mistakes);
  const m = r.foodChain?.mistakes ?? r.pipes?.mistakes;
  return m === undefined ? [] : [m];
}

/** The game-specific line under a run's score. Rounds saved by older versions may lack some parts. */
export function runDetails(r: RoundResult): string {
  const parts: (string | null)[] = [];
  if (r.hidden) {
    // Hidden Numbers 1.x saved a different shape, without the calls.
    const h = r.hidden as Partial<HiddenRoundStats>;
    if (h.calls) {
      const sum = (f: 'found' | 'total') => h.calls!.reduce((s, c) => s + c[f], 0);
      parts.push(`${sum('found')} of ${sum('total')} lines`, `${h.n}×${h.n}`,
        h.calls.length > 1 ? 'second call' : null);
    }
  } else if (r.foodChain) {
    const f = r.foodChain;
    parts.push(`${f.placed} of ${f.total} tiles`, FC_LEVELS[f.level]?.name.toLowerCase() ?? null);
  } else if (r.pipes) {
    const p = r.pipes;
    parts.push(`${p.placed} of ${p.total} pieces`, PIPE_LEVELS[p.level]?.name.toLowerCase() ?? null);
  } else if (r.kingdom) {
    const k = r.kingdom;
    parts.push(`${k.animalsRight + k.mealsRight} of ${answerCount(k.level)} right`, k.mealsNear ? `${k.mealsNear} close` : null,
      KINGDOM_LEVELS[k.level].name.toLowerCase());
  } else if (r.answers.length) {
    const right = r.answers.filter((a) => a.correct);
    const lastNames = right.filter((a) => a.lastNameBonus).length;
    if (r.faceLevel !== undefined) {
      const clues = r.answers.filter((a) => a.usedClue).length;
      parts.push(`${right.length} of ${r.answers.length}`, FACE_LEVELS[r.faceLevel]?.name.toLowerCase() ?? null,
        clues ? count(clues, 'clue') : null, lastNames ? count(lastNames, 'last name') : null);
      return parts.filter(Boolean).join(' · ');
    }
    // Rounds from before levels: Face to Name Sprint and Facts to Name.
    parts.push(`${right.length} of ${r.answers.length} named`);
    if (r.activity === 'facts') {
      const clues = r.answers.reduce((s, a) => s + (a.cluesUsed ?? 1), 0) / r.answers.length;
      parts.push(`${clues.toFixed(1)} clues`);
    }
    parts.push(count(lastNames, 'last name'));
  }
  return parts.filter(Boolean).join(' · ');
}
