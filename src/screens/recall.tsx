import type { Bank } from '../data/bank';
import { displayName } from '../logic/names';
import { revealNext } from '../logic/schedule';
import type { Fact, Person } from '../model/types';
import type { AppApi } from '../store/app';

/** Fact text with the other person's first name filled in. */
export function factText(bank: Bank, f: Fact): string {
  if (f.category === 'met') return `You met ${/^(At|In|On|Sharing)\b/.test(f.text) ? f.text.charAt(0).toLowerCase() + f.text.slice(1) : f.text}`;
  if (!f.relation) return f.text;
  const other = bank.identity.get(f.relation.otherId);
  return f.text.replace('{name}', other ? displayName(other) : 'someone');
}

/** Count an appearance and, on a later day, reveal one more fact. */
export function recordAppearance(app: AppApi, person: Person): Fact | undefined {
  const latest = app.people.find((p) => p.id === person.id) ?? person;
  const p: Person = { ...latest, appearances: latest.appearances + 1 };
  const factId = revealNext(app.bank, p, app.day);
  app.upsertPeople([p]);
  return factId ? app.bank.identity.get(p.identityId)!.facts.find((f) => f.id === factId) : undefined;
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
