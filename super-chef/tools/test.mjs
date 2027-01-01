import assert from 'node:assert/strict';
import * as S from '../js/sim.js';
import { MIN_MENU, RECIPES, STATIONS } from '../js/config.js';
const run = (s, secs) => { for (let i = 0; i < secs * 30 && s.phase === 'open'; i++) S.step(s); };
const put = (s, k, t = 0) => { const p = S.suggestSpot(s, k); return p ? S.buy(s, k, t, p.x, p.y, p.rot) : 'no space'; };
let s = S.newGame(5); s.cash = 9999;
// what can be bought when
for (const k of ['table2', 'plant', 'oven', 'fridge']) assert.match(put(s, k), /while open/);
assert.match(S.train(s, s.staff[0].id), /while open/); assert.match(S.upgrade(s, 1), /while open/);
const team = s.staff.length; assert.equal(S.hire(s, s.applicants[0].id), ''); assert.equal(s.cash, 9999, 'hiring is free up front'); assert.equal(s.staff.length, team + 1);
assert.equal(S.buyRecipe(s, 'pizza'), '');
S.openDay(s); assert.equal(s.stats.wages, s.staff.reduce((n, p) => n + S.wageOf(p), 0));
assert.match(S.hire(s, s.applicants[0].id), /while closed/); assert.match(S.letGo(s, s.staff[0].id), /while closed/); assert.match(S.upgradeBuilding(s), /while closed/); assert.match(S.buyRecipe(s, 'sushi'), /while closed/);
assert.equal(put(s, 'oven'), ''); assert.equal(S.upgrade(s, 1), ''); assert.equal(put(s, 'table4', 1), ''); assert.equal(put(s, 'table2', 2), '');
// equipment in use stays put, and changing the kitchen mid-service never strands an order
{ const c = S.newGame(9); c.cash = 1e5; S.buyRecipe(c, 'pizza'); S.hire(c, c.applicants.find(a => a.role === 'cook').id); let refused = 0, moved = 0, n = 0;
  for (let d = 0; d < 6; d++) { S.openDay(c); while (c.phase === 'open') { S.step(c); if (++n % 40 || c.phase !== 'open') continue; const own = c.items.filter(i => S.isStation(i.kind)), i = own[n / 40 % own.length], inUse = S.busy(c, i);
    if (n % 200 === 0 && own.length < 8) put(c, ['oven', 'stove', 'fridge', 'counter', 'sink'][n / 200 % 5]);
    const p = S.suggestSpot(c, i.kind, i.id), r = n % 120 ? p && S.moveItem(c, i.id, p.x, p.y, p.rot) : S.sellItem(c, i.id); if (inUse) { assert.ok(r); refused++; } else if (r === '') moved++;
    for (const k of c.tickets) assert.ok(c.t - k.since < 95, 'order stranded'); for (const q of c.staff) assert.ok(q.stuck < 1, 'staff stuck'); } }
  assert.ok(refused > 20 && moved > 20 && c.report.groups > 3); }
// storage is free both ways, keeps the item as it was, and never leaves an open restaurant without a kitchen
{ const c = S.newGame(3), id = k => c.items.find(i => i.kind === k)?.id, cash = c.cash, look = S.appeal(c), size = c.items.length;
  for (const k of ['fridge', 'stove', 'counter', 'sink', 'table1']) assert.equal(S.stash(c, id(k)), '');
  assert.match(S.cannotOpen(c), /fridge/); assert.match(S.sellStored(c, c.store[0].id), /at least one/);
  for (const i of [...c.store]) { const p = S.suggestSpot(c, i.kind); assert.equal(S.unstash(c, i.id, p.x, p.y, p.rot), ''); }
  assert.equal(c.store.length, 0); assert.equal(c.items.length, size); assert.equal(c.cash, cash); assert.equal(S.cannotOpen(c), '');
  S.openDay(c); assert.match(S.stash(c, id('fridge')), /while open/); c.cash = 5000; put(c, 'plant', 2); assert.ok(S.appeal(c) > look); S.stash(c, id('plant')); assert.equal(S.appeal(c), look);
  c.cash = -50; const pl = c.store[0]; assert.equal(pl.tier, 2); const p = S.suggestSpot(c, 'plant'); assert.equal(S.unstash(c, pl.id, p.x, p.y, p.rot), '', 'free even in debt');
  put(c, 'fridge'); run(c, 185); assert.ok(c.report.groups > 2); }
