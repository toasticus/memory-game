import type { ActivityId, HiddenRoundStats, RoundResult } from '../model/types';
import { PIPE_LEVELS } from './pipes';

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
    parts.push(`${f.placed} of ${f.total} tiles`, `level ${f.level + 1}`);
  } else if (r.pipes) {
    const p = r.pipes;
    parts.push(`${p.placed} of ${p.total} pieces`, PIPE_LEVELS[p.level]?.name.toLowerCase() ?? null);
  } else if (r.answers.length) {
    const right = r.answers.filter((a) => a.correct);
    parts.push(`${right.length} of ${r.answers.length} named`);
    if (r.activity === 'facts') {
      const clues = r.answers.reduce((s, a) => s + (a.cluesUsed ?? 1), 0) / r.answers.length;
      parts.push(`${clues.toFixed(1)} clues`);
    }
    parts.push(count(right.filter((a) => a.lastNameBonus).length, 'last name'));
  }
  return parts.filter(Boolean).join(' · ');
}
