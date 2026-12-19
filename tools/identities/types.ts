import type { Gender, RegionId } from '../../src/model/types';

export type Cohort = 'older' | 'middle' | 'young' | 'youth';
/** older: 61-80, middle: 41-60, young: 26-40, youth: 12-25 (ages in 2026). */
export function cohortFor(age: number): Cohort {
  if (age >= 61) return 'older';
  if (age >= 41) return 'middle';
  if (age >= 26) return 'young';
  return 'youth';
}

export interface NameList { common: string[]; uncommon: string[] }
export type GenderNames = Record<Gender, NameList>;

export interface Ethnicity {
  id: string;
  weight: number;
  /** Words used in the face prompt, e.g. "Filipino", "Black American". */
  faceDesc: string;
  hairColors: [string, number][];
  eyeColors?: [string, number][];
  /** Share of people of this ethnicity who get a name from ethnicNames instead of the cohort lists. */
  ethnicNameShare: number;
  ethnicNames?: Record<Gender, string[]>;
  lastNames: string[];
}

export interface Job {
  /** Full phrase as shown, e.g. "A pediatric dentist". */
  text: string;
  minAge?: number;
  maxAge?: number;
  gender?: Gender;
  keywords?: string[];
}

export interface Workplace {
  id: string;
  /** Used in coworker facts: "{name}'s coworker at {label}". */
  label: string;
  jobs: Job[];
}

export interface Flavor {
  text: string;
  minAge?: number;
  maxAge?: number;
  gender?: Gender;
  keywords?: string[];
}

export interface RegionContent {
  region: RegionId;
  ethnicities: Ethnicity[];
  firstNames: Record<Cohort, GenderNames>;
  nicknames?: { rate: number; male: string[]; female: string[] };
  /** Names for hosts in "where you met" facts. */
  hostNames: string[];
  highSchools: string[];
  /** "{grade}" and "{school}" are filled in. */
  gradeName: (age: number) => string;
  colleges: string[];
  workplaces: Workplace[];
  soloJobs: Job[];
  teenJobs: Job[];
  retiredFrom: string[];
  retireAge: number;
  metPlaces: Flavor[];
  hobbies: Flavor[];
  quirks: Flavor[];
  friendContexts: Flavor[];
  sameSexCoupleRate: number;
  wifeTakesNameRate: number;
  unmarriedPartnerRate: number;
  interethnicRate: number;
  clothing: string[];
}
