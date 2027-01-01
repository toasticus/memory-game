// Screen, shops, input, sound and saving.
import { BUILDINGS, DAY, DECOR, MIN_MENU, RECIPES, STAFF, STATIONS, TABLES, TIER } from './config.js';
import * as S from './sim.js';
import { makeView } from './view.js';

const $ = id => document.getElementById(id), KEY = 'super-chef-mockup-1', money = n => (n < 0 ? '-$' : '$') + Math.abs(Math.round(n)).toLocaleString('en-US');
const view = makeView($('floor'));
let s, sheet = null, tier = 0, place = null, paused = true, down = false, sound = true;
// Game speed. 1 is a three-minute day. A fast-forward button only has to change this number.
const clock = { speed: 1 };

// ---------- saving ----------
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {} };
function load() { try { const d = JSON.parse(localStorage.getItem(KEY)); return S.migrate(d); } catch { return null; } }

// ---------- sound ----------
let ac = null;
function beep(notes, type = 'triangle', vol = 0.07) {
  if (!sound || !ac) return;
  notes.forEach(([f, at, len]) => { const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + at; o.type = type; o.frequency.value = f; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len); });
}
addEventListener('pointerdown', () => { try { ac ??= new AudioContext(); if (ac.state === 'suspended') ac.resume(); } catch {} });
const SFX = { restock: () => beep([[330, 0, 0.1], [440, 0.08, 0.14]]), pay: () => beep([[880, 0, 0.12], [1320, 0.07, 0.25]]), ready: () => beep([[1568, 0, 0.3]], 'sine', 0.05), lost: () => beep([[260, 0, 0.18], [180, 0.14, 0.3]], 'sawtooth', 0.04), buy: () => beep([[520, 0, 0.08], [700, 0.06, 0.12]]), hire: () => beep([[520, 0, 0.1], [660, 0.09, 0.1], [880, 0.18, 0.2]]), trained: () => beep([[660, 0, 0.1], [880, 0.1, 0.1], [1100, 0.2, 0.3]]), build: () => beep([[330, 0, 0.15], [440, 0.12, 0.15], [660, 0.24, 0.4]]), closed: () => beep([[784, 0, 0.3], [587, 0.25, 0.5]], 'sine') };

let toastAt = 0;
function toast(text) { $('toast').textContent = text; $('toast').style.opacity = 1; toastAt = performance.now(); }
const act = why => { if (why) toast(why); refresh(); return !why; };

// ---------- shops ----------
const dots = n => '●'.repeat(n) + '○'.repeat(STAFF.maxLevel - n), role = r => ({ cook: 'Cook', waiter: 'Waiter', host: 'Maitre D' })[r], face = r => r === 'cook' ? '🧑‍🍳' : '🤵';
const btn = (a, text, off, cls = 'go') => `<button class="${cls}${off ? ' off' : ''}" data-a="${a}">${text}</button>`;
const head = (title, note) => `<header><h2>${title}</h2><button class="x" data-a="shut" aria-label="Close">✕</button></header>${note ? `<p>${note}</p>` : ''}`;
const poor = cost => s.cash < 0 || s.cash < cost;
const tiers = () => `<div class="tiers">${TIER.map((t, i) => `<button data-a="tier ${i}" class="${i === tier ? 'on' : ''}">${t}</button>`).join('')}</div>`;
const pct = q => Math.round(q * 100) + '%';
function effect(kind, t) {
  if (kind === 'sink') return `Holds ${STATIONS.sink.room[t]} dishes, ${STATIONS.sink.wash[t]}s to wash each`;
  if (kind === 'fridge') return `Food quality ${pct(STATIONS.fridge.q[t])} · holds ${STATIONS.fridge.meals[t]} meals, ${money(STATIONS.fridge.fill[t])} to fill`;
  if (S.isStation(kind)) return `Food quality ${pct(STATIONS[kind].q[t])}`;
  const a = S.spec(kind).appeal[t]; return a ? `+${a} appeal` : 'No appeal';
}
const icon = { fridge: '🧊', counter: '🔪', stove: '🍳', oven: '🔥', sink: '🧼', table1: '🪑', table2: '🪑', table4: '🪑' };
const shop = (list, title, note) => head(title, note) + tiers() + Object.entries(list).map(([k, c]) => {
  const have = s.items.filter(i => i.kind === k).length, kept = s.store.filter(i => i.kind === k).length;
  return `<div class="row"><i>${c.icon ? c.icon[tier] : icon[k]}</i><div><b>${c.name}</b><small>${effect(k, tier)}${have ? ` · ${have} on the floor` : ''}${kept ? ` · ${kept} in storage` : ''}</small></div>${btn(`place ${k}`, money(c.cost[tier]), poor(c.cost[tier]))}</div>`;
}).join('');

