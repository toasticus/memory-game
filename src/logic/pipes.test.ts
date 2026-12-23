import { describe, expect, it } from 'vitest';
import { KINDS, PIPE_LEVELS, canFinish, check, deal, hidesNow, kindOf, piecesFor, pipesPoints, placements, startBoard, turn, type Board } from './pipes';
import { FC_LEVELS, fcPoints } from './foodchain';
import { labelFor } from './scoring';
import { seeded } from './rng';

const CELLS = 25, CENTER = 12;

const board = (cells: Record<number, number>): Board => Array.from({ length: CELLS }, (_, i) => cells[i] ?? 0);

describe('pipe rules', () => {
  // A T in the middle, open right, down and left (blank on top).
  const b = board({ [CENTER]: 14 });

  it('joins pipe to pipe', () => {
    expect(check(b, CENTER - 1, 10).ok).toBe(true);
    expect(check(b, CENTER + 5, 5).ok).toBe(true);
  });
  it('rejects a pipe against a blank side, either way round', () => {
    expect(check(b, CENTER - 5, 5)).toEqual({ ok: false, reason: 'clash', sides: [2] });
    expect(check(b, CENTER + 1, 5)).toEqual({ ok: false, reason: 'clash', sides: [3] });
  });
  it('rejects blank against blank when nothing else joins', () => {
    expect(check(b, CENTER - 5, 10)).toEqual({ ok: false, reason: 'closed', sides: [2] });
  });
  it('tells squares that touch nothing apart from mistakes', () => {
    expect(check(b, 0, 6)).toEqual({ ok: false, reason: 'apart', sides: [] });
  });
  it('needs every touching side to match, not just one', () => {
    // Square 11 touches the T (open towards it) and a piece above with a blank bottom.
    const two = board({ [CENTER]: 14, 6: 10 });
    expect(check(two, 11, 3).ok).toBe(false);
    expect(check(two, 11, 10).ok).toBe(true);
  });
  it('lets pipes run into the wall', () => {
    expect(check(board({ 10: 7, 5: 0 }), 5, 13).ok).toBe(true);
  });
  it('turns a quarter clockwise and stays the same kind', () => {
    expect(turn(1 | 8)).toBe(1 | 2);
    Object.entries(KINDS).forEach(([k, shapes]) => shapes.forEach((s) => expect(kindOf(turn(s))).toBe(k)));
  });
});

describe('finishing the board', () => {
  it('can finish from every start, and not once the pipes are sealed', () => {
    KINDS.tee.forEach((s) => expect(canFinish(board({ [CENTER]: s }))).toBe(true));
    // A closed ring of four corners with the rest empty.
    expect(canFinish(board({ 0: 6, 1: 12, 5: 3, 6: 9 }))).toBe(false);
  });

  it('starts with one T in the middle, or two near opposite corners', () => {
    const rand = seeded('starts');
    const seen = PIPE_LEVELS.map(() => new Set<string>());
    PIPE_LEVELS.forEach((level, k) => {
      for (let g = 0; g < 100; g++) {
        const b = startBoard(level, rand);
        expect(b.length).toBe(level.size ** 2);
        expect(canFinish(b)).toBe(true);
        const at = b.flatMap((s, i) => (s ? [i] : []));
        at.forEach((i) => expect(kindOf(b[i])).toBe('tee'));
        seen[k].add(at.join());
      }
    });
    expect(seen.map((s) => [...s].sort())).toEqual([['12'], ['12'], ['14', '15', '20', '21'], ['10,25', '7,28']]);
    expect(PIPE_LEVELS.map(piecesFor)).toEqual([24, 24, 35, 34]);
  });

  // Turning is only checked on the small board: it isn't offered in the game.
  for (const [k, rotate] of [[0, false], [0, true], [2, false], [3, false]] as const) {
    const level = PIPE_LEVELS[k];
    it(`always fills the board, whatever legal moves are made (${level.name}, rotation ${rotate ? 'on' : 'off'})`, () => {
      const rand = seeded(`fill-${k}-${rotate}`);
      for (let g = 0; g < 60; g++) {
        let b = startBoard(level, rand);
        for (let t = 0; t < piecesFor(level); t++) {
          const s = deal(b, rotate, null, rand)!;
          const spots = placements(b, rotate ? KINDS[kindOf(s)] : [s]);
          expect(spots.length).toBeGreaterThan(0);
          spots.forEach((p) => expect(canFinish(b.map((x, j) => (j === p.i ? p.s : x)))).toBe(true));
          const again = deal(b, rotate, s, rand)!;
          const kindsOf = (x: number) => (rotate ? KINDS[kindOf(x)] : [x]);
          if (kindsOf(again).includes(s)) {
            // The same piece only comes back when no other piece is safe everywhere it fits.
            const others = (rotate ? Object.values(KINDS) : Object.values(KINDS).flat().map((x) => [x])).filter((o) => !o.includes(s));
            expect(others.some((o) => {
              const at = placements(b, o);
              return at.length > 0 && at.every((q) => canFinish(b.map((x, j) => (j === q.i ? q.s : x))));
            })).toBe(false);
          }
          const p = spots[Math.floor(rand() * spots.length)];
          b = b.map((x, j) => (j === p.i ? p.s : x));
        }
        expect(b.every((x) => x > 0)).toBe(true);
      }
    }, 60000);
  }
});

