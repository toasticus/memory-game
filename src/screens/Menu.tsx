import { useRef } from 'preact/hooks';
import { PEOPLE_ON, REGION_NAMES, SHOWN_ACTIVITIES, useApp } from '../store/app';
import { CountryFlag } from '../components/CountryFlag';
import { ActivityIcon, Check, Ornament } from '../components/icons';
import { longDate } from '../logic/day';
import { partyMeter } from '../logic/schedule';
import { meterWords } from '../logic/scoring';
import { savedJourneyRuns } from '../logic/journey';
import type { ActivityId } from '../model/types';
import { Nav } from './Nav';
import { labelFor } from '../logic/scoring';

export type Page = 'menu' | 'people' | 'stats' | 'rewards';

export function Menu({ opening, onOpen, onNav }: {
  opening: { id: ActivityId; dy: number } | null;
  onOpen: (id: ActivityId, cardTop: number) => void;
  onNav: (p: Page) => void;
}) {
  const { day, days, people, settings, bank } = useApp();
  const today = days.get(day);
  const meter = partyMeter(days);
  const meterBefore = (() => { const m = new Map(days); m.delete(day); return partyMeter(m); })();
  const metToday = people.filter((p) => p.metDay === day).length;
  const pending = Math.max(0, settings.newPerDay - metToday);
  const regions = settings.meetRegions.length ? settings.meetRegions : bank.raw.regions;
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});

  return (
    <div class={`screen${opening ? ' menu-leaving' : ''}`}>
      <div class="page-head fade-away">
        <p class="sc">{longDate()}</p>
        <h1>Brain Games</h1>
        <Ornament />
      </div>

      <div class="today fade-away">
        <div class="today-top">
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px' }}>
            <span class="sc muted" style={{ fontSize: '13px' }}>today so far</span>
            <span class="today-points">{today?.points ?? 0} <small>points</small></span>
          </div>
          {today && <span class="sc day-label">{today.label}</span>}
        </div>
        {PEOPLE_ON && (
          <div class="meter-row">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <span class="display" style={{ fontSize: '18px' }}>The Party</span>
              <span class="muted" style={{ fontSize: '14px' }}>{meter >= 1 ? 'full: arrives in a later update' : meterWords(meter)}</span>
            </div>
            <div class="meter" role="img" aria-label={`Party meter ${meterWords(meter)}`}>
              <div style={{ width: `${meter * 100}%`, '--from': `${meterBefore * 100}%` } as any} />
            </div>
          </div>
        )}
      </div>

      {PEOPLE_ON && (
        <div class="new-row fade-away">
          <span>{pending
            ? <><span style={{ fontWeight: 500 }}>{pending} new {pending === 1 ? 'person' : 'people'}</span> to meet today</>
            : <>Everyone new for today is met</>}</span>
          <span class="new-flags">{regions.map((r) => <CountryFlag key={r} region={r} width={27} label={REGION_NAMES[r]} />)}</span>
        </div>
      )}

      <div class="cards">
        {SHOWN_ACTIVITIES.map((a) => {
          const best = today?.best[a.id];
          // Unscored games have no best score, only a checkmark for having finished one today.
          const played = !!a.unscored && savedJourneyRuns().some((r) => r.day === day);
          const selected = opening?.id === a.id;
          return (
            <button
              type="button"
              ref={(el) => { refs.current[a.id] = el; }}
              class={`deco card${selected ? ' lift' : ' fade-away'}`}
              style={selected ? { transform: `translateY(${opening!.dy}px)` } : undefined}
              disabled={!a.ready}
              onClick={() => { const el = refs.current[a.id]; if (el) onOpen(a.id, el.getBoundingClientRect().top); }}
            >
              <ActivityIcon id={a.id} />
              <span class="card-body">
                <span class="card-title">{a.title}{a.ready && <span class="card-ver"> {a.version}</span>}</span>
                {!a.ready
                  ? <span class="card-note">Arrives in a later update</span>
                  : best
                    ? <span class="sc card-label fade-away">{labelFor(best.points).toLowerCase()}</span>
                    : played ? <span class="sc card-label fade-away">played</span>
                    : <span class="card-note fade-away">Not yet played</span>}
              </span>
              {(best || played) && <span class="card-side fade-away"><Check /></span>}
            </button>
          );
        })}
      </div>

      <Nav current="menu" onNav={onNav} class="fade-away" />
    </div>
  );
}