// fridges: full at opening for the full price, one meal a use, refilled only when empty, and billed at closing
{ const c = S.newGame(12); c.cash = 5000; c.rep = 3.5; const F = STATIONS.fridge, f = c.items.find(i => i.kind === 'fridge'); f.stock = 7; S.hire(c, c.applicants.find(a => a.role === 'waiter').id); S.openDay(c);
  assert.equal(f.stock, F.meals[0]); assert.equal(c.stats.ingredients, F.fill[0]); const cash = c.cash; put(c, 'table4'); const paid = cash - c.cash; let last = f.stock, used = 0, before = 0;
  while (c.phase === 'open') { before = c.stats.ingredients; const n = c.stats.restocks; S.step(c); if (c.phase !== 'open') break; if (f.stock > last) { assert.equal(last, 0); assert.equal(f.stock, F.meals[0]); assert.equal(c.stats.restocks, n + 1); assert.equal(c.stats.ingredients, before + F.fill[0]); } else used += last - f.stock; assert.ok(f.stock >= 0); last = f.stock; }
  assert.ok(c.report.restocks >= 1 && used > F.meals[0]); assert.equal(c.report.ingredients, F.fill[0] * (1 + c.report.restocks)); assert.equal(c.cash, cash - paid + c.report.sales + c.report.tips - c.report.due); }
// recipes: twice as many, three to start, and never fewer than three cookable ones switched on
{ const c = S.newGame(2), all = Object.entries(RECIPES), rate = r => r.price / secs(r), secs = r => r.steps.reduce((n, x) => n + x[1], 0), free = all.filter(([, r]) => !r.cost).map(x => x[1]), paid = all.filter(([, r]) => r.cost).map(x => x[1]);
  assert.equal(all.length, 10); assert.equal(free.length, 3); assert.equal(MIN_MENU, 3);
  for (const r of paid) { assert.ok(Math.min(secs(r)) > Math.max(...free.map(secs))); assert.ok(rate(r) > Math.max(...free.map(rate))); } for (const [, r] of all) { assert.equal(r.steps[0][0], 'fridge'); assert.ok(r.steps.filter(x => STATIONS[x[0]].alone).length <= 1); }
  c.cash = 5000; assert.match(S.toggleRecipe(c, 'salad'), /at least 3/); S.buyRecipe(c, 'pizza'); assert.match(S.toggleRecipe(c, 'salad'), /at least 3/, 'no oven yet, so pizza does not count');
  S.buyRecipe(c, 'tacos'); assert.equal(S.toggleRecipe(c, 'salad'), ''); assert.ok(!S.menu(c).includes('salad')); S.openDay(c); assert.match(S.toggleRecipe(c, 'salad'), /while closed/);
  while (c.phase === 'open') { S.step(c); for (const k of c.tickets) assert.notEqual(k.r, 'salad'); } assert.equal(S.toggleRecipe(c, 'salad'), ''); assert.ok(S.menu(c).includes('salad')); }
// tables need a gap, diagonals included, unless both are single tables
{ const c = S.newGame(4); c.items = c.items.filter(i => !S.isTable(i.kind)); c.grid++; c.cash = 9999; S.openDay(c);
  assert.equal(S.buy(c, 'table1', 0, 2, 6, false), ''); assert.equal(S.buy(c, 'table1', 0, 3, 7, false), ''); assert.equal(S.buy(c, 'table1', 0, 3, 6, false), '');
  for (const [k, x, y] of [['table2', 4, 6], ['table2', 4, 8], ['table4', 0, 7], ['table4', 1, 8]]) assert.match(S.buy(c, k, 0, x, y, false), /single tables/, k + x + y);
  assert.equal(S.buy(c, 'table2', 0, 5, 6, false), ''); assert.match(S.buy(c, 'table2', 0, 7, 7, false), /gap/); assert.match(S.buy(c, 'table1', 0, 7, 7, false), /single/); assert.equal(S.buy(c, 'plant', 0, 7, 6, false), '', 'decorations may touch');
  const t = c.items.find(i => i.kind === 'table2'); assert.equal(S.moveItem(c, t.id, 5, 7, false), '', 'a table may move next to where it was'); }
