// The whole game with no drawing. State is plain JSON, so it can be saved at any moment.
import { BUILDINGS, DAY, DECOR, DEMAND, GUESTS, MIN_MENU, NAMES, RECIPES, REFUND, REP, STAFF, START, STATIONS, TABLES, TIER } from './config.js';

export const DT = 1 / 30;
export const bld = s => BUILDINGS[s.level];
export const doorX = s => (bld(s).w - 1) / 2;
// Two walkways split the pass into three bars, and are the only way between kitchen and dining area.
export const walkways = s => [doorX(s) - 2, doorX(s) + 2];
export const bars = s => { const [a, c] = walkways(s); return [[0, a], [a + 1, c - a - 1], [c + 1, bld(s).w - c - 1]]; }; // [x, width]
const barTiles = s => bars(s).flatMap(([x, n]) => Array.from({ length: n }, (_, i) => x + i));
export const spec = kind => STATIONS[kind] || TABLES[kind] || DECOR[kind];
export const isTable = kind => kind in TABLES;
export const isStation = kind => kind in STATIONS;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function rnd(s) {
  s.seed = (s.seed + 0x6d2b79f5) | 0;
  let t = Math.imul(s.seed ^ (s.seed >>> 15), 1 | s.seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const pick = (s, a) => a[Math.floor(rnd(s) * a.length)];
const emit = (s, type, data) => { s.events.push({ type, ...data }); if (s.events.length > 60) s.events.shift(); };

export function newGame(seed = 1) {
  const s = {
    v: 4, seed, nextId: 1, phase: 'closed', day: 1, t: 0, cash: START.cash, rep: REP.start, level: 0, grid: 1,
    items: [], store: [], staff: [], groups: [], tickets: [], applicants: [], schedule: [], events: [],
    recipes: Object.keys(RECIPES).filter(r => !RECIPES[r].cost), off: [], stats: null, report: null, history: [],
  };
  const put = (kind, x, y) => s.items.push(makeItem(s, kind, 0, x, y, false));
  put('fridge', 2, 0); put('stove', 3, 0); put('counter', 4, 0); put('sink', 6, 0);
  put('table2', 2, 5); put('table2', 5, 5); put('table1', 2, 7);
  addStaff(s, { name: 'Remy', role: 'cook', level: 1 });
  addStaff(s, { name: 'Dot', role: 'waiter', level: 1 });
  resetStaff(s);
  refreshApplicants(s);
  return s;
}

// Saves from before the buildings grew (version 1) keep their level and layout, shifted into the larger room.
export function migrate(s) {
  if (s?.v === 1) grow(s);
  if (s?.v === 2) { // before fridges ran out and recipes could be switched off
    for (const i of s.items) if (i.kind === 'fridge') i.stock = STATIONS.fridge.meals[i.tier];
    if (s.stats) { s.stats.restocks = 0; Object.assign(s.stats.wait, { stock: 0, host: 0 }); }
    for (const p of s.staff) if (p.role === 'host') p.job = null;
    s.off = []; s.v = 3;
  }
  if (s?.v === 3) { newWalkways(s); s.v = 4; }
  return s?.v === 4 ? s : null;
}
// The ways into the kitchen moved from the walls toward the middle. Anything now in the way goes to storage.
function newWalkways(s) {
  s.grid++;
  for (const a of [...s.staff, ...s.groups.flatMap(g => g.mem)]) { a.path = []; a.key = ''; }
  for (const k of s.tickets) if (walkways(s).includes(k.px)) k.px--;
  const y = bld(s).k + 1, far = i => Math.min(...cells(i).flatMap(([cx, cy]) => walkways(s).map(x => Math.abs(cx - x) + cy - y))); let moved = 0;
  while (layoutProblem(s, s.items)) {
    const list = s.items.filter(i => !isStation(i.kind)).sort((a, c) => far(a) - far(c)), it = list.find(i => !layoutProblem(s, s.items.filter(j => j !== i))) || list[0];
    if (!it) break;
    const g = it.gid && s.groups.find(q => q.id === it.gid); if (g) leave(s, g);
    s.items = s.items.filter(i => i !== it); s.store.push({ id: it.id, kind: it.kind, tier: it.tier }); moved++; s.grid++;
  }
  if (!moved) return;
  s.notice = `The kitchen walkways moved, so ${moved === 1 ? 'one item that was in the way is' : `${moved} items that were in the way are`} now in Storage.`;
  for (const p of s.staff) if (p.role !== 'cook') { p.job = null; p.carry = null; } // waiters pick their jobs again
  for (const i of s.items) { if (isTable(i.kind)) i.busBy = 0; if (i.kind === 'sink') { i.user = 0; i.due = 0; } }
  for (const g of s.groups) { g.by = 0; g.esc = 0; }
  for (const k of s.tickets) { k.by = 0; if (k.st === 'carried') { k.st = 'pass'; k.px = barTiles(s)[0]; } }
}
function grow(s) {
  const old = [{ w: 7, k: 3, h: 9 }, { w: 9, k: 3, h: 11 }, { w: 11, k: 4, h: 14 }][s.level], b = bld(s), dy = b.k - old.k;
  for (const i of s.items) { i.x += 1; if (!isStation(i.kind)) i.y += dy; }
  const shift = a => {
    if (a.mv) [a.x, a.y] = a.mv;
    if (a.x >= 0 && a.x < old.w) a.x += 1; else if (a.x >= old.w) a.x = b.w;
    a.y += a.y >= old.h ? b.h - old.h : a.y > old.k ? dy : 0; a.mv = null; a.t = 0; a.path = []; a.key = '';
  };
  s.staff.forEach(shift);
  for (const g of s.groups) { g.mem.forEach(shift); if (g.side > 0) g.side = b.w; }
  for (const k of s.tickets) if (k.px > 0) k.px += 1;
  s.store = []; s.grid++; s.v = 2;
}

function makeItem(s, kind, tier, x, y, rot) {
  const c = spec(kind), it = { id: s.nextId++, kind, tier, x, y, rot, w: 1, h: 1 };
  if (isTable(kind)) { it.w = rot ? c.h : c.w; it.h = rot ? c.w : c.h; it.gid = 0; it.dirt = 0; it.busBy = 0; }
  if (isStation(kind)) { it.user = 0; it.rsv = 0; it.cook = null; } // rsv = the order it is held for, cook = food left on it
  if (kind === 'sink') { it.dirty = 0; it.due = 0; }
  if (kind === 'fridge') it.stock = c.meals[tier]; // a new fridge comes full
  return it;
}
export const cells = it => { const r = []; for (let y = 0; y < it.h; y++) for (let x = 0; x < it.w; x++) r.push([it.x + x, it.y + y]); return r; };

// ---------- grid and pathfinding ----------
let cache = null;
function blocked(s) {
  if (cache && cache.s === s && cache.grid === s.grid && cache.level === s.level) return cache.map;
  const map = new Map();
  for (const it of s.items) for (const [x, y] of cells(it)) map.set(y * 100 + x, it.id);
  const b = bld(s);
  for (const x of barTiles(s)) map.set(b.k * 100 + x, -1);
  cache = { s, grid: s.grid, level: s.level, map };
  return map;
}
const STEP = [[0, -1], [1, 0], [0, 1], [-1, 0]];
// guests stay out of the kitchen; staff stay inside the building
function inside(s, x, y, guest) {
  const b = bld(s);
  if (y >= b.h) return guest && y <= b.h + 1 && x >= -1 && x <= b.w;
  return x >= 0 && x < b.w && y >= (guest ? b.k + 1 : 0);
}
const wall = (s, x, y, ny) => { const h = bld(s).h; return (y === h - 1 && ny === h || y === h && ny === h - 1) && x !== doorX(s); };

function findPath(s, fx, fy, targets, guest, through, map = blocked(s)) {
  const goal = new Set(targets.map(([x, y]) => y * 100 + x)), from = new Map(), key = (x, y) => y * 100 + x;
  const under = map.get(fy * 100 + fx); // someone may be standing where an item was just placed: let them step off it
  let q = [[fx, fy]]; from.set(key(fx, fy), null);
  for (let i = 0; i < q.length; i++) {
    const [x, y] = q[i];
    if (goal.has(key(x, y))) {
      const path = []; let c = q[i];
      while (c && !(c[0] === fx && c[1] === fy)) { path.push(c); c = from.get(key(c[0], c[1])); }
      return path.reverse();
    }
    for (const [dx, dy] of STEP) {
      const nx = x + dx, ny = y + dy, k = key(nx, ny);
      if (from.has(k) || !inside(s, nx, ny, guest) || wall(s, x, y, ny)) continue;
      const m = map.get(k); if (m && m !== through && (m !== under || m < 0)) continue;
      from.set(k, [x, y]); q.push([nx, ny]);
    }
  }
  return null;
}

// Open tiles touching an item.
function around(s, it, map = blocked(s)) {
  const out = [], own = new Set(cells(it).map(([x, y]) => y * 100 + x)), seen = new Set();
  for (const [x, y] of cells(it)) for (const [dx, dy] of STEP) {
    const nx = x + dx, ny = y + dy, k = ny * 100 + nx;
    if (own.has(k) || seen.has(k) || !inside(s, nx, ny, false) || map.has(k)) continue;
    seen.add(k); out.push([nx, ny]);
  }
  return out;
}

const body = (x, y) => ({ x, y, mv: null, t: 0, path: [], key: '', grid: 0, stuck: 0 });
export const pos = a => a.mv ? [a.x + (a.mv[0] - a.x) * a.t, a.y + (a.mv[1] - a.y) * a.t] : [a.x, a.y];

// Walks one tile at a time. True once standing on any target tile.
function goTo(s, a, targets, dt, speed, guest = false, through = 0) {
  let left = speed * dt;
  if (a.mv) {
    a.t += left;
    if (a.t < 1) return false;
    left = a.t - 1; a.x = a.mv[0]; a.y = a.mv[1]; a.mv = null; a.t = 0;
  } else left = 0;
  if (targets.some(([x, y]) => x === a.x && y === a.y)) { a.path = []; a.key = ''; a.stuck = 0; return true; }
  const key = targets.join(';');
  if (a.key !== key || a.grid !== s.grid || !a.path.length) {
    a.path = findPath(s, a.x, a.y, targets, guest, through) || []; a.key = key; a.grid = s.grid;
  }
  if (!a.path.length) { // cannot happen with a valid layout; keep the game moving if it does
    a.stuck += dt; if (a.stuck > 3 && targets.length) { [a.x, a.y] = targets[0]; a.stuck = 0; } return false;
  }
  a.mv = a.path.shift(); a.t = left;
  return false;
}

// ---------- placement ----------
export function canPlace(s, kind, x, y, rot, ignoreId = 0) {
  const b = bld(s), probe = { ...makeItem({ nextId: -5 }, kind, 0, x, y, rot) };
  const others = s.items.filter(i => i.id !== ignoreId), taken = new Set();
  for (const i of others) for (const [cx, cy] of cells(i)) taken.add(cy * 100 + cx);
  for (const [cx, cy] of cells(probe)) {
    if (cx < 0 || cx >= b.w || cy < 0 || cy >= b.h) return 'Outside the restaurant';
    if (taken.has(cy * 100 + cx)) return 'That spot is taken';
    if (isStation(kind)) {
      if (cy >= b.k) return 'Equipment goes in the kitchen';
      if (cy === b.k - 1) return 'Keep the lane beside the pass clear';
    } else {
      if (cy <= b.k) return 'That goes in the dining area';
      if (cx === doorX(s) && cy === b.h - 1) return 'Keep the door clear';
    }
  }
  if (isTable(kind)) for (const i of others) if (isTable(i.kind) && x <= i.x + i.w && i.x <= x + probe.w && y <= i.y + i.h && i.y <= y + probe.h && !(kind === 'table1' && i.kind === 'table1'))
    return kind === 'table1' || i.kind === 'table1' ? 'Only single tables can touch each other' : 'Leave a gap between tables';
  return layoutProblem(s, [...others, probe]);
}
function layoutProblem(s, items) {
  const b = bld(s), map = new Map();
  for (const it of items) for (const [x, y] of cells(it)) map.set(y * 100 + x, it.id);
  for (const x of barTiles(s)) map.set(b.k * 100 + x, -1);
  const flood = guest => {
    const start = [doorX(s), b.h - 1], seen = new Set([start[1] * 100 + start[0]]), q = [start];
    for (const [x, y] of q) for (const [dx, dy] of STEP) {
      const nx = x + dx, ny = y + dy, k = ny * 100 + nx;
      if (ny >= b.h || seen.has(k) || !inside(s, nx, ny, guest) || map.has(k)) continue;
      seen.add(k); q.push([nx, ny]);
    }
    return seen;
  };
  const guest = flood(true), staff = flood(false);
  if (!staff.has((b.k - 1) * 100 + 1)) return 'That would block the way to the kitchen';
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) if (!map.has(y * 100 + x) && !staff.has(y * 100 + x)) return 'That would close off part of the floor';
  for (const it of items) {
    const reach = isTable(it.kind) ? guest : staff;
    if (it.kind in DECOR) continue;
    if (!around(s, it, map).some(([x, y]) => reach.has(y * 100 + x))) return `That would block the ${isTable(it.kind) ? 'way to a table' : spec(it.kind).name.toLowerCase()}`;
  }
  return '';
}
export function suggestSpot(s, kind, ignoreId = 0) {
  const b = bld(s), [y0, y1] = isStation(kind) ? [0, b.k - 1] : [b.k + 1, b.h]; let best = null, score = -1e9;
  const near = new Set(); for (const i of s.items) if (i.id !== ignoreId) for (const [x, y] of cells(i)) near.add(y * 100 + x);
  for (const rot of kind === 'table2' ? [false, true] : [false]) for (let y = y0; y < y1; y++) for (let x = 0; x < b.w; x++) {
    if (canPlace(s, kind, x, y, rot, ignoreId)) continue;
    let v = -y * 0.1 - x * 0.01;
    for (const [cx, cy] of cells({ x, y, w: rot ? spec(kind).h || 1 : spec(kind).w || 1, h: rot ? spec(kind).w || 1 : spec(kind).h || 1 }))
      for (const [dx, dy] of STEP) if (near.has((cy + dy) * 100 + cx + dx)) v -= isStation(kind) ? -0.05 : 1;
    if (!isStation(kind) && walkways(s).some(g => y === b.k + 1 && g >= x && g < x + (rot ? 1 : spec(kind).w || 1))) v -= 3; // keep walkways open
    if (kind in DECOR) v = (x === 0 || x === b.w - 1 ? 5 : 0) - Math.abs(y - b.h) * 0.05 + v * 0.2;
    if (v > score) { score = v; best = { x, y, rot }; }
  }
  return best;
}

// ---------- owner actions. Each returns '' on success or the reason it failed ----------
export const priceOf = (kind, tier) => spec(kind).cost[tier];
const timing = s => s.phase === 'open' ? '' : 'Only while open'; // everything on the floor is bought during the day
const afford = (s, cost) => s.cash < 0 ? 'Pay off your debt first' : s.cash < cost ? 'Not enough cash' : '';
const changed = s => { s.grid++; };
export const busy = (s, it) => {
  if (isTable(it.kind)) return it.gid || it.dirt || it.busBy ? 'That table is in use' : '';
  if (it.kind === 'sink' && (it.dirty || it.due)) return 'That sink has dirty dishes in it';
  return isStation(it.kind) && (it.user || it.rsv || it.cook) ? `That ${spec(it.kind).name.toLowerCase()} is in use` : '';
};

export function buy(s, kind, tier, x, y, rot) {
  const cost = priceOf(kind, tier), no = timing(s) || afford(s, cost) || canPlace(s, kind, x, y, rot);
  if (no) return no;
  s.cash -= cost; s.items.push(makeItem(s, kind, tier, x, y, rot)); changed(s); track(s, cost); emit(s, 'buy', {}); return '';
}
export function upgradeCost(it) { return it.tier >= 2 ? null : priceOf(it.kind, it.tier + 1) - priceOf(it.kind, it.tier); }
export function upgrade(s, id) {
  const it = s.items.find(i => i.id === id), cost = upgradeCost(it);
  if (cost === null) return 'Already the best version';
  const no = timing(s) || afford(s, cost); if (no) return no;
  s.cash -= cost; it.tier++; track(s, cost); emit(s, 'buy', {}); return '';
}
export function moveItem(s, id, x, y, rot) {
  const it = s.items.find(i => i.id === id), no = busy(s, it) || canPlace(s, it.kind, x, y, rot, id);
  if (no) return no;
  if (rot !== it.rot) { [it.w, it.h] = [it.h, it.w]; it.rot = rot; }
  it.x = x; it.y = y; changed(s); return '';
}
// A restaurant can't open, or stay open, without one of each of these on the floor.
const NEEDED = ['fridge', 'counter', 'stove', 'sink'];
export const cannotOpen = s => { const k = NEEDED.find(n => !s.items.some(i => i.kind === n)); return k ? `Place a ${spec(k).name.toLowerCase()} before you open` : menu(s).length < MIN_MENU ? `Switch on at least ${MIN_MENU} recipes you can cook` : ''; };
function leaving(s, it) {
  if (s.phase !== 'open' || !isStation(it.kind) || s.items.some(i => i !== it && i.kind === it.kind)) return '';
  if (NEEDED.includes(it.kind)) return `You need a ${spec(it.kind).name.toLowerCase()} while open`;
  const uses = r => RECIPES[r].steps.some(x => x[0] === it.kind);
  if (menu(s).filter(r => !uses(r)).length < MIN_MENU) return `Your menu needs that ${spec(it.kind).name.toLowerCase()}`;
  return s.tickets.some(k => uses(k.r)) ? `An order still needs that ${spec(it.kind).name.toLowerCase()}` : '';
}
// ---------- storage: anything on the floor can be put away for free and placed again at any time ----------
export function stash(s, id) {
  const it = s.items.find(i => i.id === id), no = busy(s, it) || leaving(s, it); if (no) return no;
  s.items = s.items.filter(i => i !== it); s.store.push({ id: it.id, kind: it.kind, tier: it.tier }); changed(s); return '';
}
export function unstash(s, id, x, y, rot) {
  const it = s.store.find(i => i.id === id), no = canPlace(s, it.kind, x, y, rot); if (no) return no;
  s.store = s.store.filter(i => i !== it); s.items.push({ ...makeItem(s, it.kind, it.tier, x, y, rot), id: it.id, ...(it.kind === 'fridge' && { stock: 0 }) }); // food doesn't keep in storage
  changed(s); return '';
}
export function sellStored(s, id) {
  const it = s.store.find(i => i.id === id);
  if (NEEDED.includes(it.kind) && [...s.items, ...s.store].filter(i => i.kind === it.kind).length < 2) return `You need at least one ${spec(it.kind).name.toLowerCase()}`;
  s.store = s.store.filter(i => i !== it); s.cash += refundOf(it); return '';
}
export const refundOf = it => Math.round(priceOf(it.kind, it.tier) * REFUND);
export function sellItem(s, id) {
  const it = s.items.find(i => i.id === id), no = busy(s, it) || leaving(s, it); if (no) return no;
  if (NEEDED.includes(it.kind) && [...s.items, ...s.store].filter(i => i.kind === it.kind).length < 2) return `You need at least one ${spec(it.kind).name.toLowerCase()}`;
  s.items = s.items.filter(i => i !== it); s.cash += refundOf(it); changed(s); return '';
}
export function buyRecipe(s, r) {
  const no = (s.phase !== 'closed' ? 'Only while closed' : '') || (s.recipes.includes(r) ? 'Already on the menu' : '') || afford(s, RECIPES[r].cost);
  if (no) return no;
  s.cash -= RECIPES[r].cost; s.recipes.push(r); emit(s, 'buy', {}); return '';
}
export const missingFor = (s, r) => RECIPES[r].steps.map(x => x[0]).filter(k => !s.items.some(i => i.kind === k));
export const isOn = (s, r) => s.recipes.includes(r) && !s.off.includes(r);
export const menu = s => s.recipes.filter(r => isOn(s, r) && !missingFor(s, r).length);
export function toggleRecipe(s, r) {
  if (s.phase !== 'closed') return 'Only while closed';
  if (!isOn(s, r)) { s.off = s.off.filter(x => x !== r); return ''; }
  if (menu(s).filter(x => x !== r).length < MIN_MENU) return `Keep at least ${MIN_MENU} recipes you can cook`;
  s.off.push(r); return '';
}
export function upgradeBuilding(s) {
  const next = BUILDINGS[s.level + 1]; if (!next) return 'This is the largest building';
  const no = (s.phase !== 'closed' ? 'Only while closed' : '') || afford(s, next.cost); if (no) return no;
  const old = bld(s), dx = (next.w - old.w) / 2, dy = next.k - old.k;
  s.cash -= next.cost; s.level++;
  for (const it of s.items) { it.x += dx; if (!isStation(it.kind)) it.y += dy; }
  changed(s); resetStaff(s); emit(s, 'build', {}); return '';
}

export const wageOf = p => STAFF.wage[p.role === 'cook' ? 'cook' : 'waiter'] + STAFF.wagePerLevel * (p.level - 1);
function addStaff(s, a) {
  s.staff.push({ id: s.nextId++, name: a.name, role: a.role, level: a.level, job: null, train: null, wantTrain: false, carry: null, ...body(doorX(s), bld(s).h - 1) });
}
function newApplicant(s, role) {
  const used = new Set([...s.staff, ...s.applicants].map(p => p.name)), free = NAMES.filter(n => !used.has(n));
  const top = s.rep >= 4 ? 3 : s.rep >= 3 ? 2 : 1;
  return { id: s.nextId++, name: pick(s, free.length ? free : NAMES), role, level: 1 + Math.floor(rnd(s) * top) };
}
function refreshApplicants(s) {
  s.applicants = [];
  for (const role of ['cook', 'waiter', rnd(s) < 0.6 ? 'waiter' : 'cook']) s.applicants.push(newApplicant(s, role));
}
export function hire(s, id) {
  if (s.phase !== 'closed') return 'Only while closed';
  if (s.staff.length >= 16) return 'The team is full';
  const i = s.applicants.findIndex(a => a.id === id), a = s.applicants[i];
  addStaff(s, a); s.applicants.splice(i, 1, newApplicant(s, a.role)); resetStaff(s); emit(s, 'hire', {}); return '';
}
export function letGo(s, id) {
  if (s.phase !== 'closed') return 'Only while closed';
  const p = s.staff.find(q => q.id === id);
  s.staff = s.staff.filter(q => q !== p); return '';
}
export function setHost(s, id, on) {
  const p = s.staff.find(q => q.id === id); if (p.role === 'cook') return 'Only waiters can be Maitre D';
  if (on) for (const q of s.staff) if (q.role === 'host') q.role = 'waiter';
  p.role = on ? 'host' : 'waiter'; return '';
}
export const trainCost = p => p.level >= STAFF.maxLevel ? null : STAFF.trainCost[p.level - 1];
export function train(s, id) {
  const p = s.staff.find(q => q.id === id), cost = trainCost(p);
  if (cost === null) return 'Fully trained';
  if (p.train || p.wantTrain) return 'Already training';
  const no = (s.phase !== 'open' ? 'Only while open' : '') || afford(s, cost); if (no) return no;
  s.cash -= cost; p.wantTrain = true; track(s, cost); emit(s, 'buy', {}); return '';
}

// ---------- the business day ----------
export function appeal(s) { return s.items.reduce((n, i) => n + (spec(i.kind).appeal?.[i.tier] || 0), 0); }
const appealShare = s => 1 - Math.exp(-appeal(s) / (DEMAND.appealScale * bld(s).demand));
const starDemand = r => { const n = Math.min(3, Math.floor(r - 1)), d = DEMAND.stars; return d[n] + (d[n + 1] - d[n]) * (r - 1 - n); };
export const demand = s => DEMAND.base + starDemand(s.rep) * bld(s).demand + bld(s).appealCap * appealShare(s);
export const dueAtClose = s => s.stats ? s.stats.wages + s.stats.ingredients + bld(s).rent : 0;
const track = (s, cost) => { if (s.stats) s.stats.spent += cost; };

export function openDay(s) {
  s.phase = 'open'; s.t = 0; s.report = null; s.groups = []; s.tickets = []; s.events = [];
  s.stats = { sales: 0, tips: 0, wages: s.staff.reduce((n, p) => n + wageOf(p), 0), ingredients: 0, restocks: 0, spent: 0, guests: 0, groups: 0, arrived: 0,
    lost: { full: 0, line: 0, table: 0, big: 0 }, repStart: s.rep, wait: { table: 0, big: 0, waiter: 0, cook: 0, sink: 0, fridge: 0, counter: 0, stove: 0, oven: 0, stock: 0, host: 0 } };
  resetStaff(s);
  for (const i of s.items) if (i.kind === 'fridge') fill(s, i);
  // lunch and dinner rushes
  const n = Math.round(demand(s) + (rnd(s) - 0.5)), curve = t => 0.55 + Math.exp(-(((t - 45) / 20) ** 2)) + 1.15 * Math.exp(-(((t - 118) / 24) ** 2));
  const cum = [0]; for (let t = 0; t < DAY.lastArrival; t++) cum.push(cum[t] + curve(t));
  s.schedule = [];
  for (let i = 0; i < n; i++) {
    const want = (i + 0.15 + rnd(s) * 0.7) / n * cum[cum.length - 1];
    s.schedule.push(Math.max(1.5, cum.findIndex(c => c >= want)));
  }
}
// Food is paid for at closing, with wages and rent.
function fill(s, i) { i.stock = STATIONS.fridge.meals[i.tier]; s.stats.ingredients += STATIONS.fridge.fill[i.tier]; }
function resetStaff(s) {
  const b = bld(s); let c = 0, w = 0;
  for (const p of s.staff) {
    Object.assign(p, body(p.role === 'cook' ? 1 + c++ % (b.w - 2) : 1 + w++ % (b.w - 2), p.role === 'cook' ? b.k - 1 : b.k + 1), { job: null, carry: null });
    if (p.train || p.wantTrain) { p.level++; p.train = null; p.wantTrain = false; }
  }
  for (const i of s.items) { if (isStation(i.kind)) { i.user = 0; i.rsv = 0; i.cook = null; } if (i.kind === 'sink') { i.dirty = 0; i.due = 0; } if (isTable(i.kind)) { i.gid = 0; i.dirt = 0; i.busBy = 0; } }
}

export function step(s, dt = DT) {
  if (s.phase !== 'open') return;
  s.t += dt;
  while (s.schedule.length && s.schedule[0] <= s.t) { s.schedule.shift(); spawn(s); }
  seatGuests(s);
  for (const g of [...s.groups]) stepGroup(s, g, dt);
  stepHeat(s, dt);
  for (const p of s.staff) stepStaff(s, p, dt);
  measure(s, dt);
  if (s.t >= DAY.length) closeDay(s);
}

const queue = s => s.groups.filter(g => g.st === 'queue');
function lineSpots(s) {
  const b = bld(s), d = doorX(s), r = [];
  for (let x = d; x >= 0; x--) r.push([x, b.h]);
  for (let x = 0; x < b.w; x++) r.push([x, b.h + 1]);
  for (let x = b.w - 1; x > d; x--) r.push([x, b.h]);
  return r;
}
function spawn(s) {
  let r = rnd(s), size = 2; for (const [n, p] of GUESTS.sizes) { if (r < p) { size = n; break; } r -= p; }
  s.stats.arrived++;
  const waiting = queue(s).reduce((n, g) => n + g.mem.length, 0), side = rnd(s) < 0.5 ? -1 : bld(s).w, y = bld(s).h + 1;
  const g = { id: s.nextId++, st: 'queue', pat: 1, tid: 0, t: 0, side, mem: [], here: false };
  for (let i = 0; i < size; i++) g.mem.push({ icon: pick(s, GUESTS.icons), want: null, dish: null, eat: 0, done: false, ...body(side, y) });
  if (waiting + size > bld(s).w * 2) { s.stats.lost.full++; g.st = 'leave'; g.side = side < 0 ? bld(s).w : -1; }
  s.groups.push(g);
}
const fits = (s, g) => s.items.filter(i => isTable(i.kind) && spec(i.kind).seats >= g.mem.length);
const isOpen = t => !t.gid && !t.dirt && !t.busBy;
function seat(s, g, t, v = GUESTS.move) { g.v = v; g.t = v === GUESTS.move ? 0 : STAFF.escortGap; t.gid = g.id; g.tid = t.id; g.st = 'toTable'; g.pat = Math.min(1, g.pat + GUESTS.seatedBonus); }
const hostReady = s => s.staff.some(p => p.role === 'host' && !p.train); // guests seat themselves while the only Maitre D trains
function seatGuests(s) {
  if (hostReady(s)) return; // the Maitre D does it, see stepHost
  for (const g of queue(s)) if (g.here && !g.esc) {
    const open = fits(s, g).filter(isOpen);
    if (open.length) seat(s, g, pick(s, open));
  }
}

function leave(s, g, why) {
  const t = s.items.find(i => i.id === g.tid);
  if (t && t.gid === g.id) { t.gid = 0; t.dirt = g.mem.filter(m => m.dish).length; }
  s.tickets = s.tickets.filter(k => k.gid !== g.id);
  g.st = 'leave'; g.why = why || '';
  if (why) { s.stats.lost[why]++; emit(s, 'lost', { x: g.mem[0].x, y: g.mem[0].y, why, n: g.mem.length }); s.rep = clamp(s.rep - (why === 'table' ? REP.walkout : why === 'line' ? REP.leaveLine : 0), 1, 5); }
}
function payUp(s, g) {
  const ate = g.mem.filter(m => m.dish); if (!ate.length) return;
  const bill = ate.reduce((n, m) => n + RECIPES[m.want].price, 0), quality = ate.reduce((n, m) => n + m.dish.q, 0) / ate.length;
  const happy = 0.5 * g.pat + 0.3 * quality + 0.2 * appealShare(s), tip = Math.round(bill * GUESTS.tip * happy), t = s.items.find(i => i.id === g.tid);
  s.cash += bill + tip; s.stats.sales += bill; s.stats.tips += tip; s.stats.guests += ate.length; s.stats.groups++;
  s.rep = clamp(s.rep + REP.step * (1 + 4 * happy - s.rep), 1, 5);
  emit(s, 'pay', { x: t.x + (t.w - 1) / 2, y: t.y, amount: bill + tip });
}

function stepGroup(s, g, dt) {
  const v = GUESTS.move, table = g.tid && s.items.find(i => i.id === g.tid);
  const drain = (k = 1) => { g.pat -= k * dt / (GUESTS.patience * (1 + 0.4 * appealShare(s))); return g.pat <= 0; };
  if (g.st === 'queue') {
    const spots = lineSpots(s); let n = 0; for (const q of queue(s)) { if (q === g) break; n += q.mem.length; }
    const there = g.mem.map((m, i) => goTo(s, m, [spots[Math.min(n + i, spots.length - 1)]], dt, v, true)).every(Boolean);
    if (there) g.here = true;
    if (!g.here) return;
    if (!fits(s, g).length) return leave(s, g, 'big');
    if (drain(hostReady(s) ? GUESTS.hostDrain : 1)) leave(s, g, 'line');
  } else if (g.st === 'toTable') {
    if (g.t > 0) { g.t -= dt; return; } // let the Maitre D lead the way
    const seats = cells(table);
    if (g.mem.map((m, i) => goTo(s, m, [seats[i]], dt, g.v || v, true, table.id)).every(Boolean)) { g.st = 'think'; g.t = GUESTS.think; }
  } else if (g.st === 'think') { if ((g.t -= dt) <= 0) { g.st = 'order'; g.since = s.t; } }
  else if (g.st === 'order') { if (drain()) leave(s, g, 'table'); }
  else if (g.st === 'food') {
    for (const m of g.mem) if (m.dish && !m.done && (m.eat -= dt) <= 0) m.done = true;
    if (g.mem.every(m => m.done)) { g.st = 'pay'; g.t = GUESTS.pay; return; }
    const waiting = g.mem.filter(m => !m.dish).length;
    if (waiting && drain(waiting === g.mem.length ? 1 : 0.5)) leave(s, g, 'table');
  } else if (g.st === 'pay') { if ((g.t -= dt) <= 0) { payUp(s, g); leave(s, g); } }
  else if (g.st === 'leave') {
    g.mem = g.mem.filter(m => !goTo(s, m, [[g.side, bld(s).h + 1]], dt, v, true, g.tid));
    if (!g.mem.length) s.groups = s.groups.filter(q => q !== g);
  }
}

export const actionSpeed = p => 1 + STAFF.actionPerLevel * (p.level - 1);
const moveSpeed = p => STAFF.move * (1 + STAFF.movePerLevel * (p.level - 1));

function stepStaff(s, p, dt) {
  if (p.train) { if ((p.train.t -= dt) <= 0) { p.train = null; p.level++; emit(s, 'trained', { x: p.x, y: p.y, name: p.name }); } return; }
  if (!p.job && p.wantTrain) { p.wantTrain = false; p.train = { t: STAFF.trainTime }; if (p.mv) { [p.x, p.y] = p.mv; p.mv = null; p.t = 0; } return; }
  if (p.role === 'cook') return stepCook(s, p, dt);
  if (!p.job) p.job = p.role === 'host' ? hostJob(s, p) : waiterJob(s, p);
  if (p.job) return stepJob(s, p, dt);
  const b = bld(s), n = s.staff.filter(q => q.role !== 'cook').indexOf(p), map = blocked(s);
  const spot = p.role === 'host' ? post(s, p) : (() => { for (let i = 0; i < b.w; i++) { const x = (n * 2 + 1 + i) % b.w; if (!map.has((b.k + 1) * 100 + x)) return [x, b.k + 1]; } return [walkways(s)[0], b.k]; })();
  goTo(s, p, [spot], dt, moveSpeed(p) * (p.role === 'host' ? STAFF.hurry : 1));
}
const post = (s, p) => { const b = bld(s), d = doorX(s), map = blocked(s), free = [[d + 1, b.h - 1], [d - 1, b.h - 1]].filter(([x, y]) => !map.has(y * 100 + x)), n = s.staff.filter(q => q.role === 'host').indexOf(p); return free[Math.max(0, n) % free.length] || [d, b.h - 1]; };

// Food on a stove or oven cooks by itself, then waits there until any cook collects it.
function stepHeat(s, dt) {
  for (const i of s.items) if (i.rsv || i.cook) {
    const k = s.tickets.find(q => q.id === (i.cook ? i.cook.k : i.rsv));
    if (!k) { i.rsv = 0; i.cook = null; continue; } // the group left
    if (i.cook && i.cook.t > 0 && (i.cook.t -= dt * i.cook.v) <= 0) { k.st = 'done'; emit(s, 'cooked', {}); }
  }
}
const isFree = i => !i.user && !i.rsv && !i.cook;
const nearest = p => (a, c) => c.tier - a.tier || Math.abs(a.x - p.x) - Math.abs(c.x - p.x);
// Stoves and ovens are held from the start of a meal, so nobody ends up stuck carrying food with nowhere to cook it.
const heatKind = r => RECIPES[r].steps.map(x => x[0]).find(k => STATIONS[k].alone);
const stocked = s => s.items.filter(i => i.kind === 'fridge' && i.stock > 0);
const canStart = (s, k) => { const h = heatKind(k.r); return stocked(s).some(isFree) && (!h || s.items.some(i => i.kind === h && isFree(i))); };

function cookJob(s, p) {
  const done = s.tickets.find(q => q.st === 'done' && !q.cb);
  if (done) { done.cb = p.id; return { t: 'cook', k: done.id, step: done.step, ph: 'fetch', sid: s.items.find(i => i.cook?.k === done.id).id, q: done.q }; }
  const k = s.tickets.find(q => q.st === 'wait' && canStart(s, q)); if (!k) return restockJob(s, p);
  const h = heatKind(k.r); if (h) s.items.filter(i => i.kind === h && isFree(i)).sort(nearest(p))[0].rsv = k.id;
  const f = stocked(s).filter(isFree).sort(nearest(p))[0]; f.user = p.id; f.stock--; k.st = 'cooking';
  return { t: 'cook', k: k.id, step: 0, ph: 'walk', sid: f.id, q: 0 };
}
// An empty fridge is refilled by a cook, unless the day is nearly over and nobody is waiting for food.
function restockJob(s, p) {
  const waiting = s.tickets.some(k => k.st === 'wait');
  if (waiting ? s.t > DAY.length - 20 : s.t > DAY.lastArrival) return null;
  const f = s.items.filter(i => i.kind === 'fridge' && i.stock <= 0 && isFree(i)).sort(nearest(p))[0]; if (!f) return null;
  f.user = p.id; return { t: 'restock', sid: f.id, ph: 'walk' };
}

function asideSpot(s, p) {
  const inUse = s.items.filter(i => i.user && i.user !== p.id), near = (x, y) => inUse.some(i => Math.abs(i.x - x) + Math.abs(i.y - y) === 1);
  if (!near(p.x, p.y)) return null;
  const b = bld(s), map = blocked(s), away = (x, y) => Math.abs(x - p.x) + Math.abs(y - p.y), others = s.staff.filter(q => q !== p && q.role === 'cook'); let best = null;
  for (let y = 0; y < b.k; y++) for (let x = 0; x < b.w; x++) {
    if (map.has(y * 100 + x) || near(x, y) || others.some(q => (q.park ? q.park[0] === x && q.park[1] === y : q.x === x && q.y === y))) continue;
    if (!best || away(x, y) < away(...best)) best = [x, y];
  }
  return best;
}
function stepCook(s, p, dt) {
  const park = p.park; p.park = null;
  const settle = () => { // nothing to do yet: stay put, or step aside if another cook needs this spot
    if (!park && p.mv) return goTo(s, p, [p.mv], dt, moveSpeed(p));
    const spot = park || asideSpot(s, p); if (spot && !goTo(s, p, [spot], dt, moveSpeed(p))) p.park = spot;
  };
  if (!p.job && !(p.job = cookJob(s, p))) return settle();
  const j = p.job, k = s.tickets.find(q => q.id === j.k), st = j.sid && s.items.find(i => i.id === j.sid);
  if (j.t === 'restock') {
    if (j.ph === 'walk') { if (goTo(s, p, around(s, st), dt, moveSpeed(p))) { j.ph = 'work'; j.t2 = j.len = STAFF.restockTime; } }
    else if ((j.t2 -= dt * actionSpeed(p)) <= 0) { fill(s, st); st.user = 0; p.job = null; s.stats.restocks++; emit(s, 'restock', { x: st.x, y: st.y, cost: STATIONS.fridge.fill[st.tier] }); }
    return;
  }
  if (!k) { if (st) st.user = 0; p.job = null; p.carry = null; return; } // the group left
  const steps = RECIPES[k.r].steps, next = () => {
    if (j.step < steps.length) { j.ph = 'seek'; return; }
    const load = x => s.tickets.filter(q => q.px === x).length, tiles = barTiles(s); let best = tiles[0];
    for (const x of tiles) if (load(x) * 20 + Math.abs(x - p.x) < load(best) * 20 + Math.abs(best - p.x)) best = x;
    j.ph = 'pass'; k.px = best;
  };
  if (j.ph === 'seek') {
    const kind = steps[j.step][0], it = s.items.find(i => i.kind === kind && i.rsv === k.id) || s.items.filter(i => i.kind === kind && isFree(i)).sort(nearest(p))[0];
    if (!it) { s.stats.wait[kind] += dt; return settle(); }
    it.user = p.id; j.sid = it.id; j.ph = 'walk';
  } else if (j.ph === 'walk') {
    if (goTo(s, p, around(s, st), dt, moveSpeed(p))) { j.ph = 'work'; j.t = j.len = steps[j.step][1]; }
  } else if (j.ph === 'work') {
    if (STATIONS[st.kind].alone) { // leave it to cook and look for something else to do
      st.user = 0; st.rsv = 0; st.cook = { k: k.id, t: j.t, len: j.len, v: actionSpeed(p) };
      k.st = 'heat'; k.cb = 0; k.step = j.step + 1; k.q = j.q + STATIONS[st.kind].q[st.tier]; p.job = null; p.carry = null; return;
    }
    if ((j.t -= dt * actionSpeed(p)) > 0) return;
    st.user = 0; j.sid = 0; j.q += STATIONS[st.kind].q[st.tier]; j.step++; p.carry = { food: k.r }; next();
  } else if (j.ph === 'fetch') {
    if (goTo(s, p, around(s, st), dt, moveSpeed(p))) { st.cook = null; j.sid = 0; k.st = 'cooking'; p.carry = { food: k.r }; next(); }
  } else if (goTo(s, p, [[k.px, bld(s).k - 1]], dt, moveSpeed(p))) {
    k.st = 'pass'; k.q = j.q / steps.length; p.job = null; p.carry = null; emit(s, 'ready', {});
  }
}

const sinkRoom = i => STATIONS.sink.room[i.tier] - i.dirty - i.due;
function waiterJob(s, p) {
  const near = it => Math.abs(it.x - p.x) + Math.abs(it.y - p.y), sinks = s.items.filter(i => i.kind === 'sink');
  const plate = s.tickets.find(k => k.st === 'pass' && !k.by);
  if (plate) {
    const mine = s.tickets.filter(k => k.st === 'pass' && !k.by && k.gid === plate.gid).slice(0, STAFF.carry); mine.forEach(k => { k.by = p.id; });
    return { t: 'deliver', gid: plate.gid, ks: mine.map(k => k.id), ph: 0 };
  }
  const dirty = s.items.filter(i => i.dirt && !i.busBy), stuck = dirty.length && !dirty.some(t => sinks.some(k => sinkRoom(k) >= t.dirt));
  const wash = () => { const k = sinks.filter(i => i.dirty && !i.user).sort((a, b) => b.dirty - a.dirty)[0]; if (!k) return null; k.user = p.id; return { t: 'wash', sid: k.id, ph: 0, rush: !!stuck }; };
  if (stuck) { const j = wash(); if (j) return j; }
  const g = s.groups.filter(q => q.st === 'order' && !q.by).sort((a, b) => a.since - b.since)[0];
  if (g) { g.by = p.id; return { t: 'order', gid: g.id, ph: 0 }; }
  for (const t of dirty.sort((a, b) => near(a) - near(b))) {
    const k = sinks.filter(i => sinkRoom(i) >= t.dirt)[0]; if (!k) continue;
    t.busBy = p.id; k.due += t.dirt; return { t: 'bus', tid: t.id, sid: k.id, n: t.dirt, ph: 0 };
  }
  return wash();
}
const bestTable = (s, g) => fits(s, g).filter(isOpen).sort((a, b) => spec(a.kind).seats - spec(b.kind).seats || b.tier - a.tier || a.y - b.y)[0];
function hostJob(s, p) {
  const g = queue(s).find(q => q.here && !q.esc && bestTable(s, q)); if (!g) return null;
  g.esc = p.id; return { t: 'escort', gid: g.id, ph: 0 };
}
function work(p, dt, len) { const j = p.job; if (j.left === undefined || j.left === null) j.left = j.len = len; j.left -= dt * actionSpeed(p); if (j.left <= 0) { j.left = null; return true; } return false; }

function stepJob(s, p, dt) {
  const j = p.job, v = moveSpeed(p), group = j.gid && s.groups.find(g => g.id === j.gid), item = id => s.items.find(i => i.id === id), end = () => { p.job = null; p.carry = null; };
  if (j.t === 'deliver') {
    const ks = s.tickets.filter(k => j.ks.includes(k.id));
    if (!ks.length || !group) return end();
    if (j.ph === 0) {
      const b = bld(s), map = blocked(s);
      if (goTo(s, p, [[ks[0].px, b.k + 1], [ks[0].px, b.k - 1]].filter(([x, y]) => !map.has(y * 100 + x)), dt, v)) { ks.forEach(k => { k.st = 'carried'; k.px = -1; }); p.carry = { food: ks[0].r, n: ks.length }; j.ph = 1; }
    } else if (goTo(s, p, around(s, item(group.tid)), dt, v)) {
      for (const k of ks) { const m = group.mem[k.m]; m.dish = { q: k.q }; m.eat = GUESTS.eat; }
      s.tickets = s.tickets.filter(k => !ks.includes(k)); emit(s, 'serve', {}); end();
    }
  } else if (j.t === 'order') {
    if (!group || group.st !== 'order') return end();
    if (j.ph === 0) { if (goTo(s, p, around(s, item(group.tid)), dt, v)) j.ph = 1; }
    else if (work(p, dt, STAFF.orderTime + STAFF.orderPerGuest * group.mem.length)) {
      const list = menu(s);
      group.mem.forEach((m, i) => { m.want = pick(s, list); s.tickets.push({ id: s.nextId++, gid: group.id, m: i, r: m.want, st: 'wait', since: s.t, q: 0, px: -1, by: 0 }); });
      group.st = 'food'; group.pat = Math.min(1, group.pat + GUESTS.orderedBonus); end();
    }
  } else if (j.t === 'bus') {
    const t = item(j.tid), k = item(j.sid);
    if (j.ph === 0) { if (goTo(s, p, around(s, t), dt, v)) j.ph = 1; }
    else if (j.ph === 1) { if (work(p, dt, STAFF.busTime)) { t.dirt = 0; t.busBy = 0; p.carry = { dirty: j.n }; j.ph = 2; } }
    else if (j.ph === 2) { if (goTo(s, p, around(s, k), dt, v)) j.ph = 3; }
    else if (work(p, dt, STAFF.dropTime)) { k.due -= j.n; k.dirty += j.n; end(); }
  } else if (j.t === 'wash') {
    const k = item(j.sid);
    if (j.ph === 0) { if (goTo(s, p, around(s, k), dt, v)) j.ph = 1; }
    else if (work(p, dt, STATIONS.sink.wash[k.tier])) {
      k.dirty--; const plates = s.tickets.some(q => q.st === 'pass' && !q.by);
      // in a rush, clear at least half the sink before going back to the tables
      if (!k.dirty || plates || !j.rush || p.wantTrain || k.dirty <= STATIONS.sink.room[k.tier] / 2) { k.user = 0; end(); }
    }
  } else if (j.t === 'escort') {
    if (!group || (j.ph === 0 && group.st !== 'queue') || (j.ph === 1 && group.tid !== j.tid)) return end();
    if (j.ph === 0) {
      if (!goTo(s, p, [post(s, p)], dt, v * STAFF.hurry)) return;
      const t = bestTable(s, group); if (!t) { group.esc = 0; return end(); }
      seat(s, group, t, v * 0.97); j.tid = t.id; j.ph = 1; // they follow at the Maitre D's pace
    } else if (goTo(s, p, around(s, item(j.tid)), dt, v)) end();
  }
}

// Adds up who waited for what, to name the day's bottleneck.
function measure(s, dt) {
  const w = s.stats.wait, sinks = s.items.filter(i => i.kind === 'sink');
  for (const g of queue(s)) if (g.here) {
    const t = fits(s, g);
    if (t.some(isOpen)) { if (!g.esc && hostReady(s)) w.host += dt * 0.3; continue; }
    const dirty = t.filter(i => i.dirt);
    if (dirty.length) { if (dirty.some(i => !i.busBy && !sinks.some(k => sinkRoom(k) >= i.dirt))) w.sink += dt; else w.waiter += dt; }
    else if (g.mem.length > 2 && s.items.some(i => isTable(i.kind) && isOpen(i))) w.big += dt;
    else w.table += dt;
  }
  for (const g of s.groups) if (g.st === 'order' && s.t - g.since > 6) w.waiter += dt;
  const spare = s.staff.some(p => p.role === 'cook' && !p.job && !p.train);
  for (const k of s.tickets) if (k.st === 'wait' && s.t - k.since > 8) {
    const h = heatKind(k.r), why = !stocked(s).length ? 'stock' : !spare ? 'cook' : h && !s.items.some(i => i.kind === h && isFree(i)) ? h : 'fridge';
    w[why] += dt * 0.5;
  }
  for (const k of s.tickets) if (k.st === 'pass' && !k.by) w.waiter += dt;
}

export const ADVICE = {
  big: ['Large groups had nowhere to sit', 'A table for 4 would keep them.'],
  table: ['Every table was taken', 'More tables would shorten the line.'],
  waiter: ['Guests waited on your waiters', 'Hire or train a waiter.'],
  cook: ['Orders waited for a free cook', 'Hire or train a cook.'],
  sink: ['A full sink kept tables dirty', 'Upgrade the sink or add another waiter.'],
  stock: ['Orders waited while fridges were empty', 'A bigger fridge or a second one would help.'],
  host: ['The line waited on your Maitre D', 'Training would help them walk groups in faster.'],
  fridge: ['Cooks lined up for the fridge', 'A second fridge would help.'],
  counter: ['Cooks lined up for the countertop', 'A second countertop would help.'],
  stove: ['Cooks lined up for the stove', 'A second stove would help.'],
  oven: ['Cooks lined up for the oven', 'A second oven would help.'],
  none: ['Service ran smoothly', 'Raise your appeal to bring in more groups.'],
};
export function bottleneck(st) {
  if (st.lost.big >= 2 && st.lost.big >= st.arrived * 0.15) return 'big';
  const [k, v] = Object.entries(st.wait).sort((a, b) => b[1] - a[1])[0];
  const calm = st.lost.table + st.lost.line + st.lost.full === 0; // nobody gave up, so only flag long waits
  return v > (30 + st.arrived * 1.5) * (calm ? 2 : 1) ? k : 'none';
}
function closeDay(s) {
  for (const g of s.groups) if (g.st === 'food' || g.st === 'pay') payUp(s, g); // whoever has been served settles up
  const st = s.stats, rent = bld(s).rent, due = st.wages + st.ingredients + rent;
  s.cash -= due;
  s.report = { day: s.day, ...st, rent, due, profit: st.sales + st.tips - due, cash: s.cash, rep: s.rep, why: bottleneck(st) };
  s.history.push({ day: s.day, profit: s.report.profit, groups: st.groups }); s.history = s.history.slice(-14);
  s.phase = 'closed'; s.day++; s.groups = []; s.tickets = []; s.schedule = []; s.stats = null;
  resetStaff(s); refreshApplicants(s); emit(s, 'closed', {});
}
export { TIER };
