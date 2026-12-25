import { CELLS, SIZE, type Journey, type Level, type SavedJourney } from './journey';
import type { ClueKind } from './journeyClues';
import { canWrite, mapText } from './journeyEditor';
import { fenceText } from './journeyFences';
import { mapName } from './journeyNames';

/**
 * What happened on every map he played in Hero's Journey, to find out what makes one easy or hard. It stays on the device
 * until he copies it. All times are on the clock of the game, which stops while the app is in the background.
 */

export const RATINGS = [
  'Bland map', 'OK map', 'Good map', 'Great map', 'Awesome map', 'Noteworthy map', 'Map looks bad', 'Map looks good',
] as const;
export type Rating = (typeof RATINGS)[number];

/** A stay on one tile, with the path up to there. */
export interface Wait { ms: number; path: number[] }
/** A moment he marked himself: his path has failed, or something about the map delighted him. */
export interface Mark { kind: 'stuck' | 'wow'; ms: number; path: number[]; /** What he noticed, in his own words. */ why?: string }
/** A clue he asked for. */
export interface Clue { kind: ClueKind; ms: number; path: number[] }
/** How many of the longest stays to keep. The first one, on the castle, is kept apart because he looks over the whole map then. */
export const LONGEST = 2;

/** What is kept while a map is being played. */
export interface Track {
  /** How long he looked at the map before his first move. Null until then. */
  opening: number | null;
  waits: Wait[];
  /** When he last moved, on the game's clock. */
  movedAt: number;
  steps: number; backs: number; startOvers: number; resets: number;
  rating?: Rating;
  marks?: Mark[];
  clues?: Clue[];
  /** What he wrote about the map. */
  note?: string;
  /** He was already on his way when the tracking began. */
  partial?: boolean;
}
export const newTrack = (resets = 0): Track => ({ opening: null, waits: [], movedAt: 0, steps: 0, backs: 0, startOvers: 0, resets });

/** The track of a board that is opened again. */
export const trackOf = ({ track, path, elapsedMs }: SavedJourney): Track =>
  track ?? { ...newTrack(), ...(path.length > 1 || elapsedMs ? { partial: true, movedAt: elapsedMs, opening: 0 } : {}) };

/** Ends his stay at the end of `path`. */
function stayed(track: Track, path: number[], now: number): Track {
  const ms = Math.max(0, now - track.movedAt);
  if (track.opening === null) return { ...track, opening: ms, movedAt: now };
  // Coming back to the same point with the same path is the same point, so only the longer stay counts.
  const key = path.join(), same = track.waits.find((w) => w.path.join() === key);
  const waits = [...track.waits.filter((w) => w !== same), { ms: Math.max(ms, same?.ms ?? 0), path }].sort((a, b) => b.ms - a.ms).slice(0, LONGEST);
  return { ...track, waits, movedAt: now };
}

/** He goes from the end of one path to the end of another. */
export function moved(track: Track, from: number[], to: number[], now: number): Track {
  const t = stayed(track, from, now);
  if (to.length > from.length) return { ...t, steps: t.steps + 1 };
  return to.length === 1 ? { ...t, startOvers: t.startOvers + 1 } : { ...t, backs: t.backs + 1 };
}

export interface PlayRecord extends Omit<Track, 'movedAt'> {
  endedAt: number;
  /** Version of the app, and the one the map came with. */
  app: string; made: string;
  map: string; axe?: boolean; fences?: number[]; level?: Level;
  /** He came home, asked for the solution, or left for another board. */
  end: 'home' | 'solution' | 'left';
  ms: number;
  /** His path when it ended. */
  path: number[];
}

const RECORDS_KEY = 'herosJourney.records', COPIED_KEY = 'herosJourney.copiedUntil';
/** Old ones make room for new ones. */
const MOST = 2000;

export function savedRecords(): PlayRecord[] {
  try {
    const all = JSON.parse(localStorage.getItem(RECORDS_KEY) ?? '[]');
    return Array.isArray(all) ? all : [];
  } catch { return []; }
}
function saveRecords(records: PlayRecord[]) {
  try { localStorage.setItem(RECORDS_KEY, JSON.stringify(records.slice(-MOST))); } catch { /* private mode */ }
}

