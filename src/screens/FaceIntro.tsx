import { useState } from 'preact/hooks';
import { CountryFlag } from '../components/CountryFlag';
import { CLUE_COST, FACE_LEVELS } from '../logic/faces';
import type { RegionId } from '../model/types';
import { REGION_NAMES, useApp } from '../store/app';

export type FaceGame = 'sprint' | 'name-face';

const levelKey = (id: FaceGame) => `face-level-${id}`;
function savedLevel(id: FaceGame): number {
  try {
    const n = Number(localStorage.getItem(levelKey(id)) ?? 0);
    return FACE_LEVELS[n] ? n : 0;
  } catch { return 0; }
}

/** How to play, the level, and, when new people are due, where they come from. */
export function FaceIntro({ id, pending, onStart }: {
  id: FaceGame;
  /** New people to meet before the round. */
  pending: number;
  onStart: (level: number, regions: RegionId[]) => void;
}) {
  const app = useApp();
  const [level, setLevel] = useState(() => savedLevel(id));
  const [regions, setRegions] = useState<RegionId[]>(app.settings.meetRegions);
  const l = FACE_LEVELS[level];
  const facts = l.facts === 0 ? 'No facts' : l.facts === 1 ? '1 fact' : `${l.facts} facts`;
  const start = () => {
    try { localStorage.setItem(levelKey(id), String(level)); } catch { /* private mode */ }
    onStart(level, regions);
  };
  return (
    <div class="fc-intro face-intro fade-in-late">
      <div class="deco fc-rules">
        <h2>How to play</h2>
        {id === 'sprint'
          ? <p>See a face and type the name. Quick answers and last names earn a little extra.</p>
          : <p>Read a name and tap the right one of six faces before time runs out. One tap per name.</p>}
        <p>Facts about the person are free hints. Showing the clue you wrote costs {CLUE_COST * 100}% of that person's points.</p>
      </div>
      <div class="fc-setting">
        <span class="sc muted fc-small">level</span>
        <div class="fc-choices fc-levels" role="group" aria-label="Level">
          {FACE_LEVELS.map((x, k) => (
            <button key={x.name} type="button" aria-pressed={level === k} onClick={() => setLevel(k)}>{x.name}</button>
          ))}
        </div>
        <span class="fc-note">{facts} per person{id === 'name-face' ? ` · ${l.pickS} s per name` : ''} · {l.points} points each</span>
      </div>
      {pending > 0 && (
        <div class="fc-setting">
          <span class="sc muted fc-small">first, meet {pending} new {pending === 1 ? 'person' : 'people'} from</span>
          <div class="region-pick" role="group" aria-label="Regions for new people">
            {app.bank.raw.regions.map((r) => {
              const on = regions.includes(r);
              return (
                <button key={r} type="button" aria-pressed={on} onClick={() => {
                  const next = on ? regions.filter((x) => x !== r) : [...regions, r];
                  if (next.length) setRegions(next);
                }}><CountryFlag region={r} width={36} /><span>{REGION_NAMES[r]}</span></button>
              );
            })}
          </div>
          <span class="fc-note">People you've already met stay in rotation either way.</span>
        </div>
      )}
      <button type="button" class="btn-ink btn-wide fc-start" onClick={start}>{pending > 0 ? 'Meet them' : 'Start'}</button>
    </div>
  );
}