const SHEETS = {
  hire: () => head('Hire staff', "Nothing to pay now. New staff start when you next open, and wages come out at closing.") + s.applicants.map(a =>
    `<div class="row"><i>${face(a.role)}</i><div><b>${a.name}, ${role(a.role).toLowerCase()}</b><small>Training ${dots(a.level)} · ${money(S.wageOf(a))} a day</small></div>${btn(`hire ${a.id}`, 'Hire')}</div>`).join('') +
    `<h2 style="margin:16px 0 8px">Your team</h2><p>Wages are ${money(s.staff.reduce((n, p) => n + S.wageOf(p), 0))} a day.</p>` + s.staff.map(p =>
    `<div class="row"><i>${face(p.role)}</i><div><b>${p.name}, ${role(p.role).toLowerCase()}</b><small>Training ${dots(p.level)} · ${money(S.wageOf(p))} a day</small></div>${btn(`fire ${p.id}`, 'Let go', false, '')}</div>`).join(''),
  team: () => head('Your team', `Training takes someone off the floor for ${STAFF.trainTime} seconds. Each level makes them 15% quicker at tasks and 3% quicker on foot. A Maitre D walks each group to the smallest open table that fits.`) + s.staff.map(p => {
    const c = S.trainCost(p), learning = p.train || p.wantTrain;
    return `<div class="row"><i>${face(p.role)}</i><div><b>${p.name}, ${role(p.role).toLowerCase()}</b><small>Training ${dots(p.level)} · ${money(S.wageOf(p))} a day</small></div><span></span><div class="acts">${learning ? '<small>In training…</small>' : c === null ? '<small>Fully trained</small>' : btn(`train ${p.id}`, `Train ${money(c)}`, poor(c))}${p.role === 'cook' ? '' : btn(`host ${p.id} ${p.role === 'host' ? 0 : 1}`, p.role === 'host' ? 'Back to waiter' : 'Make Maitre D', false, '')}</div></div>`;
  }).join(''),
  tables: () => shop(TABLES, 'Tables', 'One group per table. Leave a gap around each one, except that single tables can touch each other. Nicer tables add appeal, which brings more groups and keeps them patient.'),
  decor: () => shop(DECOR, 'Decorations', `Appeal is ${S.appeal(s)}. Higher appeal brings more groups tomorrow.`),
  kitchen: () => shop(STATIONS, 'Kitchen equipment', 'Food on a stove or oven cooks by itself, so cooks can step away. The fridge and countertop need a cook the whole time. Every fridge on the floor is filled when you open, and a cook refills it when it runs out. Tap something you own to upgrade it.'),
  recipes: () => head('Menu', `Guests order at random from whatever is on. Slower meals earn more, but guests wait longer. Keep at least ${MIN_MENU} on.`) + Object.entries(RECIPES).map(([k, r]) => {
    const own = s.recipes.includes(k), miss = S.missingFor(s, k), steps = r.steps.map(([st, t]) => `${STATIONS[st].name} ${t}s`).join(' → '), on = S.isOn(s, k), secs = r.steps.reduce((n, x) => n + x[1], 0);
    return `<div class="row"><i>${r.icon}</i><div><b>${r.name}, ${money(r.price)}</b><small>${secs}s to make: ${steps}</small>${miss.length ? `<small>Needs ${miss.map(m => STATIONS[m].name.toLowerCase()).join(', ')}, sold while open</small>` : ''}</div>${own ? btn(`toggle ${k}`, on ? 'On' : 'Off', false, on ? 'on' : '') : btn(`recipe ${k}`, money(r.cost), poor(r.cost))}</div>`;
  }).join(''),
  building: () => head('Building', 'More space, and a busier street. Your layout moves with you.') + BUILDINGS.map((b, i) =>
    `<div class="row"><i>${['🏠', '🏬', '🏛️'][i]}</i><div><b>${b.name}</b><small>${b.w} by ${b.h - b.k - 1} dining tiles · rent ${money(b.rent)} a day</small></div>${i === s.level ? '<small>You are here</small>' : i < s.level ? '<small>Outgrown</small>' : i === s.level + 1 ? btn('build', money(b.cost), poor(b.cost)) : '<small>Later</small>'}</div>`).join(''),
  store: () => {
    const piles = {}; for (const i of s.store) (piles[i.kind + i.tier] ??= []).push(i);
    return head('Storage', s.store.length ? 'Placing something is free, open or closed. Stored items add no appeal.' : 'Nothing here yet. Tap a table, decoration or piece of equipment on the floor, then choose Store.') + Object.values(piles).map(([i, ...more]) =>
      `<div class="row"><i>${DECOR[i.kind]?.icon[i.tier] || icon[i.kind]}</i><div><b>${TIER[i.tier]} ${S.spec(i.kind).name.toLowerCase()}</b><small>${more.length ? `${more.length + 1} stored · ` : ''}${effect(i.kind, i.tier)}</small></div><span class="pair">${btn(`fetch ${i.id}`, 'Place')}${btn(`scrap ${i.id}`, `Sell ${money(S.refundOf(i))}`, false, '')}</span></div>`).join('');
  },
  item: () => {
    const it = s.items.find(i => i.id === sheet.id); if (!it) return '';
    const c = S.upgradeCost(it), now = s.phase === 'open', use = S.busy(s, it);
    return head(`${TIER[it.tier]} ${S.spec(it.kind).name.toLowerCase()}`, effect(it.kind, it.tier)) +
      (c === null ? '<p>This is the best version.</p>' : `<div class="row"><i>⬆️</i><div><b>Upgrade to ${TIER[it.tier + 1]}</b><small>${effect(it.kind, it.tier + 1)}${now ? '' : ` · only while open`}</small></div>${btn(`up ${it.id}`, money(c), !now || poor(c))}</div>`) +
      `<div class="tiers" style="margin:10px 0 0">${btn(`move ${it.id}`, 'Move', use, '')}${btn(`stash ${it.id}`, 'Store', use, '')}${btn(`sell ${it.id}`, `Sell ${money(S.refundOf(it))}`, use, '')}</div>${use ? `<p style="margin-top:8px">${use}. You can move, store or sell it once it's free.</p>` : ''}`;
  },
};