/** Keeps a finished game. Boards from old versions, with tiles the map text has no letters for, are left out. */
export function record({ tiles, made, axe, fences, level }: Pick<Journey, 'tiles' | 'made' | 'axe' | 'fences' | 'level'>, app: string, end: PlayRecord['end'], track: Track, path: number[], ms: number, endedAt = Date.now()): void {
  if (!canWrite(tiles)) return;
  // A stay that ended with giving up counts, and coming home ended none.
  const { movedAt, ...rest } = end === 'home' ? track : stayed(track, path, ms);
  saveRecords([...savedRecords(), { ...rest, endedAt, app, made: made ?? 'before 2.1', map: mapText(tiles).replaceAll('\n', ''), ...(axe ? { axe } : {}), ...(fences ? { fences } : {}), ...(level ? { level } : {}), end, ms, path }]);
}
/** What he thinks of a map. */
export type Feedback = Pick<Track, 'rating' | 'marks' | 'note'>;
/** Changes the feedback on a finished game. */
export function amend(endedAt: number, feedback: Feedback) {
  saveRecords(savedRecords().map((r) => (r.endedAt === endedAt ? { ...r, ...feedback } : r)));
}

const copiedUntil = () => { try { return Number(localStorage.getItem(COPIED_KEY)) || 0; } catch { return 0; } };
/** Those since the last time he copied them. */
export const newRecords = () => { const until = copiedUntil(); return savedRecords().filter((r) => r.endedAt > until); };
export function markCopied(records: PlayRecord[]) {
  if (!records.length) return;
  try { localStorage.setItem(COPIED_KEY, String(Math.max(...records.map((r) => r.endedAt)))); } catch { /* private mode */ }
}

const STEPS: Record<number, string> = { [-SIZE]: 'U', 1: 'R', [SIZE]: 'D', [-1]: 'L' };
/** A path as one letter for each step from the castle: up, right, down or left. */
export const pathText = (path: number[]) => path.slice(1).map((i, n) => STEPS[i - path[n]] ?? '?').join('') || '-';
/** The other way around, from the tile where it begins. */
export function readPath(text: string, from: number): number[] {
  const path = [from];
  if (text !== '-') for (const letter of text) path.push(path[path.length - 1] + Number(Object.keys(STEPS).find((d) => STEPS[Number(d)] === letter)));
  if (path.some((i) => !(i >= 0 && i < CELLS))) throw new Error(`Not a path: ${text}`);
  return path;
}

/** His words on one line and without the sign between the parts. */
const words = (text?: string) => (text ?? '').trim().replace(/\s+/g, ' ').replaceAll('|', '/');
const seconds = (ms: number) => `${Math.round(ms / 1000)}s`;
/** One line for each game, to paste into a message. */
export function recordsText(records: PlayRecord[]): string {
  const two = (n: number) => String(n).padStart(2, '0');
  const lines = records.map((r) => {
    const d = new Date(r.endedAt);
    return [
      `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`,
      `app ${r.app}`, `${r.level ? `${r.level} ` : r.axe ? 'axe ' : ''}map ${r.made} ${mapName(r.map)}`, [r.map, ...(r.fences ?? []).map(fenceText), ...(r.axe ? ['axe'] : [])].join(' '), r.end, seconds(r.ms), `first look ${seconds(r.opening ?? r.ms)}`,
      ...r.waits.map((w) => `wait ${seconds(w.ms)} at ${pathText(w.path)}`),
      ...(r.marks ?? []).map((m) => `${m.kind} after ${seconds(m.ms)} at ${pathText(m.path)}${words(m.why) && `: ${words(m.why)}`}`),
      ...(r.clues ?? []).map((c) => `${c.kind} clue after ${seconds(c.ms)} at ${pathText(c.path)}`),
      `steps ${r.steps}`, `back ${r.backs}`, `start over ${r.startOvers}`, `reset ${r.resets}`,
      ...(r.end === 'home' ? [] : [`ended at ${pathText(r.path)}`]),
      ...(r.partial ? ['tracked in part'] : []),
      r.rating ?? 'not rated',
      ...(words(r.note) ? [`note: ${words(r.note)}`] : []),
    ].join(' | ');
  });
  return [`Hero's Journey play records: ${records.length}`, ...lines].join('\n');
}
