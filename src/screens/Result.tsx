import type { ComponentChildren } from 'preact';
import { Check } from '../components/icons';
import { UnlockNotice } from '../components/rewards';
import { weekKey } from '../logic/day';
import { comparablePoints } from '../logic/scoreboard';
import { labelFor } from '../logic/scoring';
import { ACTIVITIES, useApp } from '../store/app';
import type { ActivityId, Answer } from '../model/types';

export function Result({ activity, points, answers, recap, summary, children, onAgain, onMenu, bests = true, practice = false }: {
  activity: ActivityId; points: number; answers: Answer[]; recap?: Answer[];
  /** Replaces the "x of y named" line, for activities without people. */
  summary?: string;
  children?: ComponentChildren;
  onAgain: () => void; onMenu: () => void;
  /** False for rounds kept out of the app's records (Food Chain's Unlimited Chain): no best notes. */
  bests?: boolean;
  /** An unscored practice round: no label, points or best notes. */
  practice?: boolean;
}) {
  const { rounds, openDailyStats } = useApp();
  const named = ACTIVITIES.find((a) => a.id === activity)!.people;
  // Bests stay hidden unless this round beats one. `rounds` already includes this round (the last one).
  const earlier = rounds.filter((r) => r.activity === activity).slice(0, -1)
    .map((r) => ({ startedAt: r.startedAt, points: comparablePoints(r) }))
    .filter((r): r is { startedAt: number; points: number } => r.points !== null);
  const thisWeek = weekKey();
  const best = Math.max(0, ...earlier.map((r) => r.points));
  const weekBest = Math.max(0, ...earlier.filter((r) => weekKey(new Date(r.startedAt)) === thisWeek).map((r) => r.points));
  const note = !bests || practice ? null : earlier.length && points > best ? 'A new personal best'
    : earlier.some((r) => weekKey(new Date(r.startedAt)) === thisWeek) && points > weekBest ? 'Your best this week' : null;
  const verb = activity === 'name-face' ? 'found' : 'named';
  const right = answers.filter((a) => a.correct).length;
  const lastNames = answers.filter((a) => a.lastNameBonus).length;
  const tip = activity === 'sprint'
    ? (lastNames === 0 ? 'Tip: add the last name after the first for bonus points.' : `${lastNames} last-name ${lastNames === 1 ? 'bonus' : 'bonuses'} this round.`)
    : null;

  return (
    <div class="result fade-in">
      {named && <Check size={64} draw label="Finished" />}
      <span class="sc big-label">{practice ? 'practice round' : labelFor(points).toLowerCase()}</span>
      <span class="pts">{practice ? 'No points' : `${points} points`}</span>
      <span class="muted" style={{ fontSize: '17px' }}>{summary ?? `${right} of ${answers.length} ${verb}`}</span>
      {recap && recap.length > 0 && (
        <span class="muted" style={{ fontSize: '16px' }}>Second try: {recap.filter((a) => a.correct).length} of {recap.length} {verb}</span>
      )}
      {note && <span class="best-note">{note}</span>}
      {tip && <span class="muted" style={{ fontSize: '15px', fontStyle: 'italic' }}>{tip}</span>}
      {children}
      <div class="result-actions">
        <button type="button" class="btn-ink btn-wide" onClick={onMenu}>Back to menu</button>
        <div class="result-pair">
          <button type="button" class="btn-line" onClick={onAgain}>Play again</button>
          <button type="button" class="btn-line" onClick={() => openDailyStats(activity)}>Daily stats</button>
        </div>
      </div>
      <UnlockNotice delayMs={1200} />
    </div>
  );
}
