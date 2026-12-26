import { createContext } from 'preact';
import { useContext } from 'preact/hooks';
import type { Bank } from '../data/bank';
import type { ActivityId, Person, RoundResult, Settings } from '../model/types';
import type { DaySummary } from '../logic/schedule';
import type { Reward } from '../logic/themes';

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
  /** The locked reward being tried on, if any. */
  preview: Reward | null;
  /** Try a locked reward on the whole app for a few seconds; null ends the preview. */
  setPreview(r: Reward | null): void;
  /** Leave the current activity for its daily scoreboard on the Stats page. */
  openDailyStats(id: ActivityId): void;
}

export const AppCtx = createContext<AppApi>(null as unknown as AppApi);
export const useApp = () => useContext(AppCtx);

/** version shows on the menu card; raise it with every update to that activity. */
export interface ActivityInfo { id: ActivityId; title: string; ready: boolean; people: boolean; version: string; /** Still being tested: gives a checkmark and times, but no points. */ unscored?: boolean }
export const ACTIVITIES: ActivityInfo[] = [
  { id: 'sprint', title: 'Face to Name', ready: true, people: true, version: '2.3' },
  { id: 'name-face', title: 'Name to Face', ready: true, people: true, version: '1.3' },
  { id: 'hidden-sums', title: 'Hidden Numbers', ready: true, people: false, version: '2.2' },
  { id: 'food-chain', title: 'Food Chain', ready: true, people: false, version: '2.14' },
  { id: 'hidden-pipes', title: 'Hidden Pipes', ready: true, people: false, version: '1.5' },
  { id: 'animal-kingdom', title: 'Animal Kingdom', ready: true, people: false, version: '1.11' },
  { id: 'heros-journey', title: "Hero's Journey", ready: true, people: false, version: '2.16', unscored: true },
];

/**
 * Switch for everything about people: Face to Name, Name to Face, the People page, the people to meet today and the
 * Party meter. Off for now (Zack, 2026-12-24); it may move to an app of its own. While off, saved people, clues and
 * scores stay as they are, and nobody retires. Set to true to bring it all back.
 */
export const PEOPLE_ON: boolean = false;

/** The activities to offer on the menu and the Stats page. */
export const SHOWN_ACTIVITIES = ACTIVITIES.filter((a) => PEOPLE_ON || !a.people);

/** Shown beside the Stats page's title; raise it with every update to Stats. */
export const STATS_VERSION = '1.5';

/** Shown beside the People page's title; raise it with every update to People. */
export const PEOPLE_VERSION = '1.3';

/** Shown beside the Rewards page's title; raise it with every update to Rewards. */
export const REWARDS_VERSION = '1.1';

export const REGION_NAMES: Record<string, string> = { usa: 'USA', philippines: 'Philippines', vietnam: 'Vietnam', france: 'France', egypt: 'Egypt' };
