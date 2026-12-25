import { useState } from 'preact/hooks';
import { ActivityIcon, Ornament, Stopwatch } from '../components/icons';
import { formatTime } from '../components/Timer';
import { longDate, weekKey } from '../logic/day';
import { RECENT_RUNS, dailyBoard, runDetails, runMistakes, weeklyBoard, weeklyJourney } from '../logic/scoreboard';
import { savedJourneyRuns } from '../logic/journey';
import { LEVELS } from '../logic/journeyMaps';
import { savedRecords } from '../logic/journeyRecords';
import type { ActivityId, RoundResult } from '../model/types';
import { SHOWN_ACTIVITIES, STATS_VERSION, useApp } from '../store/app';
import { MAX_MISTAKES } from '../logic/foodchain';
import { Miss } from './FoodChain';
import type { Page } from './Menu';
import { Nav } from './Nav';

type Tab = 'daily' | 'weekly' | 'lifetime';
const TABS: [Tab, string][] = [['daily', 'Daily'], ['weekly', 'Weekly'], ['lifetime', 'Lifetime']];

/** `activity` opens the daily tab on that activity, from its end screen. */
export function Stats({ activity, onNav }: { activity?: ActivityId; onNav: (p: Page) => void }) {
  const [tab, setTab] = useState<Tab>('daily');
  return (
    <div class="screen stats">
      <div class="page-head">
        <p class="sc">{longDate()}</p>
        <h1>Stats <span class="card-ver">{STATS_VERSION}</span></h1>
        <Ornament />
      </div>
      <div class="fc-choices" role="group" aria-label="Period">
        {TABS.map(([id, name]) => (
          <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)}>{name}</button>
        ))}
      </div>
      {tab !== 'lifetime' ? <Scoreboard weekly={tab === 'weekly'} activity={activity} /> : <p class="center muted st-empty">Lifetime stats will be added in a future update.</p>}
      <Nav current="stats" onNav={onNav} />
    </div>
  );
}

/** The Daily and Weekly tabs. They share the chosen activity, so switching between them keeps it. */
function Scoreboard({ weekly, activity }: { weekly: boolean; activity?: ActivityId }) {
  const { rounds, day } = useApp();
  const activities = SHOWN_ACTIVITIES.filter((a) => a.ready);
  // Unless told which, open on whatever was played last today.
  const [id, setId] = useState<ActivityId>(() => activity ?? rounds.filter((r) => r.day === day && activities.some((a) => a.id === r.activity))
    .reduce<RoundResult | null>((l, r) => (!l || r.startedAt > l.startedAt ? r : l), null)?.activity ?? activities[0].id);
  const info = activities.find((a) => a.id === id)!;

  return (
    <>
      <div class="st-icons" role="group" aria-label="Activity">
        {activities.map((a) => (
          <button key={a.id} type="button" aria-label={a.title} aria-pressed={a.id === id} onClick={() => setId(a.id)}><ActivityIcon id={a.id} /></button>
        ))}
      </div>
      <h2 class="st-title">{info.title}</h2>
      {weekly
        ? info.unscored ? <WeekTimes /> : <WeekRuns rounds={rounds} id={id} />
        : info.unscored ? <Times day={day} /> : <DayRuns rounds={rounds} id={id} day={day} />}
    </>
  );
}

function DayRuns({ rounds, id, day }: { rounds: RoundResult[]; id: ActivityId; day: string }) {
  const { best, recent, played } = dailyBoard(rounds, id, day);
  if (!best) return <p class="center muted st-empty">Not yet played today.</p>;
  return (
    <>
      <section class="deco st-best">
        <h3 class="sc">best today</h3>
        <Run r={best} at={clockTime} />
      </section>
      <section>
        <h3 class="sc st-recent">{played > RECENT_RUNS ? `latest ${RECENT_RUNS} of ${played} runs` : 'latest runs'}</h3>
        <ol class="st-runs">
          {recent.map((r) => <li key={r.startedAt}><Run r={r} at={clockTime} /></li>)}
        </ol>
      </section>
    </>
  );
}

