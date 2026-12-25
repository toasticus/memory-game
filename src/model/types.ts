// Core data model. Content (identities, faces) is generated ahead of time and
// shipped as static JSON; progress (people met, rounds) lives in IndexedDB.

export type RegionId = 'usa' | 'philippines' | 'vietnam' | 'france' | 'egypt';
export type Gender = 'female' | 'male';

/** One picture of a face. A face has a headshot plus optional variants. */
export interface FaceImage {
  id: string;            // e.g. "usa-f0001-headshot"
  kind: 'headshot' | 'angle' | 'expression' | 'lighting' | 'casual' | 'hat' | 'glasses';
  file: string;          // path under content/faces/
  /** Minimum difficulty level at which this image can be shown in recall. */
  minDifficulty: number;
}

/** Simple attributes used to pick look-alikes for harder rounds. */
export interface FaceAttributes {
  ageBand: string;       // "12-19", "20-29", ...
  ethnicity: string;
  hairColor: string;
  hairLength: string;
  facialHair?: string;
  glasses: boolean;
  build: string;
}

export interface Face {
  id: string;
  region: RegionId;
  gender: Gender;
  age: number;
  attrs: FaceAttributes;
  images: FaceImage[];
}

export type FactCategory = 'job' | 'met' | 'relation' | 'hobby';

export type RelationType =
  | 'spouse' | 'partner' | 'parent' | 'child' | 'sibling' | 'grandparent' | 'grandchild'
  | 'parent-in-law' | 'child-in-law' | 'coworker' | 'college-friend' | 'classmate'
  | 'teammate' | 'teacher' | 'student' | 'neighbor' | 'friend';

export interface Fact {
  id: string;            // stable within the identity, e.g. "job"
  category: FactCategory;
  /** Display text. Relation facts contain "{name}", filled with the other person's first name. */
  text: string;
  /** Short prompt for reverse recall: "Job?", "Where did you meet?" */
  prompt: string;
  /** Words that count as a correct reverse-recall answer. */
  keywords: string[];
  relation?: { type: RelationType; otherId: string };
}

export interface Identity {
  id: string;            // e.g. "usa-0001"
  region: RegionId;
  gender: Gender;
  age: number;
  firstName: string;
  /** Name they go by, if different from firstName (Philippines: Jun, Bong...). */
  nickname?: string;
  /** Other common spellings of the first name, just as correct when typed (Egypt: Muhammad for Mohamed). */
  altSpellings?: string[];
  lastName: string;
  firstNameCommon: boolean;
  /** Six facts, all shown at Meet and used as hints in the face games. */
  facts: Fact[];
  circleId: string;
  /** Face generated for this identity in the starter set. */
  faceId: string;
}

export interface ContentBank {
  version: number;
  generatedAt: string;
  regions: RegionId[];
  identities: Identity[];
  faces: Face[];
}

// ---------- Progress (IndexedDB) ----------

/**
 * Ids stay the same when a game is renamed, so saved rounds keep matching: 'sprint' is Face to Name and
 * 'hidden-sums' is Hidden Numbers. 'facts' is the retired Facts to Name, kept for its saved rounds.
 */
export type ActivityId = 'sprint' | 'name-face' | 'facts' | 'hidden-sums' | 'food-chain' | 'hidden-pipes' | 'animal-kingdom' | 'heros-journey';

export interface Person {
  /** = identity id (an identity is met at most once; reused faces get new identities). */
  id: string;
  identityId: string;
  faceId: string;
  metDay: string;        // day key, see logic/day.ts
  metAt: number;
  /** The clue you wrote for this person ("Duck" for Donald). Missing when there is none. */
  hookNote?: string;
  flaggedImageIds: string[];
  status: 'active' | 'retired';
  appearances: number;
  /** Days the face games were switched off since meeting them; these don't count toward retiring. */
  pausedDays?: number;
}

export interface Answer {
  personId: string;
  correct: boolean;
  close: boolean;        // accepted with a small misspelling
  skipped?: boolean;     // tapped Skip instead of guessing
  lastNameBonus: boolean;
  ms: number;
  given: string;
  /** Facts to Name only: clues shown. */
  cluesUsed?: number;
  /** Your own clue was shown before answering. */
  usedClue?: boolean;
  points: number;
}

