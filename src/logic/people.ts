/** The People page: who shows, in what order, and your record with each person. */
import type { Person, RegionId, RoundResult } from '../model/types';
import type { Bank } from '../data/bank';

/** Everyone you've met from the chosen regions, retired people included, newest first. */
export function gallery(bank: Bank, people: Person[], regions: RegionId[]): Person[] {
  return people.filter((p) => regions.includes(bank.identity.get(p.identityId)!.region)).sort((a, b) => b.metAt - a.metAt);
}

/** How often you were asked about a person, and how often you got them right. */
export function recordWith(rounds: RoundResult[], personId: string): { right: number; asked: number } {
  const answers = rounds.flatMap((r) => r.answers).filter((a) => a.personId === personId);
  return { right: answers.filter((a) => a.correct).length, asked: answers.length };
}

/** "Dec 19" from a day key; the year is added once it isn't the current one. */
export function metDate(day: string, today: string): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(day.slice(0, 4) !== today.slice(0, 4) && { year: 'numeric' }) });
}
