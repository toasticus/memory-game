import { describe, expect, it } from 'vitest';
import { CELLS, CENTER, KINDS, PIECES, canFinish, check, deal, kindOf, pipesPoints, placements, startBoard, turn, type Board } from './pipes';
import { seeded } from './rng';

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

  for (const rotate of [false, true]) {
    it(`always fills the board, whatever legal moves are made (rotation ${rotate ? 'on' : 'off'})`, () => {
      const rand = seeded(`fill-${rotate}`);
      for (let g = 0; g < 60; g++) {
        let b = startBoard(rand);
        for (let t = 0; t < PIECES; t++) {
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

describe('points', () => {
  const s = { placed: 24, total: 24, end: 'cleared' as const, mistakes: 0, level: 0, hideMs: 2000, rotate: false };
  it('takes 25 per mistake off a filled board, times the level', () => {
    expect(pipesPoints(s)).toBe(100);
    expect(pipesPoints({ ...s, mistakes: 1 })).toBe(75);
    expect(pipesPoints({ ...s, level: 2 })).toBe(160);
  });
  it('scores a round ended by mistakes by the share laid, always under half', () => {
    const failed = (placed: number, level = 0) => pipesPoints({ ...s, end: 'mistakes', mistakes: 3, placed, level });
    expect(failed(0)).toBe(0);
    expect(failed(12)).toBe(25);
    expect(failed(23)).toBe(48);
    // Filling the board with two mistakes always beats failing on the last piece.
    [0, 1, 2].forEach((level) => expect(failed(23, level)).toBeLessThan(pipesPoints({ ...s, mistakes: 2, level })));
  });
});