describe('hiding', () => {
  /** The pieces still visible after each of the first six pieces is laid; S is the starting Ts. */
  const visibleAfter = (visible: number) => {
    const laid = [[0]], hidden = new Set<number>();
    return [1, 2, 3, 4, 5, 6].map((n) => {
      laid.push([n]);
      hidesNow(laid, visible).forEach((i) => hidden.add(i));
      return laid.flat().filter((i) => !hidden.has(i)).map((i) => i || 'S').join('');
    });
  };
  it('keeps the latest 4, 3, 2 or 1 pieces visible, by level', () => {
    expect(PIPE_LEVELS.map((l) => visibleAfter(l.visible))).toEqual([
      ['S1', 'S12', 'S123', '1234', '2345', '3456'],
      ['S1', 'S12', '123', '234', '345', '456'],
      ['S1', '12', '23', '34', '45', '56'],
      ['1', '2', '3', '4', '5', '6'],
    ]);
  });
  it('hides two starting Ts together', () => {
    expect(hidesNow([[7, 28], [8]], 1)).toEqual([7, 28]);
  });
});

describe('points', () => {
  const s = { placed: 24, total: 24, end: 'cleared' as const, mistakes: 0, level: 0, visible: 4, rotate: false };
  it('takes 25 per mistake off a filled board, times the level', () => {
    expect(pipesPoints(s)).toBe(100);
    expect(pipesPoints({ ...s, mistakes: 1 })).toBe(75);
    expect(pipesPoints({ ...s, level: 2 })).toBe(150);
  });
  it('gives perfect rounds the planned labels, the same in Food Chain', () => {
    const labels = ['Brilliant', 'Brilliant', 'Mental Juggernaut', 'Cosmic Genius'];
    expect(PIPE_LEVELS.map((_, level) => labelFor(pipesPoints({ ...s, level })))).toEqual(labels);
    expect(FC_LEVELS.map((_, level) => labelFor(fcPoints({ level, placed: 24, total: 24, end: 'cleared', mistakes: 0, hideMs: 2000 })))).toEqual(labels);
    expect(labelFor(pipesPoints({ ...s, level: 3, mistakes: 1 }))).toBe('Mental Juggernaut');
  });
  it('gives nothing when pieces never hide', () => {
    expect(pipesPoints({ ...s, visible: null })).toBe(0);
    expect(pipesPoints({ ...s, visible: undefined, hideMs: null })).toBe(0);
    expect(fcPoints({ level: 3, placed: 24, total: 24, end: 'cleared', mistakes: 0, hideMs: null })).toBe(0);
  });
  it('scores a round ended by mistakes by the share laid, always under half', () => {
    const failed = (placed: number, level = 0) => pipesPoints({ ...s, end: 'mistakes', mistakes: 3, placed, level });
    expect(failed(0)).toBe(0);
    expect(failed(12)).toBe(25);
    expect(failed(23)).toBe(48);
    // Filling the board with two mistakes always beats failing on the last piece.
    [0, 1, 2, 3].forEach((level) => expect(failed(23, level)).toBeLessThan(pipesPoints({ ...s, mistakes: 2, level })));
  });
});
