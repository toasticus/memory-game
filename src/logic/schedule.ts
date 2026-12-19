/** Who to meet next, who appears in a round, and when facts are revealed. */
import type { Bank } from '../data/bank';
import type { ActivityId, Identity, Person, RegionId, RoundResult } from '../model/types';
import { daysBetween } from './day';
import { normalize, acceptedNames } from './names';
import { labelFor, partyShare } from './scoring';
import { shuffle } from './rng';

export const RETIRE_AFTER_DAYS = 21;

/**
 * Pick identities to meet next. Order of preference:
 * A. people already named in a fact you've seen ("Jenny's coworker" → Jenny), from any region;
 * B. unmet people from circles you've started, in the chosen regions;
 * C. a fresh circle in the chosen regions (spread across regions when several are chosen).
 * Nobody whose first name matches someone in your active pool, so answers stay unambiguous.
 */
export function pickNewPeople(bank: Bank, people: Person[], regions: RegionId[], count: number, rand = Math.random): Identity[] {
  const met = new Set(people.map((p) => p.identityId));
  const activeNames = new Set(people.filter((p) => p.status === 'active')
    .flatMap((p) => acceptedNames(bank.identity.get(p.identityId)!).map(normalize)));
  const chosen: Identity[] = [];
  const ok = (i: Identity | undefined): i is Identity =>
    !!i && !met.has(i.id) && !chosen.includes(i) && !acceptedNames(i).some((n) => activeNames.has(normalize(n)));
  const take = (i: Identity) => { chosen.push(i); for (const n of acceptedNames(i)) activeNames.add(normalize(n)); };

  // A. Owed introductions.
  for (const p of [...people].sort((a, b) => a.metAt - b.metAt)) {
    const id = bank.identity.get(p.identityId)!;
    for (const f of id.facts) {
      if (chosen.length >= count) break;
      if (f.relation && p.revealedFactIds.includes(f.id)) {
        const other = bank.identity.get(f.relation.otherId);
        if (ok(other)) take(other);
      }
    }
  }
  const regionList = regions.length ? regions : bank.raw.regions;
  let turn = Math.floor(rand() * regionList.length);
  let guard = 0;
  while (chosen.length < count && guard++ < 200) {
    const region = regionList[turn++ % regionList.length];
    // B. Continue a started circle (most recently met first).
    const started = [...people].sort((a, b) => b.metAt - a.metAt).map((p) => bank.identity.get(p.identityId)!)
      .concat(chosen).filter((i) => i.region === region).map((i) => i.circleId);
    let next: Identity | undefined;
    for (const circle of new Set(started)) {
      next = shuffle(bank.raw.identities.filter((i) => i.circleId === circle), rand).find(ok);
      if (next) break;
    }
    // C. Start a fresh circle.
    if (!next) {
      const fresh = shuffle(bank.raw.identities.filter((i) => i.region === region && ok(i)), rand);
      const untouched = fresh.filter((i) => !started.includes(i.circleId));
      next = untouched[0] ?? fresh[0];
    }
    if (next) take(next);
    else if (regionList.every((r) => !bank.raw.identities.some((i) => i.region === r && ok(i)))) break;
  }
  return chosen;
}

export function newPerson(i: Identity, day: string): Person {
  return {
    id: i.id, identityId: i.id, faceId: i.faceId, metDay: day, metAt: Date.now(),
    revealedFactIds: i.facts.filter((f) => f.category === 'job' || f.category === 'met').map((f) => f.id),
    lastRevealDay: day, flaggedImageIds: [], status: 'active', appearances: 0,
  };
}

/**
 * Each later appearance (on a day after the person was met) reveals one more fact,
 * at most one per person per day. Returns the revealed fact id, if any.
 */
export function revealNext(bank: Bank, p: Person, day: string): string | undefined {
  if (p.metDay === day || p.lastRevealDay === day) return undefined;
  const id = bank.identity.get(p.identityId)!;
  const next = id.facts.find((f) => !p.revealedFactIds.includes(f.id));
  if (!next) return undefined;
  p.revealedFactIds = [...p.revealedFactIds, next.id];
  p.lastRevealDay = day;
  return next.id;
}

/** Retire people after about three weeks once all six facts are known. */
export function retireDue(bank: Bank, people: Person[], day: string): Person[] {
  const changed: Person[] = [];
  for (const p of people) {
    const id = bank.identity.get(p.identityId)!;
    if (p.status === 'active' && daysBetween(p.metDay, day) >= RETIRE_AFTER_DAYS && p.revealedFactIds.length >= id.facts.length) {
      p.status = 'retired';
      changed.push(p);
    }
  }
  return changed;
}

/** A round's people: today's new people first, then the rest of the active pool, repeating if the pool is small. */
export function pickRoundPeople(people: Person[], day: string, size: number, allowRepeats: boolean, rand = Math.random): Person[] {
  const active = people.filter((p) => p.status === 'active');
  if (!active.length) return [];
  const today = shuffle(active.filter((p) => p.metDay === day), rand);
  const rest = shuffle(active.filter((p) => p.metDay !== day), rand).sort((a, b) => a.appearances - b.appearances);
  const base = [...today, ...rest].slice(0, size);
  if (!allowRepeats || base.length >= size) return shuffle(base, rand);
  const out: Person[] = [];
  while (out.length < size) {
    for (const p of shuffle(base, rand)) {
      if (out.length >= size) break;
      if (out[out.length - 1]?.id === p.id && base.length > 1) continue;
      out.push(p);
    }
  }
  return out;
}

// ---------- day and lifetime totals ----------
export interface DaySummary { day: string; points: number; label: string; best: Partial<Record<ActivityId, RoundResult>> }

export function summarizeDays(rounds: RoundResult[]): Map<string, DaySummary> {
  const days = new Map<string, DaySummary>();
  for (const r of rounds) {
    const d = days.get(r.day) ?? { day: r.day, points: 0, label: '', best: {} };
    if (!d.best[r.activity] || d.best[r.activity]!.points < r.points) d.best[r.activity] = r;
    days.set(r.day, d);
  }
  for (const d of days.values()) {
    const bests = Object.values(d.best) as RoundResult[];
    d.points = Math.round(bests.reduce((s, r) => s + r.points, 0));
    d.label = labelFor(d.points / Math.max(1, bests.length));
  }
  return days;
}

export function lifetimePoints(days: Map<string, DaySummary>) {
  let s = 0;
  for (const d of days.values()) s += d.points;
  return s;
}

/** Party meter: each played day adds a share by its label. (The Party itself arrives in a later phase.) */
export function partyMeter(days: Map<string, DaySummary>) {
  let f = 0;
  for (const d of days.values()) f += partyShare(d.label);
  return Math.min(1, f);
}
