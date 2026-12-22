import { useEffect, useMemo, useState } from 'preact/hooks';
import { Diamond } from '../components/icons';
import { Portrait } from '../components/Portrait';
import type { Bank } from '../data/bank';
import { CLUE_COST, FACE_LEVELS } from '../logic/faces';
import { displayName } from '../logic/names';
import { shuffle } from '../logic/rng';
import type { Fact, Person } from '../model/types';
import { useApp, type AppApi } from '../store/app';

/** Fact text with the other person's first name filled in. */
export function factText(bank: Bank, f: Fact): string {
  if (f.category === 'met') return `You met ${/^(At|In|On|Sharing)\b/.test(f.text) ? f.text.charAt(0).toLowerCase() + f.text.slice(1) : f.text}`;
  if (!f.relation) return f.text;
  const other = bank.identity.get(f.relation.otherId);
  return f.text.replace('{name}', other ? displayName(other) : 'someone');
}

export function FactList({ facts }: { facts: Fact[] }) {
  const { bank } = useApp();
  return (
    <ul class="fact-list">
      {facts.map((f) => <li key={f.id}><Diamond filled /><span>{factText(bank, f)}</span></li>)}
    </ul>
  );
}

/** Count an appearance in a round. */
export function recordAppearance(app: AppApi, person: Person) {
  const latest = app.people.find((p) => p.id === person.id) ?? person;
  app.upsertPeople([{ ...latest, appearances: latest.appearances + 1 }]);
}

export interface HintState { facts: Fact[]; clue?: string; clueShown: boolean; showClue: () => void }

/** The hints for question `i`: the level's number of facts, drawn at random each time, and your own clue if you ask. */
export function useHints(person: Person, level: number, i: number): HintState {
  const app = useApp();
  const [shownFor, setShownFor] = useState(-1);
  const facts = useMemo(
    () => shuffle(app.bank.identity.get(person.identityId)!.facts).slice(0, FACE_LEVELS[level].facts), [i]);
  const clue = app.people.find((p) => p.id === person.id)?.hookNote;
  return { facts, clue, clueShown: shownFor === i, showClue: () => setShownFor(i) };
}

export function Hints({ hints, disabled }: { hints: HintState; disabled: boolean }) {
  if (!hints.facts.length && !hints.clue) return null;
  return (
    <div class="hints">
      {hints.facts.length > 0 && <FactList facts={hints.facts} />}
      {hints.clue && (hints.clueShown
        ? <p class="own-clue" aria-live="polite">{hints.clue}</p>
        : <button type="button" class="btn-line clue-btn" disabled={disabled} onClick={hints.showClue}>
            Show my clue <small>−{CLUE_COST * 100}%</small>
          </button>)}
    </div>
  );
}

/** After a miss: the person, everything about them, and your clue. */
export function MissView({ person, note, onNext }: { person: Person; note?: string; onNext: () => void }) {
  const app = useApp();
  const identity = app.bank.identity.get(person.identityId)!;
  const face = app.bank.face.get(person.faceId);
  const clue = app.people.find((p) => p.id === person.id)?.hookNote;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' && !e.repeat) { e.preventDefault(); onNext(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onNext]);
  return (
    <div class="miss-view fade-in">
      <div class="portrait-fit">
        <Portrait face={face} image={face?.images.find((im) => !person.flaggedImageIds.includes(im.id))} alt={displayName(identity)} />
      </div>
      <div class="feedback compact" aria-live="polite">
        <span class="wrong">This is {displayName(identity)} {identity.lastName}</span>
        {note && <span class="muted">{note}</span>}
      </div>
      <FactList facts={identity.facts} />
      {clue && <p class="own-clue"><span class="sc muted">your clue</span> {clue}</p>}
      <button type="button" class="btn-ink btn-wide" onClick={onNext}>Next</button>
    </div>
  );
}

export function Diamonds({ results, current, total, top }: { results: boolean[]; current: number; total: number; top?: boolean }) {
  return (
    <div class={`diamonds${top ? ' top' : ''}`} role="img" aria-label={`Round progress: ${results.length} answered, ${results.filter(Boolean).length} right`}>
      {Array.from({ length: total }, (_, i) => (
        <span class={i < results.length ? (results[i] ? 'right' : 'wrong') : i === current ? 'now' : ''} />
      ))}
    </div>
  );
}
