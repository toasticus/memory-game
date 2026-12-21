import { useState } from 'preact/hooks';
import { ACTIVITIES, REGION_NAMES, useApp } from '../store/app';
import { Timer } from '../components/Timer';
import { pickNewPeople, pickRoundPeople } from '../logic/schedule';
import type { ActivityId, Answer, Identity, Person, RegionId } from '../model/types';
import { Meet } from './Meet';
import { Sprint } from './Sprint';
import { Facts } from './Facts';
import { Result } from './Result';
import { HiddenNumbers } from './HiddenNumbers';
import { FoodChain } from './FoodChain';
import { HiddenPipes } from './HiddenPipes';
import { shuffle } from '../logic/rng';

type Phase =
  | { k: 'intro' }
  | { k: 'meet'; queue: Identity[] }
  | { k: 'play'; round: Person[]; startedAt: number; key: number }
  | { k: 'recap'; round: Person[]; answers: Answer[]; points: number; startedAt: number; key: number }
  | { k: 'result'; answers: Answer[]; points: number; startedAt: number; endedAt: number; recap?: Answer[] };

const SIZE: Record<string, number> = { sprint: 10, facts: 8 };

export function ActivityScreen({ id, onExit }: { id: ActivityId; onExit: () => void }) {
  if (id === 'hidden-sums') return <HiddenNumbers onExit={onExit} />;
  if (id === 'food-chain') return <FoodChain onExit={onExit} />;
  if (id === 'hidden-pipes') return <HiddenPipes onExit={onExit} />;
  return <PeopleActivity id={id} onExit={onExit} />;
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

function PeopleActivity({ id, onExit }: { id: ActivityId; onExit: () => void }) {
  const app = useApp();
  const info = ACTIVITIES.find((a) => a.id === id)!;
  const metToday = app.people.filter((p) => p.metDay === app.day).length;
  const pending = info.people ? Math.max(0, app.settings.newPerDay - metToday) : 0;

  const startPlay = (people = app.people): Phase => ({
    k: 'play', startedAt: Date.now(), key: Date.now(),
    round: pickRoundPeople(people, app.day, SIZE[id] ?? 10, id === 'sprint'),
  });
  const [phase, setPhase] = useState<Phase>(() => (pending > 0 ? { k: 'intro' } : startPlay()));
  const [regions, setRegions] = useState<RegionId[]>(app.settings.meetRegions);

  if (phase.k === 'meet') {
    return (
      <Meet
        queue={phase.queue}
        onBack={onExit}
        onPersonDone={(p) => app.upsertPeople([p])}
        onFinish={(met) => {
          const all = [...app.people.filter((p) => !met.some((m) => m.id === p.id)), ...met];
          setPhase(startPlay(all));
        }}
      />
    );
  }

  const stopped = phase.k === 'result' ? phase.endedAt : undefined;
  const timed = phase.k === 'play' || phase.k === 'recap' || phase.k === 'result';

  return (
    <div class={`screen activity${(phase.k === 'play' && phase.round.length) || phase.k === 'recap' ? ' recall' : ''}`}>
      <ActivityHeader title={info.title} onExit={onExit} startedAt={timed ? phase.startedAt : undefined} stopped={stopped} />

      {phase.k === 'intro' && (
        <div class="fade-in-late" style={{ display: 'flex', flexDirection: 'column', gap: '18px', paddingTop: '18px' }}>
          <div class="question">
            <h2>New faces first</h2>
            <span class="hint center">Meet {pending} new {pending === 1 ? 'person' : 'people'} before the round. Pick where they're from.</span>
          </div>
          <div class="region-pick" role="group" aria-label="Regions for new people">
            {app.bank.raw.regions.map((r) => {
              const on = regions.includes(r);
              return (
                <button type="button" aria-pressed={on} onClick={() => {
                  const next = on ? regions.filter((x) => x !== r) : [...regions, r];
                  if (next.length) setRegions(next);
                }}>{REGION_NAMES[r]}</button>
              );
            })}
          </div>
          <p class="muted center" style={{ margin: 0, fontSize: '15px', fontStyle: 'italic' }}>
            Choosing several spreads new people evenly. People you've already met stay in rotation either way.
          </p>
          <button type="button" class="btn-ink btn-wide" onClick={() => {
            app.setSettings({ meetRegions: regions });
            const queue = pickNewPeople(app.bank, app.people, regions, pending);
            setPhase(queue.length ? { k: 'meet', queue } : startPlay());
          }}>Meet them</button>
        </div>
      )}

      {phase.k === 'play' && (
        <>
          {phase.round.length === 0 && <p class="center muted">Meet some people first.</p>}
          {id === 'sprint' && phase.round.length > 0 && (
            <Sprint key={phase.key} round={phase.round} onDone={(answers) => finish(answers, phase.startedAt)} />
          )}
          {id === 'facts' && phase.round.length > 0 && (
            <Facts key={phase.key} round={phase.round} onDone={(answers) => finish(answers, phase.startedAt)} />
          )}
        </>
      )}

      {phase.k === 'recap' && (
        <Sprint key={phase.key} recap round={phase.round}
          onDone={(recap) => setPhase({ k: 'result', answers: phase.answers, points: phase.points, startedAt: phase.startedAt, endedAt: Date.now(), recap })} />
      )}

      {phase.k === 'result' && (
        <Result activity={id} points={phase.points} answers={phase.answers} recap={phase.recap} onAgain={() => setPhase(startPlay())} onMenu={onExit} />
      )}
    </div>
  );

  function finish(answers: Answer[], startedAt: number) {
    const endedAt = Date.now();
    const raw = answers.reduce((s, a) => s + a.points, 0);
    const points = Math.round(id === 'facts' ? raw / Math.max(1, answers.length) : raw);
    app.addRound({ activity: id, day: app.day, startedAt, durationMs: endedAt - startedAt, input: 'typing', points, answers });
    // Second try on everyone missed or skipped: a spaced second look after the instant correction.
    const missedIds = [...new Set(answers.filter((a) => !a.correct).map((a) => a.personId))];
    const missed = missedIds.map((pid) => app.people.find((p) => p.id === pid)!).filter(Boolean);
    if (missed.length) setPhase({ k: 'recap', round: shuffle(missed), answers, points, startedAt, key: Date.now() });
    else setPhase({ k: 'result', answers, points, startedAt, endedAt });
  }
}