function WeekRuns({ rounds, id }: { rounds: RoundResult[]; id: ActivityId }) {
  const { best, next, played } = weeklyBoard(rounds, id, weekKey());
  if (!best) return <p class="center muted st-empty">No scores yet this week.</p>;
  return (
    <>
      <section class="deco st-best">
        <h3 class="sc">best this week</h3>
        <Run r={best} at={dayAndTime} />
      </section>
      {next.length > 0 && (
        <section>
          <h3 class="sc st-recent">{played > next.length + 1 ? `next best ${next.length} of ${played} runs` : 'next best runs'}</h3>
          <ol class="st-runs">
            {next.map((r) => <li key={r.startedAt}><Run r={r} at={dayAndTime} /></li>)}
          </ol>
        </section>
      )}
    </>
  );
}

/** The week's fastest journey at each level. Journeys from before there were levels are left out. */
function WeekTimes() {
  const records = savedRecords(), week = weekKey();
  const levels = LEVELS.map(({ id, name }) => ({ id, name, runs: weeklyJourney(records, id, week) }));
  if (levels.every((l) => !l.runs)) return <p class="center muted st-empty">Not yet finished this week.</p>;
  return (
    <section>
      <h3 class="sc st-recent">fastest this week at each level</h3>
      <ol class="st-runs">
        {levels.map(({ id, name, runs }) => runs && (
          <li key={id}>
            <div class="st-run">
              <span class="st-points">{formatTime(Math.floor(runs.fastest.ms / 1000))}</span>
              <span class="st-side st-at">{dayAndTime(runs.fastest.endedAt)}</span>
              <span class="st-details">{name.toLowerCase()} · {runs.played} {runs.played === 1 ? 'journey' : 'journeys'}</span>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** The day's times for a game without points yet: the fastest of each kind, then the latest. */
function Times({ day }: { day: string }) {
  const runs = savedJourneyRuns().filter((r) => r.day === day).reverse();
  if (!runs.length) return <p class="center muted st-empty">Not yet finished today.</p>;
  const withEnergy = (r: (typeof runs)[number]) => r.energy !== false;
  const row = (r: (typeof runs)[number]) => (
    <div class="st-run">
      <span class="st-points">{formatTime(Math.floor(r.durationMs / 1000))}</span>
      <span class="st-side st-at">{clockTime(r.endedAt)}</span>
      <span class="st-details">{withEnergy(r) ? 'with energy' : 'no energy'}</span>
    </div>
  );
  return (
    <>
      <section class="deco st-best">
        <h3 class="sc">fastest today</h3>
        {[true, false].map((energy) => runs.filter((r) => withEnergy(r) === energy)).filter((kind) => kind.length)
          .map((kind) => row(kind.reduce((a, b) => (b.durationMs < a.durationMs ? b : a))))}
      </section>
      <section>
        <h3 class="sc st-recent">{runs.length > RECENT_RUNS ? `latest ${RECENT_RUNS} of ${runs.length} journeys` : 'latest journeys'}</h3>
        <ol class="st-runs">{runs.slice(0, RECENT_RUNS).map((r) => <li key={r.endedAt}>{row(r)}</li>)}</ol>
      </section>
    </>
  );
}

const clockTime = (ms: number) => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

const dayAndTime = (ms: number) => `${new Date(ms).toLocaleDateString('en-US', { weekday: 'short' })} ${clockTime(ms)}`;

/** `at` writes when the run ended. */
function Run({ r, at }: { r: RoundResult; at: (ms: number) => string }) {
  return (
    <div class="st-run">
      <span class="st-points">{r.points} <small>points</small></span>
      <span class="st-side">
        {runMistakes(r).map((m, k) => (
          <span key={k} class="st-misses" role="img" aria-label={`${m} of ${MAX_MISTAKES} mistakes`}>
            {Array.from({ length: MAX_MISTAKES }, (_, i) => <Miss key={i} used={i < m} />)}
          </span>
        ))}
        <span class="st-time"><Stopwatch /><span class="visually-hidden">Time </span>{formatTime(Math.floor(r.durationMs / 1000))}</span>
      </span>
      <span class="st-details">{runDetails(r)}</span>
      <span class="st-at">{at(r.startedAt + r.durationMs)}</span>
    </div>
  );
}
