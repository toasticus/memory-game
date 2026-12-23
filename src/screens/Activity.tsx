import { useState } from 'preact/hooks';
import { ACTIVITIES, useApp } from '../store/app';
import { Timer } from '../components/Timer';
import { pickNewPeople, pickRoundPeople } from '../logic/schedule';
import type { ActivityId, Answer, Identity, Person } from '../model/types';
import { Meet } from './Meet';
import { FaceIntro, type FaceGame } from './FaceIntro';
import { FaceToName } from './FaceToName';
import { NameToFace } from './NameToFace';
import { Result } from './Result';
import { HiddenNumbers } from './HiddenNumbers';
import { FoodChain } from './FoodChain';
import { HiddenPipes } from './HiddenPipes';
import { AnimalKingdom } from './AnimalKingdom';
import { HerosJourney } from './HerosJourney';
import { ROUND_SIZE } from '../logic/faces';
import { shuffle } from '../logic/rng';

type Phase =
  | { k: 'intro' }
  | { k: 'meet'; queue: Identity[]; level: number }
  | { k: 'play'; round: Person[]; level: number; startedAt: number; key: number }
  | { k: 'recap'; round: Person[]; level: number; answers: Answer[]; points: number; startedAt: number; key: number }
  | { k: 'result'; level: number; answers: Answer[]; points: number; startedAt: number; endedAt: number; recap?: Answer[] };

export function ActivityScreen({ id, onExit }: { id: ActivityId; onExit: () => void }) {
  if (id === 'hidden-sums') return <HiddenNumbers onExit={onExit} />;
  if (id === 'food-chain') return <FoodChain onExit={onExit} />;
  if (id === 'hidden-pipes') return <HiddenPipes onExit={onExit} />;
  if (id === 'animal-kingdom') return <AnimalKingdom onExit={onExit} />;
  if (id === 'heros-journey') return <HerosJourney onExit={onExit} />;
  if (id === 'sprint' || id === 'name-face') return <FaceActivity id={id} onExit={onExit} />;
  return null; // 'facts' is retired
}

/** The menu card turned activity header: back button, title, whole-activity timer. */
export function ActivityHeader({ title, onExit, startedAt, stopped }: { title: string; onExit: () => void; startedAt?: number; stopped?: number }) {
  return (
    <div class="deco activity-card">
      <button type="button" class="back-box" aria-label="Back to menu" onClick={onExit}>
        <svg width="16" height="24" viewBox="0 0 16 24" aria-hidden="true"><path d="M12 3L4 12L12 21" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /></svg>
      </button>
      <h1>{title}</h1>
      {startedAt !== undefined
        ? <Timer startedAt={startedAt} stopped={stopped} />
        : <span style={{ width: '62px' }} />}
    </div>
  );
}

/** Face to Name and Name to Face: intro, meeting new people, the round, a second try, the result. */
function FaceActivity({ id, onExit }: { id: FaceGame; onExit: () => void }) {
  const app = useApp();
  const info = ACTIVITIES.find((a) => a.id === id)!;
  const Game = id === 'sprint' ? FaceToName : NameToFace;
  const metToday = app.people.filter((p) => p.metDay === app.day).length;
  const pending = Math.max(0, app.settings.newPerDay - metToday);

  const [phase, setPhase] = useState<Phase>({ k: 'intro' });
  const play = (level: number, people = app.people) => setPhase({
    k: 'play', level, startedAt: Date.now(), key: Date.now(), round: pickRoundPeople(people, app.day, ROUND_SIZE, true),
  });

  if (phase.k === 'meet') {
    return (
      <Meet
        queue={phase.queue}
        onBack={onExit}
        onPersonDone={(p) => app.upsertPeople([p])}
        onFinish={(met) => play(phase.level, [...app.people.filter((p) => !met.some((m) => m.id === p.id)), ...met])}
      />
    );
  }

  const finish = (answers: Answer[], level: number, startedAt: number) => {
    const endedAt = Date.now();
    const points = Math.round(answers.reduce((s, a) => s + a.points, 0));
    app.addRound({ activity: id, day: app.day, startedAt, durationMs: endedAt - startedAt, input: 'typing', points, answers, faceLevel: level });
    // Second try on everyone missed or skipped: a spaced second look after the instant correction.
    const missedIds = [...new Set(answers.filter((a) => !a.correct).map((a) => a.personId))];
    const missed = missedIds.map((pid) => app.people.find((p) => p.id === pid)!).filter(Boolean);
    if (missed.length) setPhase({ k: 'recap', round: shuffle(missed), level, answers, points, startedAt, key: Date.now() });
    else setPhase({ k: 'result', level, answers, points, startedAt, endedAt });
  };

  const inRound = (phase.k === 'play' && phase.round.length > 0) || phase.k === 'recap';
  return (
    <div class={`screen activity${inRound ? ' recall' : ''}`}>
      <ActivityHeader title={info.title} onExit={onExit} startedAt={phase.k === 'intro' ? undefined : phase.startedAt}
        stopped={phase.k === 'result' ? phase.endedAt : undefined} />

      {phase.k === 'intro' && (
        <FaceIntro id={id} pending={pending} onStart={(level, regions) => {
          if (!pending) { play(level); return; }
          app.setSettings({ meetRegions: regions });
          const queue = pickNewPeople(app.bank, app.people, regions, pending);
          if (queue.length) setPhase({ k: 'meet', queue, level });
          else play(level);
        }} />
      )}

      {phase.k === 'play' && (phase.round.length > 0
        ? <Game key={phase.key} round={phase.round} level={phase.level} onDone={(answers) => finish(answers, phase.level, phase.startedAt)} />
        : <p class="center muted">Meet some people first.</p>)}

      {phase.k === 'recap' && (
        <Game key={phase.key} recap round={phase.round} level={phase.level}
          onDone={(recap) => setPhase({ ...phase, k: 'result', endedAt: Date.now(), recap })} />
      )}

      {phase.k === 'result' && (
        <Result activity={id} points={phase.points} answers={phase.answers} recap={phase.recap} onAgain={() => play(phase.level)} onMenu={onExit} />
      )}
    </div>
  );
}
