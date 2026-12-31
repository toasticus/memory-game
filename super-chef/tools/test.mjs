import assert from 'node:assert/strict';
import * as S from '../js/sim.js';
import { STATIONS } from '../js/config.js';
const run = (s, secs) => { for (let i = 0; i < secs * 30 && s.phase === 'open'; i++) S.step(s); };
const put = (s, k, t = 0) => { const p = S.suggestSpot(s, k); return S.buy(s, k, t, p.x, p.y, p.rot); };
let s = S.newGame(5); s.cash = 9999;
// what can be bought when
assert.match(put(s, 'table2'), /while open/); assert.match(put(s, 'plant'), /while open/); assert.match(S.hire(s, s.applicants[0].id), /while open/); assert.match(S.train(s, s.staff[0].id), /while open/);
assert.equal(put(s, 'oven'), ''); assert.equal(S.buyRecipe(s, 'pizza'), '');
S.openDay(s);
assert.match(put(s, 'fridge'), /while closed/); assert.match(S.upgradeBuilding(s), /while closed/); assert.match(S.buyRecipe(s, 'sushi'), /while closed/); assert.match(S.upgrade(s, 1), /while closed/);
let cash = s.cash; assert.equal(S.hire(s, s.applicants[0].id), ''); assert.equal(s.cash, cash, 'hiring is free up front');
assert.equal(put(s, 'table4', 1), ''); assert.equal(put(s, 'table2', 2), '');
// a saved game carries on exactly the same
run(s, 40); const copy = JSON.parse(JSON.stringify(s)); run(s, 60); run(copy, 60); assert.deepEqual(JSON.parse(JSON.stringify(copy)), JSON.parse(JSON.stringify(s)));
// rules that must hold every moment, over many busy days
let washed = 0, full = 0, singles4 = [0, 0], length = 0, away = 0, oldest = 0;
for (let seed = 1; seed <= 12; seed++) for (const host of [false, true]) {
  s = S.newGame(seed); s.cash = 1e5; S.upgradeBuilding(s); put(s, 'oven'); S.buyRecipe(s, 'pizza'); S.buyRecipe(s, 'sushi'); s.rep = 4; S.openDay(s);
  for (const k of ['table4', 'table4', 'table2', 'table2', 'table1', 'plant', 'music']) put(s, k, 1);
  for (const r of ['cook', 'waiter', 'waiter']) S.hire(s, s.applicants.find(a => a.role === r).id);
  if (host) S.setHost(s, s.staff.find(p => p.role === 'waiter').id, true);
  let prev = {}; const seen = new Set();
  while (s.phase === 'open') {
    S.step(s); length = Math.max(length, s.t);
    if (s.phase !== 'open') break;
    const using = s.staff.filter(p => p.job?.t === 'cook' && p.job.sid).map(p => p.job.sid); assert.equal(new Set(using).size, using.length, 'one cook per station');
    for (const i of s.items) if (i.cook) { assert.ok(STATIONS[i.kind].alone); away += !s.staff.some(p => p.role === 'cook' && Math.abs(p.x - i.x) + Math.abs(p.y - i.y) < 2); }
    for (const p of s.staff) if (p.job?.ph === 'work') assert.ok(['fridge', 'counter', 'stove', 'oven'].includes(s.items.find(i => i.id === p.job.sid).kind));
    for (const k of s.tickets) if (k.st === 'wait' || k.st === 'done') oldest = Math.max(oldest, s.t - k.since);
    for (const i of s.items) if (i.kind === 'sink') { assert.ok(i.dirty >= 0 && i.dirty + i.due <= STATIONS.sink.room[i.tier]); if (i.dirty < prev.d) washed++; prev.d = i.dirty; if (i.dirty > 5) full++; }
    const tabs = s.groups.filter(g => g.st !== 'leave' && g.tid).map(g => g.tid); assert.equal(new Set(tabs).size, tabs.length, 'one group per table');
    for (const g of s.groups) if (g.st === 'toTable' && !seen.has(g.id)) { seen.add(g.id); const t = s.items.find(i => i.id === g.tid); assert.equal(t.dirt, 0); assert.ok(S.spec(t.kind).seats >= g.mem.length); if (g.mem.length === 1 && t.kind === 'table4') singles4[+host]++; }
  }
}
console.log('all checks passed', { dayLength: length.toFixed(1), dishesWashed: washed, secondsFoodCookedAlone: Math.round(away / 30), longestOrderWait: Math.round(oldest), soloDinersAt4Tops: { noMaitreD: singles4[0], maitreD: singles4[1] } });