// ---------- drawing the interface ----------
let lastSheet = '', lastNav = '';
function setHTML(el, html) { if (el.innerHTML !== html) el.innerHTML = html; }
const put = (id, text) => { if ($(id).textContent !== text) $(id).textContent = text; };
function refresh() {
  put('cash', money(s.cash)); put('rep', s.rep.toFixed(1) + ' ★'); put('day', `Day ${s.day}`);
  put('due', s.phase === 'open' ? `${money(S.dueAtClose(s))} due at closing` : s.cash < 0 ? 'In debt' : BUILDINGS[s.level].name);
  $('fill').style.width = (s.phase === 'open' ? s.t / DAY.length * 100 : 0) + '%';
  const left = Math.ceil(DAY.length - s.t); put('left', s.phase === 'open' ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')} left` : 'Closed');
  if (down) return; // never swap a button out from under a finger
  const h = sheet && !place ? SHEETS[sheet.k]() : ''; if (h !== lastSheet) { const y = $('sheet').scrollTop; $('sheet').innerHTML = lastSheet = h; $('sheet').hidden = !h; $('sheet').scrollTop = y; }
  const tab = (k, i, t) => `<button data-a="open ${k}"><span>${i}</span>${t}</button>`;
  const storage = tab('store', '📦' + (s.store.length ? `<em>${s.store.length}</em>` : ''), 'Storage');
  let n;
  if (place) {
    const own = place.moveId || place.storeId, c = own ? 0 : S.priceOf(place.kind, place.tier), bad = S.canPlace(s, place.kind, place.x, place.y, place.rot, place.moveId || 0) || (!own && poor(c) ? 'Not enough cash' : '');
    n = `<div><b>${S.spec(place.kind).name}${c ? ' · ' + money(c) : ''}</b>${bad || 'Tap or drag to choose a spot'}</div>${place.kind === 'table2' ? '<button data-a="turn">Turn</button>' : ''}<button data-a="cancel">${place.bought ? 'Done' : 'Cancel'}</button><button class="go${bad ? ' off' : ''}" data-a="put">${place.moveId ? 'Move' : 'Place'}</button>`;
  } else n = s.phase === 'open' ? tab('kitchen', '🍳', 'Kitchen') + tab('team', '📖', 'Team') + tab('tables', '🪑', 'Tables') + tab('decor', '🪴', 'Decor') + storage
    : tab('hire', '🧑‍🍳', 'Hire') + tab('recipes', '🍽️', 'Menu') + tab('building', '🏠', 'Building') + storage + `<button class="go" data-a="day">Open<br>day ${s.day}</button>`;
  if (n !== lastNav) $('nav').innerHTML = lastNav = n;
}
function card(html) { $('card').firstElementChild.innerHTML = html; $('card').hidden = !html; if (html) $('card').firstElementChild.scrollTop = 0; }

function report() {
  const r = s.report, [t, tip] = S.ADVICE[r.why], l = r.lost, lost = [[l.big, 'no table big enough'], [l.table, 'gave up at the table'], [l.line, 'gave up in line'], [l.full, 'line was full'], [r.arrived - r.groups - l.big - l.table - l.line - l.full, 'not served by closing']].filter(x => x[0] > 0);
  card(`<h2>Day ${r.day} is done</h2><dl><dt>Groups served</dt><dd>${r.groups} of ${r.arrived}</dd>${lost.map(([n, w]) => `<dt>Lost: ${w}</dt><dd>${n}</dd>`).join('')}<dt>Meals</dt><dd>${money(r.sales)}</dd><dt>Tips</dt><dd>${money(r.tips)}</dd><dt>Food supplies${r.restocks ? `, ${r.restocks} refill${r.restocks > 1 ? 's' : ''}` : ''}</dt><dd>${money(-r.ingredients)}</dd><dt>Wages</dt><dd>${money(-r.wages)}</dd><dt>Rent</dt><dd>${money(-r.rent)}</dd><dt class="sum">Profit</dt><dd class="sum">${money(r.profit)}</dd>${r.spent ? `<dt>Spent during the day</dt><dd>${money(-r.spent)}</dd>` : ''}<dt>Reputation</dt><dd>${r.repStart.toFixed(1)} → ${r.rep.toFixed(1)} ★</dd></dl>
  <div class="tip"><b>${t}</b>${tip}</div>${r.cash < 0 ? `<p>You owe ${money(-r.cash)}. You can still hire, but you can't buy anything until it's paid off.</p>` : ''}<button class="go" data-a="shutcard">Plan tomorrow</button>`);
}
function intro(fresh) {
  paused = true;
  card(`<h1>Super Chef</h1><div class="scene" aria-hidden="true">🥷🍕🧑‍🚀🍔🧑‍🌾</div>${s.notice ? `<div class="tip">${s.notice}</div>` : ''}<p>You own the restaurant. Your staff do the cooking and serving.</p><ul><li><b>Open:</b> a day lasts three minutes. Train staff, and buy equipment, tables and decorations.</li><li><b>Closed:</b> take your time. Hire staff, plan the menu, and buy recipes and a bigger building.</li><li>Tap anything on the floor to upgrade, move, store or sell it.</li></ul><button class="go" data-a="start">${fresh ? 'Start' : s.phase === 'open' ? `Continue day ${s.day}` : 'Continue'}</button>${fresh ? '' : `<div class="duo"><button data-a="reset">Start over</button><button data-a="sound">Sound: ${sound ? 'on' : 'off'}</button></div>`}`);
}

// ---------- input ----------
function startPlace(kind, t, moveId, storeId) {
  const it = moveId && s.items.find(i => i.id === moveId), at = it ? { x: it.x, y: it.y, rot: it.rot } : S.suggestSpot(s, kind) || { x: 0, y: 0, rot: false };
  place = { kind, tier: t, moveId, storeId, ...at }; size(); sheet = null; $('toast').style.opacity = 0;
}
function size() { const c = S.spec(place.kind), w = c.w || 1, h = c.h || 1; place.w = place.rot ? h : w; place.h = place.rot ? w : h; }
let sureReset = 0;
const ACTIONS = {
  open: k => { sheet = sheet?.k === k ? null : { k }; },
  shut: () => { sheet = null; }, tier: t => { tier = +t; },
  hire: id => act(S.hire(s, +id)) && toast('Hired. They start when you open'), fire: id => act(S.letGo(s, +id)),
  train: id => act(S.train(s, +id)), host: (id, on) => act(S.setHost(s, +id, on === '1')),
  place: k => { const c = S.priceOf(k, tier); if (poor(c)) return toast(s.cash < 0 ? 'Pay off your debt first' : 'Not enough cash'); startPlace(k, tier, 0); },
  recipe: k => act(S.buyRecipe(s, k)), toggle: k => act(S.toggleRecipe(s, k)), build: () => act(S.upgradeBuilding(s)) && (sheet = null, toast(`Welcome to your new ${BUILDINGS[s.level].name}`)),
  up: id => act(S.upgrade(s, +id)), move: id => { const it = s.items.find(i => i.id === +id); const why = S.busy(s, it); if (why) return toast(why); startPlace(it.kind, it.tier, it.id); },
  sell: id => act(S.sellItem(s, +id)) && (sheet = null),
  turn: () => { place.rot = !place.rot; size(); }, cancel: () => { place = null; },
  stash: id => act(S.stash(s, +id)) && (sheet = null, toast('Put in storage')), scrap: id => act(S.sellStored(s, +id)),
  fetch: id => { const it = s.store.find(i => i.id === +id); startPlace(it.kind, it.tier, 0, it.id); },
  put: () => {
    const why = place.storeId ? S.unstash(s, place.storeId, place.x, place.y, place.rot) : place.moveId ? S.moveItem(s, place.moveId, place.x, place.y, place.rot) : S.buy(s, place.kind, place.tier, place.x, place.y, place.rot);
    if (why) return toast(why); if (place.storeId && s.store.length) sheet = { k: 'store' };
    if (place.moveId || place.storeId) { place = null; return; }
    const k = place.kind, t = place.tier; if (poor(S.priceOf(k, t)) || !S.suggestSpot(s, k)) { place = null; return; } startPlace(k, t, 0); place.bought = true; // ready to place another
  },
  day: () => { const why = S.cannotOpen(s); if (why) return toast(why); sheet = null; S.openDay(s); toast('Open for business'); },
  shutcard: () => { card(''); paused = false; }, start: () => { card(''); paused = false; delete s.notice; },
  sound: () => { sound = !sound; intro(false); },
  reset: () => { if (performance.now() - sureReset > 4000) { sureReset = performance.now(); $('card').querySelector('[data-a=reset]').textContent = 'Tap again to erase'; return; } s = S.newGame(Date.now() | 0); sheet = place = null; intro(true); },
};
addEventListener('pointerdown', () => { down = true; }, true);
for (const e of ['pointerup', 'pointercancel']) addEventListener(e, () => setTimeout(() => { down = false; }, 60), true);
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (!b) return; const [a, ...x] = b.dataset.a.split(' '); down = false; ACTIONS[a](...x); refresh(); save(); });
$('pause').addEventListener('click', () => intro(false));

