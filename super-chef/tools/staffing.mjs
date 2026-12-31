// How many people does a busy restaurant need? Same room and demand, different teams.
import * as S from '../js/sim.js';
export function trial(level, rep, cooks, waiters, train, runs = 12, host = false) {
  let groups = 0, arr = 0, lost = 0, rp = 0; const why = {};
  for (let r = 0; r < runs; r++) {
    const s = S.newGame(500 + r * 31); s.cash = 1e6; const put = (k, t, n) => { for (let i = 0; i < n; i++) { const p = S.suggestSpot(s, k); if (p) S.buy(s, k, t, p.x, p.y, p.rot); } };
    for (let i = 0; i < level; i++) S.upgradeBuilding(s);
    S.buyRecipe(s, 'pizza'); if (level) S.buyRecipe(s, 'sushi');
    while (s.staff.filter(p => p.role === 'cook').length < cooks) S.hire(s, s.applicants.find(a => a.role === 'cook').id);
    while (s.staff.filter(p => p.role !== 'cook').length < waiters) S.hire(s, s.applicants.find(a => a.role === 'waiter').id);
    s.rep = rep; S.openDay(s);
    put('stove', 1, level); put('counter', 1, level); put('oven', 1, level); put('oven', 1, level ? 0 : 1); put('fridge', 1, Math.max(0, level - 1)); put('table4', 1, 1 + level * 2); put('table2', 1, level * 4); put('plant', 2, level); put('art', 1, level); put('music', 1, level);
    s.staff.forEach(p => { p.level = train; }); if (host) S.setHost(s, s.staff.find(p => p.role === 'waiter').id, true);
    s.rep = rep; while (s.phase === 'open') S.step(s); // demand for the day was set at opening
    S.openDay(s); while (s.phase === 'open') S.step(s); // second day, with the full layout's appeal
    const q = s.report; groups += q.groups; arr += q.arrived; lost += q.lost.table + q.lost.line + q.lost.full; rp += q.rep - q.repStart; why[q.why] = (why[q.why] || 0) + 1;
  }
  return `${cooks}c ${waiters}w L${train}: ${(arr / runs).toFixed(1)} arrive, ${(groups / runs).toFixed(1)} served, ${(lost / runs).toFixed(1)} lost, rep ${(rp / runs).toFixed(2)} ${JSON.stringify(why)}`;
}
for (const [c, w] of [[1, 1], [1, 2], [2, 1]]) console.log('early', trial(0, 2.2, c, w, 1));
for (const [c, w] of [[1, 2], [2, 2], [2, 3]]) console.log('mid  ', trial(1, 3.2, c, w, 2));
for (const [c, w] of [[2, 5], [3, 4], [3, 5], [3, 6], [4, 5], [4, 6]]) console.log('late ', trial(2, 4.3, c, w, 3));
