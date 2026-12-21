import { createContext } from 'preact';
import { useContext } from 'preact/hooks';
import type { Bank } from '../data/bank';
import type { ActivityId, Person, RoundResult, Settings } from '../model/types';
import type { DaySummary } from '../logic/schedule';

export interface AppApi {
  bank: Bank;
  people: Person[];
  rounds: RoundResult[];
  settings: Settings;
  day: string;
  days: Map<string, DaySummary>;
  lifetime: number;
  upsertPeople(ps: Person[]): void;
  addRound(r: RoundResult): void;
  setSettings(s: Partial<Settings>): void;
}

export const AppCtx = createContext<AppApi>(null as unknown as AppApi);
export const useApp = () => useContext(AppCtx);

export interface ActivityInfo { id: ActivityId; title: string; ready: boolean; people: boolean }
export const ACTIVITIES: ActivityInfo[] = [
  { id: 'sprint', title: 'Face to Name Sprint', ready: true, people: true },
  { id: 'facts', title: 'Facts to Name', ready: true, people: true },
  { id: 'reverse', title: 'Reverse Recall', ready: false, people: true },
  { id: 'hidden-sums', title: 'Hidden Numbers', ready: true, people: false },
  { id: 'food-chain', title: 'Food Chain', ready: true, people: false },
];

export const REGION_NAMES: Record<string, string> = { usa: 'USA', philippines: 'Philippines' };