let drag = false;
const at = e => { const r = $('floor').getBoundingClientRect(); return view.tile(e.clientX - r.left, e.clientY - r.top); };
function aim(e) { const [x, y] = at(e), b = S.bld(s); place.x = Math.max(0, Math.min(b.w - place.w, x)); place.y = Math.max(0, Math.min(b.h - place.h, y)); }
$('floor').addEventListener('pointerdown', e => {
  if (place) { drag = true; $('floor').setPointerCapture(e.pointerId); return aim(e); }
  const [x, y] = at(e), staff = s.staff.find(p => { const [a, b] = S.pos(p); return Math.hypot(a - x, b - y) < 0.8; });
  const it = s.items.find(i => S.cells(i).some(([a, b]) => a === x && b === y));
  if (it) sheet = { k: 'item', id: it.id }; else if (staff && s.phase === 'open') sheet = { k: 'team' }; else sheet = null;
});
$('floor').addEventListener('pointermove', e => { if (place && drag) aim(e); });
for (const e of ['pointerup', 'pointercancel']) $('floor').addEventListener(e, () => { drag = false; });

// ---------- loop ----------
const WHY = { big: n => `A group of ${n} left: no table big enough`, table: () => 'A group gave up waiting at their table', line: () => 'A group gave up in line' };
function listen() {
  for (const e of s.events) {
    SFX[e.type]?.();
    if (e.type === 'pay') view.float(e.x, e.y, '+' + money(e.amount), '#ffe08a');
    if (e.type === 'restock') view.float(e.x, e.y + 0.6, '-' + money(e.cost), '#fff');
    if (e.type === 'trained') { view.float(e.x, e.y, 'Level up', '#fff'); toast(`${e.name} finished training`); }
    if (e.type === 'lost') toast(WHY[e.why](e.n));
    if (e.type === 'closed') { sheet = place = null; paused = true; save(); refresh(); report(); }
  }
  s.events = [];
}
let last = 0, bank = 0, saved = 0, drawn = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (!paused && s.phase === 'open') { bank += dt * clock.speed; while (bank >= S.DT && s.phase === 'open') { S.step(s); bank -= S.DT; } }
  listen();
  if (toastAt && now - toastAt > 2200) { $('toast').style.opacity = 0; toastAt = 0; }
  if (now - drawn > 200) { drawn = now; refresh(); }
  if (now - saved > 3000) { saved = now; save(); }
  view.draw(s, place); requestAnimationFrame(frame);
}
document.addEventListener('visibilitychange', () => { if (document.hidden) { save(); if (s.phase === 'open' && !paused) intro(false); } });
function start(d) { const old = S.migrate(d) || load(); s = old || S.newGame(Date.now() | 0); intro(!old); refresh(); requestAnimationFrame(t => { last = t; frame(t); }); }
window.claude?.hot?.snapshot?.(() => s);
if (window.claude?.hot?.ready) window.claude.hot.ready(start); else start(window.claude?.hot?.data);
window.superChef = { get state() { return s; }, clock };