export interface RoundResult {
  id?: number;
  activity: ActivityId;
  /** The activity's version on the menu when it was played, to tell apart rounds from before and after a scoring change. Missing on rounds from before 2026-12-25. */
  version?: string;
  day: string;
  startedAt: number;
  durationMs: number;
  input: 'typing' | 'voice';
  points: number;
  answers: Answer[];
  /** Face to Name (2.0 on) and Name to Face: index into FACE_LEVELS. */
  faceLevel?: number;
  /** Hidden Numbers only. */
  hidden?: HiddenRoundStats;
  /** Food Chain only. */
  foodChain?: FoodChainRoundStats;
  /** Hidden Pipes only. */
  pipes?: PipesRoundStats;
  /** Animal Kingdom only (1.6 on; earlier games were unscored and kept apart). */
  kingdom?: KingdomRoundStats;
}

/** One target in a Hidden Numbers 2.0 round. Mistakes reset for the second call. */
export interface HiddenCall {
  target: number;
  total: number;
  found: number;
  mistakes: number;
  /** Every line found, three mistakes, or I'm done. */
  end: 'all' | 'mistakes' | 'done';
}

/** A Hidden Numbers 2.0 round. Rounds saved by 1.x have a different shape (level, unusedS) and no `n`. */
export interface HiddenRoundStats {
  /** Grid size, n × n. */
  n: number;
  /** One target, or two with the second call on. */
  calls: HiddenCall[];
  /** Early-hide bonus earned (0, 10 or 20); counts if any line was found. */
  bonus: number;
  /** Seconds studied before the grid hid. */
  studiedS: number;
}

/** One Food Chain round. */
export interface FoodChainRoundStats {
  level: number;
  placed: number;
  total: number;
  /**
   * 'cleared' = reached the end of the queue; 'mistakes' = the third mistake (2.0 on).
   * Version 1 rounds ended on the first mistake: 'no-food', 'snail' or 'timeout'.
   */
  end: 'cleared' | 'mistakes' | 'no-food' | 'snail' | 'timeout';
  /** Mistakes made, including timeouts (2.0 on). */
  mistakes?: number;
  /** Up to 2.10: hide delay chosen on the intro screen; null = tiles never hid (since 2.8 those are unsaved practice). */
  hideMs?: number | null;
  /** Since 2.11: how many of the newest tiles stayed visible; null = they never hid (unsaved practice). */
  visible?: number | null;
  /** An Unlimited Chain round (2.7 on). These are kept apart and never join the app's rounds. */
  unlimited?: boolean;
}

/** One Hidden Pipes round. */
export interface PipesRoundStats {
  level: number;
  placed: number;
  total: number;
  /** The board was filled, or the third mistake ended the round. */
  end: 'cleared' | 'mistakes';
  /** Mistakes made, including timeouts. */
  mistakes: number;
  /** Up to 1.3: the hide delay chosen on the intro screen; null = pieces never hid. */
  hideMs?: number | null;
  /** Since 1.4: how many of the latest pieces stayed visible; null = they never hid (unsaved practice). */
  visible?: number | null;
  /** Whether pieces could be turned. */
  rotate: boolean;
}

/** One Animal Kingdom round. */
export interface KingdomRoundStats {
  /** Index into KINGDOM_LEVELS. */
  level: number;
  /** Answers asked for (1.9 on). Before that a level had 5 to 8, one more for each level up. */
  total?: number;
  hideMs: number;
  /** Time allowed per question; null = no limit. */
  answerMs: number | null;
  /** Whether the first question was about a close or a far group. */
  askedSpread: 'close' | 'far';
  animalsRight: number;
  mealsRight: number;
  /** Wrong lion answers right beside a square where it ate that the player didn't find. */
  mealsNear: number;
}

export interface Settings {
  meetRegions: RegionId[];
  scheme: string;
  pattern: string;
  newPerDay: number;
  /** Rewards whose "Unlocked!" notice has been shown. Missing until the first start with notices. */
  announcedRewards?: string[];
  /** The day the face games were switched off. Missing while they are on. */
  peoplePausedSince?: string;
}
