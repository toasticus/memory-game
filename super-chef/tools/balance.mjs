// Plays many games with a bot that simply follows the end-of-day advice.
import * as S from '../js/sim.js';
import { BUILDINGS, RECIPES, STAFF } from '../js/config.js';
const runs = +process.argv[2] || 30, days = +process.argv[3] || 30, verbose = process.argv[4], passive = process.argv[5] === 'passive';
const rows = Array.from({ length: days }, () => ({ n: 0, groups: 0, arr: 0, lost: 0, profit: 0, cash: 0, rep: 0, w: 0, c: 0, lvl: 0, neg: 0, big: 0, why: {} }));
const place = (s, kind, tier = 0) => { const p = S.suggestSpot(s, kind); return p ? S.buy(s, kind, tier, p.x, p.y, p.rot) : 'no space'; };
for (let r = 0; r < runs; r++) {
  const s = S.newGame(1000 + r * 77); let why = 'none';
  for (let d = 0; d < days; d++) {
    if (!passive) { // closed: hire, recipes, building
      if (['waiter', 'sink'].includes(why)) S.hire(s, s.applicants.find(a => a.role === 'waiter').id);
      if (why === 'cook') S.hire(s, s.applicants.find(a => a.role === 'cook').id);
      const n = role => s.staff.filter(p => p.role === role).length, keep = 60;
      if (s.cash > (BUILDINGS[s.level + 1]?.cost ?? 1e9) + keep) S.upgradeBuilding(s);
      const next = Object.keys(RECIPES).find(k => !s.recipes.includes(k)); if (next && s.cash > RECIPES[next].cost + 180) S.buyRecipe(s, next);
    }
    S.openDay(s); let acted = false, steps = 0;
    while (s.phase === 'open') {
      S.step(s);
      if (++steps % 150 === 0 && !passive) {
        const save = s.cash - S.dueAtClose(s) * 0.5;
        if (!acted && steps < 1200) {
          if (['fridge', 'counter', 'stove', 'oven'].includes(why)) { place(s, why); acted = true; }
          if (why === 'sink') { S.upgrade(s, s.items.find(i => i.kind === 'sink').id); acted = true; }
          if (why === 'stock') { const f = s.items.find(i => i.kind === 'fridge' && i.tier < 2); if (!f || S.upgrade(s, f.id)) place(s, 'fridge'); acted = true; }
          if (why === 'host' && save > 150) { S.train(s, s.staff.find(p => p.role === 'host').id); acted = true; }
          if (s.recipes.includes('pizza') && !s.items.some(i => i.kind === 'oven')) place(s, 'oven');
          for (const i of s.items) if ((s.level === 2 || d % 9 > 5) && S.isStation(i.kind) && i.tier < 2 && s.cash > S.upgradeCost(i) + 150 + 250 * s.level) { S.upgrade(s, i.id); break; }
          if ((why === 'table' || why === 'big') && save > 60) { for (let i = 0; i <= s.level; i++) place(s, why === 'big' ? 'table4' : 'table2'); acted = true; }
          if (why === 'none' && save > 90 && (d % 2 || s.level === 2) && s.cash < (BUILDINGS[s.level + 1]?.cost ?? 1e9) * 0.4) { place(s, ['plant', 'light', 'art', 'music'][d % 4], Math.min(2, s.level)); acted = true; }
        }
        if (steps % 900 === 0 && save > 300 + 100 * s.level) { const p = [...s.staff].sort((a, b) => a.level - b.level)[0]; if (p.level < 4) S.train(s, p.id); }
        if (s.staff.filter(p => p.role !== 'cook').length >= 4 && !s.staff.some(p => p.role === 'host')) S.setHost(s, s.staff.find(p => p.role === 'waiter').id, true);
      }
      if (s.staff.some(p => p.stuck > 1) || s.groups.some(g => g.mem.some(m => m.stuck > 1))) { const b = S.bld(s); const g = s.groups.find(g => g.mem.some(m => m.stuck > 1)); console.log(JSON.stringify({ g, st: s.staff.filter(p => p.stuck > 1), items: s.items.map(i => [i.id, i.kind, i.x, i.y, i.w, i.h].join()), b })); process.exit(1); }
    }
    const q = s.report, o = rows[d]; why = q.why; JSON.parse(JSON.stringify(s));
    o.n++; o.groups += q.groups; o.arr += q.arrived; o.lost += q.lost.line + q.lost.table + q.lost.full; o.big += q.lost.big; o.profit += q.profit; o.cash += q.cash; o.rep += q.rep;
    o.w += s.staff.filter(p => p.role !== 'cook').length; o.c += s.staff.filter(p => p.role === 'cook').length; o.lvl += s.level + 1; o.neg += q.cash < 0; o.why[why] = (o.why[why] || 0) + 1;
  }
}
console.log('day arrived served lost big profit cash rep waiters cooks bldg debt% why');
rows.forEach((o, i) => { const a = k => (o[k] / o.n).toFixed(1); if (verbose || i < 10 || i % 5 === 4) console.log(i + 1, a('arr'), a('groups'), a('lost'), a('big'), a('profit'), a('cash'), a('rep'), a('w'), a('c'), a('lvl'), Math.round(o.neg / o.n * 100), JSON.stringify(o.why)); });
