import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readMap } from './journeyEditor';
import { readFence } from './journeyFences';
import { mapName } from './journeyNames';
import { amend, markCopied, moved, newRecords, newTrack, pathText, readPath, record, recordsText, savedRecords, trackOf } from './journeyRecords';

const map = '#.l.k...d.#....C.#G..kv....#l##l..#.o....c.Z#..ok....#..gV##.v.#';
const tiles = readMap(map);

beforeEach(() => {
  const kept = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v) });
});

describe('moved', () => {
  it('keeps the first look apart and the two longest stays after it', () => {
    let t = moved(newTrack(), [15], [15, 14], 9000);
    t = moved(t, [15, 14], [15, 14, 13], 10_000);
    t = moved(t, [15, 14, 13], [15, 14, 13, 12], 14_000);
    t = moved(t, [15, 14, 13, 12], [15, 14, 13], 16_000);
    expect(t.opening).toBe(9000);
    expect(t.waits).toEqual([{ ms: 4000, path: [15, 14, 13] }, { ms: 2000, path: [15, 14, 13, 12] }]);
    expect([t.steps, t.backs, t.startOvers]).toEqual([3, 1, 0]);
  });
  it('counts the same point once, with its longest stay', () => {
    let t = moved(newTrack(), [15], [15, 14], 0);
    t = moved(t, [15, 14], [15, 14, 13], 5000);
    t = moved(t, [15, 14, 13], [15, 14], 6000);
    t = moved(t, [15, 14], [15], 8000);
    expect(t.waits).toEqual([{ ms: 5000, path: [15, 14] }, { ms: 1000, path: [15, 14, 13] }]);
    expect(t.startOvers).toBe(1);
  });
});

describe('trackOf', () => {
  it('marks a board begun before there was tracking', () => {
    const journey = { tiles, solution: [] };
    expect(trackOf({ journey, path: [15], elapsedMs: 0 })).toEqual(newTrack());
    expect(trackOf({ journey, path: [15, 14], elapsedMs: 7000 })).toMatchObject({ partial: true, movedAt: 7000 });
  });
});

describe('pathText', () => {
  it('can be read back', () => {
    const path = [15, 14, 13, 5, 6, 7];
    expect(pathText(path)).toBe('LLURR');
    expect(readPath('LLURR', 15)).toEqual(path);
    expect(readPath(pathText([15]), 15)).toEqual([15]);
  });
});

describe('records', () => {
  const track = moved(newTrack(), [15], [15, 14], 3000);
  it('are copied once, and can be rated afterwards', () => {
    record({ tiles, made: '2.0' }, '2.1', 'home', track, [15, 14, 15], 60_000, 1000);
    record({ tiles, made: '2.0' }, '2.1', 'solution', track, [15, 14], 33_000, 2000);
    amend(1000, { rating: 'Good map' });
    const first = newRecords();
    expect(first).toHaveLength(2);
    expect(first[1].waits).toEqual([{ ms: 30_000, path: [15, 14] }]);
    markCopied(first);
    expect(newRecords()).toEqual([]);
    record({ tiles, made: '2.0' }, '2.1', 'left', track, [15, 14], 9000, 3000);
    expect(newRecords().map((r) => r.endedAt)).toEqual([3000]);
    expect(savedRecords()).toHaveLength(3);
  });
  it('take one line each', () => {
    record({ tiles, made: '2.0' }, '2.1', 'solution', { ...track, rating: 'Bland map' }, [15, 14], 33_000, 2000);
    const [head, line, ...rest] = recordsText(savedRecords()).split('\n');
    expect(head).toBe("Hero's Journey play records: 1");
    expect(line).toContain(` | app 2.1 | map 2.0 ${mapName(map)} | ${map} | solution | 33s | first look 3s | wait 30s at L | steps 1 | back 0 | start over 0 | reset 0 | ended at L | Bland map`);
    expect(rest).toEqual([]);
  });
  it('end with his marks and notes', () => {
    const marks = [{ kind: 'stuck' as const, ms: 12_000, path: [15, 14, 13] }, { kind: 'wow' as const, ms: 40_000, path: [15, 7] }];
    record({ tiles, made: '2.0' }, '2.3', 'home', { ...track, marks }, [15], 50_000, 2000);
    amend(2000, { marks, rating: 'Noteworthy map', note: ' Two starts | both wrong.\nLoved it! ' });
    const [, line, ...rest] = recordsText(savedRecords()).split('\n');
    expect(line).toContain(' | stuck after 12s at LL | wow after 40s at U | steps 1 | ');
    expect(line.endsWith(' | Noteworthy map | note: Two starts / both wrong. Loved it!')).toBe(true);
    expect(rest).toEqual([]);
  });
  it('tell what he noticed when he was stuck', () => {
    const marks = [{ kind: 'stuck' as const, ms: 12_000, path: [15, 14, 13], why: ' No shovel |\nfor the hole ' }, { kind: 'stuck' as const, ms: 20_000, path: [15, 14], why: ' ' }];
    record({ tiles, made: '2.0' }, '2.11', 'home', { ...track, marks }, [15], 50_000, 2000);
    expect(recordsText(savedRecords())).toContain(' | stuck after 12s at LL: No shovel / for the hole | stuck after 20s at L | steps 1 | ');
  });
  it('tell which clues he asked for, and when', () => {
    const clues = [{ kind: 'middle' as const, ms: 90_000, path: [15, 14] }, { kind: 'start' as const, ms: 200_000, path: [15] }];
    record({ tiles, made: '2.0' }, '2.9', 'home', { ...track, clues }, [15], 300_000, 2000);
    expect(recordsText(savedRecords())).toContain(' | middle clue after 90s at L | start clue after 200s at - | steps 1 | ');
  });
  it('name the level, the fences and the axe', () => {
    record({ tiles, made: '2.0', level: 'hard', fences: [readFence('A4r'), readFence('D2d')] }, '2.2', 'home', track, [15], 9000, 2000);
    expect(recordsText(savedRecords())).toContain(`| hard map 2.0 ${mapName(map)} | ${map} A4r D2d | home |`);
    record({ tiles, made: '2.7', level: 'hard', fences: [readFence('A4r')], axe: true }, '2.7', 'home', track, [15], 9000, 3000);
    expect(recordsText(savedRecords())).toContain(`| ${map} A4r axe | home |`);
  });
  it('leave out boards with tiles from old versions', () => {
    record({ tiles: tiles.map((t) => (t === 'candle' ? 'shield' : t)) }, '2.1', 'home', track, [15], 1);
    expect(savedRecords()).toEqual([]);
  });
});
