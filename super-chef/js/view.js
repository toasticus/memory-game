// Draws the floor from the game state. Never changes the state.
import { DECOR, GUESTS, RECIPES, STAFF, STATIONS } from './config.js';
import { bars, bld, canPlace, cells, doorX, isStation, isTable, pos } from './sim.js';

const C = { wall: '#4a1f3d', wallTop: '#6b3158', wood: '#e9b36a', wood2: '#e2a85c', seam: '#cf9348', tile: '#f7fbfc', tile2: '#cfe3e8', walk: '#b7b1c4', walk2: '#a9a2b8', road: '#5d5470', pass: '#8c4a2b', passTop: '#b8693f', ink: '#321329', good: '#2fa84f', warn: '#ffb81c', bad: '#e02d2d' };
const sprites = new Map();
function emoji(ctx, ch, x, y, size, alpha = 1) {
  const dpr = ctx.dpr, px = Math.round(size * dpr), key = ch + px; let c = sprites.get(key);
  if (!c) {
    if (sprites.size > 500) sprites.clear();
    c = document.createElement('canvas'); c.width = c.height = Math.ceil(px * 1.4); const g = c.getContext('2d');
    g.font = `${px}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ch, c.width / 2, c.height / 2 + px * 0.06); sprites.set(key, c);
  }
  const w = c.width / dpr; ctx.globalAlpha = alpha; ctx.drawImage(c, x - w / 2, y - w / 2, w, w); ctx.globalAlpha = 1;
}
const rr = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
const box = (g, x, y, w, h, r, fill) => { rr(g, x, y, w, h, r); g.fillStyle = fill; g.fill(); };
const dot = (g, x, y, r, fill) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = fill; g.fill(); };

export function makeView(canvas) {
  const g = canvas.getContext('2d'); let T = 40, ox = 0, oy = 0, W = 0, H = 0, floor = null, floorKey = '', floats = [];
  function fit(s) {
    const b = bld(s), r = canvas.parentElement.getBoundingClientRect(), dpr = Math.min(3, devicePixelRatio || 1);
    if (r.width !== W || r.height !== H || g.dpr !== dpr) { W = r.width; H = r.height; canvas.width = W * dpr; canvas.height = H * dpr; canvas.style.width = W + 'px'; canvas.style.height = H + 'px'; g.dpr = dpr; floorKey = ''; }
    T = Math.max(12, Math.min(W / (b.w + 0.7), H / (b.h + 2.6), 64)); ox = (W - b.w * T) / 2; oy = Math.max(T * 0.45, (H - (b.h + 2.2) * T) / 2);
  }
  const X = x => ox + x * T, Y = y => oy + y * T;

  function drawFloor(s) {
    const b = bld(s), key = [W, H, T, s.level, g.dpr].join(); if (key === floorKey) return; floorKey = key;
    floor = document.createElement('canvas'); floor.width = canvas.width; floor.height = canvas.height; const f = floor.getContext('2d'); f.scale(g.dpr, g.dpr);
    f.fillStyle = C.road; f.fillRect(0, 0, W, H);
    f.fillStyle = C.walk; f.fillRect(0, Y(b.h), W, T * 2.15); f.strokeStyle = C.walk2; f.lineWidth = 1.5;
    for (let x = Math.floor(-ox / T) - 1; X(x) < W; x += 2) { f.beginPath(); f.moveTo(X(x), Y(b.h)); f.lineTo(X(x), Y(b.h + 2.15)); f.stroke(); }
    f.fillStyle = '#8f87a3'; f.fillRect(0, Y(b.h + 2.15), W, T * 0.12);
    const w = T * 0.3; box(f, X(0) - w, Y(0) - w - 2, b.w * T + 2 * w, b.h * T + 2 * w, 6, C.wall); box(f, X(0) - w * 0.55, Y(0) - w * 0.55 - 2, b.w * T + w * 1.1, b.h * T + w * 1.1, 4, C.wallTop);
    for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) {
      const kitchen = y <= b.k; f.fillStyle = kitchen ? ((x + y) % 2 ? C.tile : C.tile2) : (x + y) % 2 ? C.wood : C.wood2; f.fillRect(X(x), Y(y), T + 0.5, T + 0.5);
      if (!kitchen) { f.strokeStyle = C.seam; f.globalAlpha = 0.45; f.lineWidth = 1; for (const q of [0.33, 0.66]) { f.beginPath(); f.moveTo(X(x), Y(y + q)); f.lineTo(X(x + 1), Y(y + q)); f.stroke(); } f.globalAlpha = 1; }
    }
    f.fillStyle = 'rgba(50,19,41,.2)'; f.fillRect(X(0), Y(0), b.w * T, T * 0.12); f.fillRect(X(0), Y(0), T * 0.1, b.h * T);
    // door and mat
    f.fillStyle = C.wood; f.fillRect(X(doorX(s)), Y(b.h) - 2, T, w + 4); box(f, X(doorX(s)) + T * 0.08, Y(b.h) + w + 2, T * 0.84, T * 0.34, 3, '#d8352a');
    // the pass
    for (const [x, n] of bars(s)) { const px = X(x) + (x ? 0 : -1), w = n * T + (x ? 0 : 1); box(f, px, Y(b.k) + T * 0.16, w, T * 0.8, 6, 'rgba(50,19,41,.25)'); box(f, px, Y(b.k) + T * 0.08, w, T * 0.78, 6, C.pass); box(f, px + 3, Y(b.k) + T * 0.12, w - 6, T * 0.6, 4, C.passTop); }
  }

  const METAL = [['#eef1f3', '#c3ccd2'], ['#b9c7d3', '#8296a6'], ['#3b3a48', '#c99a2e']];
  function station(i) {
    const x = X(i.x), y = Y(i.y), p = T * 0.05, [face, trim] = METAL[i.tier], on = i.user || i.cook?.t > 0; box(g, x + p, y + p + T * 0.07, T - 2 * p, T - 2 * p, 6, 'rgba(50,19,41,.3)'); box(g, x + p, y + p, T - 2 * p, T - 2.6 * p, 6, trim); box(g, x + p * 2, y + p * 2, T - 4 * p, T - 4.8 * p, 4, face);
    const u = T, cx = x + u / 2, cy = y + u * 0.48;
    if (i.kind === 'fridge') { g.strokeStyle = trim; g.lineWidth = 2; g.beginPath(); g.moveTo(x + u * 0.14, y + u * 0.4); g.lineTo(x + u * 0.86, y + u * 0.4); g.stroke(); box(g, x + u * 0.2, y + u * 0.2, u * 0.08, u * 0.13, 2, trim); box(g, x + u * 0.2, y + u * 0.48, u * 0.08, u * 0.24, 2, trim); emoji(g, '❄️', cx + u * 0.12, cy + u * 0.12, u * 0.32); if (i.stock !== undefined) { const m = STATIONS.fridge.meals[i.tier]; label(cx, y + u * 0.95, `${i.stock}/${m}`, i.stock <= m * 0.2 ? C.bad : C.ink); } }
    else if (i.kind === 'stove') for (const [a, b] of [[0.32, 0.31], [0.68, 0.31], [0.32, 0.67], [0.68, 0.67]]) { dot(g, x + u * a, y + u * b, u * 0.13, '#2b2733'); dot(g, x + u * a, y + u * b, u * 0.075, on ? '#ff6a2b' : '#5a5466'); }
    else if (i.kind === 'counter') { box(g, x + u * 0.2, y + u * 0.24, u * 0.6, u * 0.46, 4, '#d9a05b'); box(g, x + u * 0.26, y + u * 0.3, u * 0.34, u * 0.34, 3, '#c98c46'); emoji(g, '🔪', x + u * 0.66, cy, u * 0.34); }
    else if (i.kind === 'oven') { box(g, x + u * 0.18, y + u * 0.34, u * 0.64, u * 0.4, 4, '#2b2733'); box(g, x + u * 0.24, y + u * 0.4, u * 0.52, u * 0.28, 3, on ? '#ff8a2b' : '#6a5866'); for (const a of [0.28, 0.5, 0.72]) dot(g, x + u * a, y + u * 0.23, u * 0.05, trim); }
    else {
      box(g, x + u * 0.16, y + u * 0.18, u * 0.68, u * 0.6, 8, '#7fc4e0'); box(g, x + u * 0.2, y + u * 0.24, u * 0.6, u * 0.5, 7, '#a9def0');
      const room = STATIONS.sink.room[i.tier], n = Math.ceil(i.dirty / room * 5); for (let k = 0; k < n; k++) plate(cx - u * 0.06 + k * u * 0.03, cy + u * 0.12 - k * u * 0.05, u * 0.17, true);
      label(cx, y + u * 0.95, `${i.dirty}/${room}`, i.dirty + 2 > room ? C.bad : C.ink);
    }
  }
  function heat(i, r) { // food left cooking, with its timer, then a tick when it is ready
    const x = X(i.x + 0.5), y = Y(i.y + 0.48), ok = i.cook.t <= 0; plate(x, y, T * 0.29); emoji(g, r.icon, x, y, T * 0.4);
    if (ok) { dot(g, X(i.x + 0.82), Y(i.y + 0.18), T * 0.18, C.good); g.beginPath(); g.moveTo(X(i.x + 0.74), Y(i.y + 0.18)); g.lineTo(X(i.x + 0.8), Y(i.y + 0.24)); g.lineTo(X(i.x + 0.9), Y(i.y + 0.11)); g.strokeStyle = '#fff'; g.lineWidth = Math.max(2, T * 0.06); g.stroke(); }
    else ring(X(i.x + 0.82), Y(i.y + 0.18), 1 - i.cook.t / i.cook.len);
  }
  function plate(x, y, r, dirty) { dot(g, x, y + r * 0.14, r, 'rgba(50,19,41,.25)'); dot(g, x, y, r, '#fff'); g.strokeStyle = '#d5d9df'; g.lineWidth = 1; g.beginPath(); g.arc(x, y, r * 0.68, 0, 7); g.stroke(); if (dirty) { dot(g, x - r * 0.2, y, r * 0.24, '#b0713a'); dot(g, x + r * 0.28, y + r * 0.2, r * 0.13, '#c9472f'); } }
  function label(x, y, text, fill) { g.font = `800 ${Math.max(9, T * 0.24)}px Nunito, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; const w = g.measureText(text).width + 8, h = Math.max(12, T * 0.3); box(g, x - w / 2, y - h / 2, w, h, h / 2, fill); g.fillStyle = '#fff'; g.fillText(text, x, y + 0.5); }
  const CLOTH = [['#9a5a30', '#b87040', '#8a4e28'], ['#c9d6e8', '#ffffff', '#d8352a'], ['#1c4a4f', '#2b6b70', '#f2c14e']];
  function table(i) {
    const p = T * 0.06, x = X(i.x) + p, y = Y(i.y) + p, w = i.w * T - 2 * p, h = i.h * T - 2 * p, [edge, top, trim] = CLOTH[i.tier];
    box(g, x, y + T * 0.08, w, h, T * 0.2, 'rgba(50,19,41,.3)'); box(g, x, y, w, h, T * 0.2, edge); box(g, x + p, y + p, w - 2 * p, h - 2 * p, T * 0.15, top);
    if (i.tier) { rr(g, x + p * 1.8, y + p * 1.8, w - p * 3.6, h - p * 3.6, T * 0.1); g.strokeStyle = trim; g.lineWidth = 2; g.stroke(); }
    for (const [cx, cy] of cells(i)) { dot(g, X(cx + 0.5), Y(cy + 0.5), T * 0.27, 'rgba(50,19,41,.09)'); }
  }
  // the colored edge: length and color both show how much patience is left
  function edge(i, v) {
    const p = T * 0.05, x = X(i.x) + p, y = Y(i.y) + p, w = i.w * T - 2 * p, h = i.h * T - 2 * p, len = 2 * (w + h) - T * 0.34;
    rr(g, x, y, w, h, T * 0.2); g.lineWidth = Math.max(3, T * 0.1); g.strokeStyle = 'rgba(50,19,41,.35)'; g.stroke(); g.strokeStyle = mood(v); g.setLineDash([len * v, len]); g.stroke(); g.setLineDash([]);
  }
  const mood = v => v > 0.55 ? C.good : v > 0.25 ? C.warn : C.bad;
  function ring(x, y, v) { dot(g, x, y, T * 0.17, C.ink); g.beginPath(); g.moveTo(x, y); g.arc(x, y, T * 0.13, -1.57, -1.57 + 6.28 * v); g.fillStyle = '#ffc531'; g.fill(); }
  function bubble(x, y, ch, fill = '#fff') { const r = T * 0.27, k = 1 + Math.sin(performance.now() / 180) * 0.05; g.beginPath(); g.moveTo(x - r * 0.4, y + r * 0.7); g.lineTo(x, y + r * 1.45); g.lineTo(x + r * 0.4, y + r * 0.7); g.fillStyle = fill; g.fill(); dot(g, x, y, r * k, fill); emoji(g, ch, x, y, r * 1.25); }
  function walker(a, ch, size = 0.74) {
    const [px, py] = pos(a), hop = a.mv ? Math.abs(Math.sin(a.t * Math.PI)) * 0.1 : 0, x = X(px + 0.5), y = Y(py + 0.5);
    g.beginPath(); g.ellipse(x, y + T * 0.34, T * 0.26, T * 0.09, 0, 0, 7); g.fillStyle = 'rgba(50,19,41,.3)'; g.fill(); emoji(g, ch, x, y - hop * T, T * size); return [x, y - hop * T];
  }

  function draw(s, place) {
    fit(s); drawFloor(s); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(floor, 0, 0); g.setTransform(g.dpr, 0, 0, g.dpr, 0, 0);
    const b = bld(s), hide = place?.moveId, now = performance.now();
    for (const i of s.items) { if (i.id === hide) g.globalAlpha = 0.3; if (isStation(i.kind)) { station(i); const k = i.cook && s.tickets.find(q => q.id === i.cook.k); if (k) heat(i, RECIPES[k.r]); } else if (isTable(i.kind)) table(i); else { g.beginPath(); g.ellipse(X(i.x + 0.5), Y(i.y + 0.84), T * 0.3, T * 0.09, 0, 0, 7); g.fillStyle = 'rgba(50,19,41,.3)'; g.fill(); emoji(g, DECOR[i.kind].icon[i.tier], X(i.x + 0.5), Y(i.y + 0.5), T * 0.76); } g.globalAlpha = 1; }
    const seen = {}; for (const k of s.tickets) if (k.st === 'pass') { const n = seen[k.px] = (seen[k.px] || 0) + 1; plate(X(k.px + 0.5) + (n - 1) * T * 0.12, Y(b.k + 0.42), T * 0.33); emoji(g, RECIPES[k.r].icon, X(k.px + 0.5) + (n - 1) * T * 0.12, Y(b.k + 0.42), T * 0.44); }
    for (const i of s.items) if (i.dirt) cells(i).slice(0, i.dirt).forEach(([x, y]) => plate(X(x + 0.5), Y(y + 0.5), T * 0.27, true));

    const people = [];
    for (const q of s.groups) {
      const t = s.items.find(i => i.id === q.tid), sat = ['think', 'order', 'food', 'pay'].includes(q.st);
      if (sat) {
        edge(t, Math.max(0, q.pat));
        cells(t).slice(0, q.mem.length).forEach(([x, y], n) => {
          const m = q.mem[n], cx = X(x + 0.5), cy = Y(y + 0.5);
          if (m.dish && !m.done) { plate(cx, cy, T * 0.36); emoji(g, RECIPES[m.want].icon, cx, cy, T * 0.52); }
          else { emoji(g, m.icon, cx, cy, T * 0.7); if (m.want && !m.dish) { dot(g, cx + T * 0.27, cy - T * 0.27, T * 0.17, '#fff'); emoji(g, RECIPES[m.want].icon, cx + T * 0.27, cy - T * 0.27, T * 0.23); } }
        });
      } else for (const m of q.mem) people.push([pos(m)[1], () => { const [x, y] = walker(m, m.icon, 0.7); if (q.st === 'queue' && q.here) { box(g, x - T * 0.3, y + T * 0.38, T * 0.6, T * 0.1, 3, 'rgba(50,19,41,.5)'); box(g, x - T * 0.3, y + T * 0.38, T * 0.6 * Math.max(0, q.pat), T * 0.1, 3, mood(q.pat)); } if (q.why && m === q.mem[0]) bubble(x + T * 0.2, y - T * 0.55, '😠'); }]);
    }
    for (const p of s.staff) people.push([pos(p)[1] + 0.01, () => {
      const [x, y] = walker(p, p.role === 'cook' ? '🧑‍🍳' : '🤵', 0.8), j = p.job;
      if (p.role === 'host') { dot(g, x + T * 0.26, y + T * 0.24, T * 0.16, '#ffc531'); g.fillStyle = C.ink; g.font = `900 ${T * 0.24}px Nunito, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('M', x + T * 0.26, y + T * 0.25); }
      if (p.carry?.food) { for (let n = 0; n < (p.carry.n || 1); n++) { plate(x + T * (0.24 - n * 0.48), y + T * 0.16, T * 0.2); emoji(g, RECIPES[p.carry.food].icon, x + T * (0.24 - n * 0.48), y + T * 0.16, T * 0.27); } }
      if (p.carry?.dirty) for (let n = 0; n < p.carry.dirty; n++) plate(x + T * 0.22, y + T * (0.2 - n * 0.06), T * 0.17, true);
      if (p.train) { emoji(g, '📖', x, y + T * 0.24, T * 0.4); ring(x + T * 0.28, y - T * 0.32, 1 - p.train.t / STAFF.trainTime); }
      if (j?.t === 'restock' && j.ph === 'work') { emoji(g, '📦', x - T * 0.28, y - T * 0.3, T * 0.36); ring(x + T * 0.28, y - T * 0.32, 1 - j.t2 / j.len); }
      else if (j?.ph === 'work') { emoji(g, RECIPES[s.tickets.find(k => k.id === j.k)?.r]?.icon || '🍽️', x - T * 0.28, y - T * 0.3, T * 0.32); ring(x + T * 0.28, y - T * 0.32, 1 - j.t / j.len); }
      else if (j?.left) ring(x + T * 0.28, y - T * 0.32, 1 - j.left / j.len);
    }]);
    people.sort((a, c) => a[0] - c[0]).forEach(p => p[1]());
    for (const q of s.groups) if (q.st === 'order' || q.st === 'pay') { const t = s.items.find(i => i.id === q.tid); bubble(X(t.x + t.w - 0.1), Y(t.y) - T * 0.05, q.st === 'order' ? '✋' : '💵', q.st === 'order' ? '#ffe08a' : '#fff'); }

    // evening light, then closed
    if (s.phase === 'open' && s.t > 100) { g.fillStyle = `rgba(70,20,90,${Math.min(0.16, (s.t - 100) / 500)})`; g.fillRect(0, 0, W, H); }
    if (s.phase === 'closed' && !place) { g.fillStyle = 'rgba(50,19,60,.3)'; g.fillRect(0, 0, W, H); g.save(); g.translate(X(doorX(s) + 0.5), Y(b.h + 0.95)); g.rotate(-0.04); g.font = `${T * 0.5}px "Lilita One", sans-serif`; box(g, -T * 1.25, -T * 0.4, T * 2.5, T * 0.8, 8, '#d8352a'); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('Closed', 0, T * 0.03); g.restore(); }

    if (place) {
      const st = isStation(place.kind); g.fillStyle = 'rgba(50,19,41,.5)'; if (st) g.fillRect(X(0), Y(b.k - 1), b.w * T, (b.h - b.k + 1) * T); else g.fillRect(X(0), Y(0), b.w * T, (b.k + 1) * T);
      g.strokeStyle = 'rgba(50,19,41,.35)'; g.lineWidth = 1; for (let y = st ? 0 : b.k + 1; y < (st ? b.k - 1 : b.h); y++) for (let x = 0; x < b.w; x++) g.strokeRect(X(x) + 0.5, Y(y) + 0.5, T, T);
      const bad = canPlace(s, place.kind, place.x, place.y, place.rot, place.moveId || 0), it = { id: 0, kind: place.kind, tier: place.tier, x: place.x, y: place.y, w: place.w, h: place.h, dirty: 0, user: 0 };
      g.globalAlpha = 0.9; if (st) station(it); else if (isTable(it.kind)) table(it); else emoji(g, DECOR[it.kind].icon[it.tier], X(it.x + 0.5), Y(it.y + 0.5), T * 0.76); g.globalAlpha = 1;
      const k = 2 + Math.sin(now / 160); rr(g, X(it.x) - k, Y(it.y) - k, it.w * T + 2 * k, it.h * T + 2 * k, 8); g.strokeStyle = bad ? C.bad : C.good; g.lineWidth = 4; g.stroke(); g.globalAlpha = 0.25; g.fillStyle = bad ? C.bad : C.good; g.fill(); g.globalAlpha = 1;
    }
    floats = floats.filter(f => now - f.at < 1300);
    for (const f of floats) { const a = (now - f.at) / 1300; g.globalAlpha = 1 - a * a; g.font = `${Math.max(15, T * 0.46)}px "Lilita One", sans-serif`; g.textAlign = 'center'; g.lineWidth = 4; g.strokeStyle = C.ink; g.fillStyle = f.fill; const y = Y(f.y) - a * T * 0.9; g.strokeText(f.text, X(f.x + 0.5), y); g.fillText(f.text, X(f.x + 0.5), y); g.globalAlpha = 1; }
  }
  return { draw, tile: (px, py) => [Math.floor((px - ox) / T), Math.floor((py - oy) / T)], float: (x, y, text, fill) => floats.push({ x, y, text, fill, at: performance.now() }) };
}
