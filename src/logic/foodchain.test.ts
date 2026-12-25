import { describe, expect, it } from 'vitest';
import { COLS, anyFits, hidesNow, bearAllowed, clearRows, dealUnlimited, randomBase, unlimitedPoints, unlimitedTileMs, type Tile, FC_LEVELS, MAX_RUN, QUEUE_LEN, check, currentFcLevel, fcPoints, makeFcPuzzle, pileQueue, queueOk, repairQueue, simpleMove, stairMove, startBoard, winnable, type Board } from './foodchain';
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

describe('Food Chain hiding', () => {
  it('hides a tile once enough newer ones are placed', () => {
    expect(FC_LEVELS.map((l) => l.visible)).toEqual([4, 3, 2, 1]);
    expect(FC_LEVELS.map((l) => l.name)).toEqual(['Easy', 'Medium', 'Hard', 'Expert']);
    expect(hidesNow(['a'], 1)).toBeUndefined();
    expect(hidesNow(['a', 'b'], 1)).toBe('a');
    expect(hidesNow(['a', 'b', 'c', 'd', 'e'], 4)).toBe('a');
    expect(hidesNow(['a', 'b', 'c', 'd'], 4)).toBeUndefined();
  });
  it('scores nothing for practice', () => {
    expect(fcPoints({ level: 0, placed: 24, total: 24, end: 'cleared', mistakes: 0, visible: null })).toBe(0);
    expect(fcPoints({ level: 0, placed: 24, total: 24, end: 'cleared', mistakes: 0, visible: 4 })).toBe(100);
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
  it('deals exactly the level\'s tiles, keeps the queue rules, and a stairstep player can win', () => {
    expect(FC_LEVELS.map((l) => Object.values(l.tiles).reduce((x, y) => x + y, 0))).toEqual([24, 24, 24, 24]);
    expect(FC_LEVELS[3].tiles).toEqual({ bear: 4, snail: 2, plant: 6, fish: 5, duck: 7 });
    const rand = seeded('food');
    FC_LEVELS.forEach((lvl) => {
      for (let k = 0; k < 25; k++) {
        const t0 = performance.now();
        const p = makeFcPuzzle(lvl, rand);
        expect(performance.now() - t0).toBeLessThan(1000);
        expect([...p.base].sort()).toEqual(['duck', 'duck', 'fish', 'fish', 'plant', 'plant']);
        expect(p.queue).toHaveLength(QUEUE_LEN);
        for (const t of Object.keys(lvl.tiles) as Tile[]) expect(p.queue.filter((x) => x === t).length).toBe(lvl.tiles[t]);
        for (let i = MAX_RUN; i < p.queue.length; i++) expect(p.queue.slice(i - MAX_RUN, i + 1).every((t) => t === p.queue[i])).toBe(false);
        // A second snail only after a plant; every bear passes the bear rule at the point it was dealt.
        const second = p.queue.indexOf('snail', p.queue.indexOf('snail') + 1);
        if (second >= 0) expect(p.queue.slice(0, second)).toContain('plant');
        p.queue.forEach((t, i) => { if (t === 'bear') expect(bearAllowed(p.queue.slice(0, i))).toBe(true); });
        expect(queueOk(p.queue)).toBe(true);
        expect(winnable(p.base, p.queue)).toBe(true);
      }
    });
  });
  it('spreads each kind of tile evenly over six piles of four', () => {
    const rand = seeded('piles');
    let made = 0;
    for (let k = 0; k < 50; k++) {
      const q = pileQueue(FC_LEVELS[3], rand);
      if (!q) continue;
      made++;
      expect(queueOk(q)).toBe(true);
      expect(q.filter((t) => t === 'bear')).toHaveLength(4);
    }
    expect(made).toBeGreaterThan(40);
  });
  it('repairs a queue by swapping a stuck tile with the nearest later tile that fits', () => {
    const base: Tile[] = ['plant', 'plant', 'fish', 'fish', 'duck', 'duck'];
    // Two fish cover both plants, so the snail third in line would have nowhere to go.
    const q: Tile[] = ['fish', 'fish', 'snail', 'duck', 'plant', 'duck', 'plant', 'fish', 'bear', 'plant', 'duck', 'fish',
      'plant', 'duck', 'bear', 'plant', 'fish', 'duck', 'plant', 'duck', 'bear', 'fish', 'duck', 'bear'];
    expect(queueOk(q)).toBe(true);
    const r = repairQueue(base, q, () => 0);
    expect(r).not.toBeNull();
    expect(r!.indexOf('snail')).toBeGreaterThan(2);
    expect([...r!].sort()).toEqual([...q].sort());
    expect(winnable(base, r!)).toBe(true);
    expect(queueOk(r!)).toBe(true);
  });
  it('makes one-tile steps between columns the stairstep way', () => {
    const b: Board = [['plant'], ['plant'], ['plant'], ['plant'], ['plant'], ['plant']];
    expect(stairMove(b, 'fish', () => 0)).toBe(1); // a middle column makes two steps, an end column only one
    const b2: Board = [['plant', 'fish'], ['plant'], ['plant'], ['plant'], ['plant'], ['plant']];
    expect(stairMove(b2, 'fish', () => 0)).toBe(2); // three steps; column 1 would leave only one
  });
  it('scores 100 for a perfect level 1 round and levels up after two clears', () => {
    expect(QUEUE_LEN).toBe(24);
    expect(fcPoints({ level: 0, placed: 24, total: 24, end: 'cleared' })).toBe(100);
    expect(fcPoints({ level: 0, placed: 12, total: 24, end: 'no-food' })).toBe(25);
    expect(fcPoints({ level: 0, placed: 24, total: 24, end: 'cleared', mistakes: 2 })).toBe(50);
    expect(fcPoints({ level: 0, placed: 8, total: 24, end: 'mistakes', mistakes: 3 })).toBe(17);
    expect(fcPoints({ level: 0, placed: 22, total: 24, end: 'mistakes', mistakes: 3 })).toBe(46);
    expect(fcPoints({ level: 3, placed: 22, total: 24, end: 'mistakes', mistakes: 3 })).toBe(83);
    expect(fcPoints({ level: 2, placed: 24, total: 24, end: 'cleared', mistakes: 1 })).toBe(113);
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

describe('Unlimited Chain', () => {
  const B = (...cols: string[]): Board => cols.map((s) => [...s].map((ch) => ({ p: 'plant', f: 'fish', d: 'duck', b: 'bear', s: 'snail' } as Record<string, Tile>)[ch]));
  it('drops every full row but the top one', () => {
    expect(clearRows(B('pf', 'pf', 'pf', 'pf', 'pf', 'p')).gone).toBe(0);
    const r = clearRows(B('pfd', 'pfd', 'pf', 'pfp', 'pfd', 'pf'));
    expect(r.gone).toBe(1);
    expect(r.board[0]).toEqual(['fish', 'duck']);
    expect(clearRows(B('pfdp', 'pfdp', 'pfd', 'pfd', 'pfd', 'pfd')).gone).toBe(2);
  });
  it('shrinks the timer to a third between one and three rounds of tiles', () => {
    expect(unlimitedTileMs(1, 0)).toBe(10000);
    expect(unlimitedTileMs(1, 24)).toBe(10000);
    expect(unlimitedTileMs(1, 48)).toBe(6667);
    expect(unlimitedTileMs(1, 72)).toBe(3333);
    expect(unlimitedTileMs(1, 200)).toBe(3333);
    expect(unlimitedTileMs(0, 23)).toBeNull();
    expect(unlimitedTileMs(0, 24)).toBe(20000);
    expect(unlimitedTileMs(0, 72)).toBe(5000);
  });
  it('scores 50 per round of tiles, times the level', () => {
    expect(unlimitedPoints(0, 48)).toBe(100);
    expect(unlimitedPoints(3, 24)).toBe(90);
  });
  it('deals a plant when nothing fits anywhere', () => {
    // Every open column has a snail; the tops are bears that nothing here can eat beside.
    const b = B('fsbbbb', 'bbbbbb', 'bbbbbb', 'bbbbbb', 'bbbbbb', 'fsbbb');
    expect(anyFits(b)).toBe(false);
    expect(dealUnlimited(b, null, [], 3)).toBe('plant');
  });
  it('keeps a perfect simple player going for a long time', () => {
    const rand = seeded('endless');
    for (const level of [0, 2, 3]) {
      let b = startBoard(randomBase(rand));
      const q: Tile[] = [];
      let cur = dealUnlimited(b, null, q, level, rand);
      q.push(cur);
      let next = dealUnlimited(b, cur, q, level, rand);
      for (let n = 0; n < 300; n++) {
        const c = simpleMove(b, cur);
        expect(c).not.toBeNull();
        b = clearRows(b.map((col, i) => (i === c ? [...col, cur] : col))).board;
        expect(b.reduce((s, col) => s + col.filter((t) => t === 'snail').length, 0)).toBeLessThanOrEqual(FC_LEVELS[level].tiles.snail);
        cur = next; q.push(next);
        next = dealUnlimited(b, cur, q, level, rand);
      }
    }
  });
});
