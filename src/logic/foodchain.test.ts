import { describe, expect, it } from 'vitest';
import { COLS, bearAllowed, FC_LEVELS, MAX_RUN, QUEUE_LEN, analyse, check, currentFcLevel, fcPoints, makeFcPuzzle, simpleMove, startBoard, type Board } from './foodchain';
import { seeded } from './rng';

describe('Food Chain rules', () => {
  const b: Board = [['plant'], ['fish', 'duck'], ['fish'], ['plant'], ['plant', 'snail'], ['fish']];
  it('lets an animal eat below or beside, never diagonally', () => {
    expect(check(b, 0, 'fish')).toEqual({ ok: true, row: 1, food: [{ c: 0, r: 0 }] });
    expect(check(b, 2, 'duck').ok).toBe(true); // fish below
    expect(check(b, 0, 'duck').ok).toBe(true); // plant below (diagonal duck ignored)
    expect(check(b, 3, 'fish').ok).toBe(true);
    expect(check(b, 5, 'fish')).toMatchObject({ ok: false, reason: 'no-food' });
  });
  it('needs two meals for a bear', () => {
    expect(check(b, 2, 'bear').ok).toBe(true); // fish below + duck beside
    expect(check(b, 5, 'bear')).toMatchObject({ ok: false, reason: 'no-food' }); // fish below, snail beside
    const b2: Board = [['fish'], ['fish', 'duck'], ['fish', 'duck'], [], [], []];
    expect(check(b2, 0, 'bear')).toMatchObject({ ok: true, food: [{ c: 0, r: 0 }, { c: 1, r: 1 }] });
  });
  it('keeps plants out of a column with a snail anywhere below', () => {
    expect(check(b, 4, 'plant')).toMatchObject({ ok: false, reason: 'snail' });
    expect(check(b, 3, 'plant').ok).toBe(true);
  });
  it('refuses a full column', () => {
    const full: Board = [['plant', 'plant', 'plant', 'plant', 'plant', 'plant'], [], [], [], [], []];
    expect(check(full, 0, 'plant')).toMatchObject({ ok: false, reason: 'full' });
  });
});

describe('Food Chain bears', () => {
  it('wait for fish and ducks, and pair up only after two ducks', () => {
    expect(bearAllowed(['fish'])).toBe(false);
    expect(bearAllowed(['fish', 'duck'])).toBe(true);
    expect(bearAllowed(['plant', 'plant', 'fish', 'duck', 'bear', 'plant'])).toBe(false);
    expect(bearAllowed(['fish', 'duck', 'bear', 'duck'])).toBe(true);
    expect(bearAllowed(['fish', 'duck', 'fish', 'plant', 'bear'])).toBe(false);
    expect(bearAllowed(['fish', 'duck', 'duck', 'plant', 'bear'])).toBe(true);
  });
});

describe('Food Chain rounds', () => {
  it('makes winnable rounds with traps and the right snail count', () => {
    const rand = seeded('food');
    FC_LEVELS.forEach((lvl) => {
      for (let k = 0; k < 4; k++) {
        const t0 = performance.now();
        const p = makeFcPuzzle(lvl, rand);
        const ms = performance.now() - t0;
        expect(ms).toBeLessThan(4000);
        expect(p.base).toHaveLength(COLS);
        expect([...p.base].sort()).toEqual(['duck', 'duck', 'fish', 'fish', 'plant', 'plant']);
        for (let i = MAX_RUN; i < p.queue.length; i++) expect(p.queue.slice(i - MAX_RUN, i + 1).every((t) => t === p.queue[i])).toBe(false);
        expect(p.queue).toHaveLength(QUEUE_LEN);
        const snails = p.queue.filter((t) => t === 'snail').length;
        expect(snails).toBeGreaterThanOrEqual(lvl.snails[0]);
        expect(snails).toBeLessThanOrEqual(lvl.snails[1]);
        // A second snail only after a plant; every bear passes the bear rule at the point it was dealt.
        const second = p.queue.indexOf('snail', p.queue.indexOf('snail') + 1);
        if (second >= 0) expect(p.queue.slice(0, second)).toContain('plant');
        p.queue.forEach((t, i) => { if (t === 'bear') expect(bearAllowed(p.queue.slice(0, i))).toBe(true); });
        // The simple strategy wins it.
        let board = startBoard(p.base);
        for (const t of p.queue) { const c = simpleMove(board, t); expect(c).not.toBeNull(); board = board.map((col, i) => (i === c ? [...col, t] : col)); }
        expect(analyse(p.base, p.queue).traps).toBe(p.traps);
      }
    });
  });
  it('scores 100 for a perfect level 1 round and levels up after two clears', () => {
    expect(QUEUE_LEN).toBe(24);
    expect(fcPoints({ level: 0, placed: 24, total: 24, end: 'cleared' })).toBe(100);
    expect(fcPoints({ level: 0, placed: 12, total: 24, end: 'no-food' })).toBe(25);
    expect(fcPoints({ level: 0, placed: 24, total: 24, end: 'cleared', mistakes: 2 })).toBe(50);
    expect(fcPoints({ level: 0, placed: 8, total: 24, end: 'mistakes', mistakes: 3 })).toBe(17);
    expect(fcPoints({ level: 0, placed: 22, total: 24, end: 'mistakes', mistakes: 3 })).toBe(46);
    expect(fcPoints({ level: 3, placed: 22, total: 24, end: 'mistakes', mistakes: 3 })).toBe(115);
    expect(fcPoints({ level: 2, placed: 24, total: 24, end: 'cleared', mistakes: 1 })).toBe(128);
    const clear = { level: 0, placed: 24, total: 24, end: 'cleared' as const };
    expect(currentFcLevel([clear, clear])).toBe(1);
    expect(currentFcLevel([clear, clear, { ...clear, placed: 10, end: 'timeout' }])).toBe(0);
    expect(currentFcLevel([clear, { ...clear, mistakes: 1 }])).toBe(1);
    expect(currentFcLevel([clear, { ...clear, mistakes: 2 }])).toBe(0);
    // A level picked on the intro screen carries on from there.
    expect(currentFcLevel([clear, { ...clear, level: 3 }])).toBe(3);
    expect(currentFcLevel([{ ...clear, level: 3, placed: 5, end: 'mistakes', mistakes: 3 }])).toBe(2);
    expect(currentFcLevel([{ ...clear, level: 2 }, { ...clear, level: 2 }])).toBe(3);
  });
});