// three serving bars with two one-tile walkways, in every building
{ const c = S.newGame(4); c.cash = 1e5; for (let l = 0; l < 3; l++) { const w = S.bld(c).w, b = S.bars(c); assert.equal(b.length, 3); assert.equal(b.reduce((n, x) => n + x[1], 0), w - 2); assert.ok(b.every(x => x[1] >= 2)); assert.equal(b[1][0] - b[0][1], 1); assert.equal(b[0][1], b[2][1]); S.upgradeBuilding(c); } }
// a saved game carries on exactly the same
run(s, 40); const copy = JSON.parse(JSON.stringify(s)); run(s, 60); run(copy, 60); assert.deepEqual(JSON.parse(JSON.stringify(copy)), JSON.parse(JSON.stringify(s)));
// rules that must hold every moment, over many busy days
let washed = 0, full = 0, singles4 = [0, 0], length = 0, away = 0, oldest = 0;
for (let seed = 1; seed <= 12; seed++) for (const host of [false, true]) {
  s = S.newGame(seed); s.cash = 1e5; S.upgradeBuilding(s); S.buyRecipe(s, 'pizza'); S.buyRecipe(s, 'sushi'); s.rep = 4;
  for (const r of ['cook', 'waiter', 'waiter']) S.hire(s, s.applicants.find(a => a.role === r).id);
  S.openDay(s); put(s, 'oven');
  for (const k of ['table4', 'table4', 'table2', 'table2', 'table1', 'plant', 'music']) put(s, k, 1);
  if (host) S.setHost(s, s.staff.find(p => p.role === 'waiter').id, true);
  let prev = {}; const bar = S.bars(s).flatMap(([x, n]) => Array.from({ length: n }, (_, i) => x + i)), seen = new Set(), led = new Set();
  while (s.phase === 'open') {
    S.step(s); length = Math.max(length, s.t);
    if (s.phase !== 'open') break;
    const using = s.staff.filter(p => p.role === 'cook' && p.job?.sid).map(p => p.job.sid); assert.equal(new Set(using).size, using.length, 'one cook per station');
    for (const i of s.items) if (i.cook) { assert.ok(STATIONS[i.kind].alone); away += !s.staff.some(p => p.role === 'cook' && Math.abs(p.x - i.x) + Math.abs(p.y - i.y) < 2); }
    for (const p of s.staff) if (p.job?.ph === 'work') assert.ok(['fridge', 'counter', 'stove', 'oven'].includes(s.items.find(i => i.id === p.job.sid).kind));
    for (const k of s.tickets) if (k.st === 'pass') assert.ok(bar.includes(k.px), 'plates only go on a bar');
    for (const k of s.tickets) if (k.st === 'wait' || k.st === 'done') oldest = Math.max(oldest, s.t - k.since);
    for (const i of s.items) if (i.kind === 'sink') { assert.ok(i.dirty >= 0 && i.dirty + i.due <= STATIONS.sink.room[i.tier]); if (i.dirty < prev.d) washed++; prev.d = i.dirty; if (i.dirty > 5) full++; }
    const tabs = s.groups.filter(g => g.st !== 'leave' && g.tid).map(g => g.tid); assert.equal(new Set(tabs).size, tabs.length, 'one group per table');
    for (const p of s.staff) if (p.job?.t === 'escort' && p.job.ph === 1) led.add(p.job.gid);
    for (const g of s.groups) if (host && g.st === 'think' && s.t > 5) assert.ok(led.has(g.id), 'every group is walked in');
    for (const g of s.groups) if (g.st === 'toTable' && !seen.has(g.id)) { seen.add(g.id); const t = s.items.find(i => i.id === g.tid); assert.equal(t.dirt, 0); assert.ok(S.spec(t.kind).seats >= g.mem.length); if (g.mem.length === 1 && t.kind === 'table4') singles4[+host]++; }
  }
}
console.log('all checks passed', { dayLength: length.toFixed(1), dishesWashed: washed, secondsFoodCookedAlone: Math.round(away / 30), longestOrderWait: Math.round(oldest), soloDinersAt4Tops: { noMaitreD: singles4[0], maitreD: singles4[1] } });
