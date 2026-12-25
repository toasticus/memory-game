import { useEffect, useRef, useState } from 'preact/hooks';
import { ACTIVITIES, useApp } from '../store/app';
import { ActivityHeader } from './Activity';
import { Result } from './Result';
import {
  COLS, EATS, EMOJI, FC_LEVELS, MAX_MISTAKES, MISTAKE_COST, NEEDS, QUEUE_LEN, ROWS, check, currentFcLevel, fcPoints,
  anyFits, hidesNow, clearRows, dealUnlimited, makeFcPuzzle, neighbours, randomBase, startBoard,
  unlimitedPoints, unlimitedTileMs,
  type Board, type FcPuzzle, type Spot, type Tile,
} from '../logic/foodchain';
import type { FoodChainRoundStats } from '../model/types';
import * as sfx from '../logic/sfx';

/**
 * Food Chain 2.11: tiles hide by count, like Hidden Pipes: once 4 / 3 / 2 / 1 newer tiles are placed (Easy to Very Hard).
 * The hide-delay buttons gave way to a Practice checkbox.
 * Food Chain 2.7: Unlimited Chain, an endless mode picked on the intro screen. A full row with a full row above it
 * drops off the board, tiles are dealt one at a time so each fits somewhere, the timer shrinks after the first
 * round's worth of tiles, and the round ends on the third mistake. Its rounds are kept apart from the app's.
 * Food Chain 2.4: a falling snail leaves a pink trail over the empty cells it passes, and the queue never deals
 * three of a kind in a row.
 * Food Chain 2.2: an intro screen picks the level and how soon tiles hide. Tiles hide after landing
 * (bottom-row tiles stay visible until covered). Eaten tiles, and the tiles around a failed drop, show again
 * for a moment. Three mistakes end the round. Eating, placing, mistakes and the last three seconds have sounds.
 */

const info = ACTIVITIES.find((a) => a.id === 'food-chain')!;
const EAT_SOUND: Record<Tile, (() => void) | null> = { duck: sfx.quack, fish: sfx.splash, bear: sfx.growl, snail: sfx.crunch, plant: null };
const PEEK_MS = 1200;
const HUH_MS = 1300;
/** The end-of-round reveal spreads out from the last tile over about this long. */
const REVEAL_MS = 1500;

export function FoodChain({ onExit }: { onExit: () => void }) {
  const app = useApp();
  const level = () => currentFcLevel(app.rounds.filter((r) => r.activity === 'food-chain' && r.foodChain)
    .sort((a, b) => a.startedAt - b.startedAt).map((r) => r.foodChain!));
  const [game, setGame] = useState<ReturnType<typeof newGame> | null>(null);
  if (!game) {
    return <Intro earned={level()} onExit={onExit} onStart={(lv, practice, unlimited) => {
      sfx.unlockAudio();
      setGame(newGame(lv, practice, unlimited));
    }} />;
  }
  return <Round key={game.id} level={game.level} practice={game.practice} unlimited={game.unlimited} puzzle={game.puzzle}
    startedAt={game.startedAt} onExit={onExit}
    onAgain={() => setGame(newGame(game.unlimited || game.practice ? game.level : level(), game.practice, game.unlimited))} />;
}

function newGame(level: number, practice: boolean, unlimited: boolean) {
  const puzzle: FcPuzzle = unlimited ? { base: randomBase(), queue: [], traps: 0 } : makeFcPuzzle(FC_LEVELS[level]);
  return { id: Date.now(), level, practice, unlimited, puzzle, startedAt: Date.now() };
}

/** Unlimited rounds are kept here, apart from the app's rounds, so they stay out of Stats, levels and rewards. */
const UNLIMITED_KEY = 'foodChain.unlimitedRounds';
function saveUnlimited(r: FoodChainRoundStats & { startedAt: number; durationMs: number; points: number }) {
  try {
    const all = JSON.parse(localStorage.getItem(UNLIMITED_KEY) ?? '[]');
    all.push(r);
    localStorage.setItem(UNLIMITED_KEY, JSON.stringify(all));
  } catch { /* private mode */ }
}

const LEVEL_NOTES = ['No timer · no snails', '10 s per tile · no snails', '6 s per tile · 1 snail', '4 s per tile · 2 snails'];

function Intro({ earned, onStart, onExit }: {
  earned: number; onStart: (level: number, practice: boolean, unlimited: boolean) => void; onExit: () => void;
}) {
  const [level, setLevel] = useState(earned);
  const [practice, setPractice] = useState(false);
  const [unlimited, setUnlimited] = useState(false);
  return (
    <div class="screen activity food-chain">
      <ActivityHeader title={info.title} onExit={onExit} />
      <div class="fc-intro fade-in-late">
        <div class="deco fc-rules">
          <h2>How to play</h2>
          <p>Drop each tile into a column. Every animal must land next to something it eats: directly below it, or beside it.</p>
          <ul>
            <li>{EMOJI.bear} eats {EMOJI.duck} {EMOJI.fish} and needs <b>two</b></li>
            <li>{EMOJI.duck} eats {EMOJI.fish} {EMOJI.plant} {EMOJI.snail}</li>
            <li>{EMOJI.fish} and {EMOJI.snail} eat {EMOJI.plant}</li>
            <li>{EMOJI.plant} goes anywhere, except above a {EMOJI.snail}</li>
          </ul>
          <p>{practice ? 'Tiles stay visible.' : hideRule(FC_LEVELS[level].visible)} Three mistakes end the round.</p>
        </div>
        <div class="fc-setting">
          <span class="sc muted fc-small">level</span>
          <div class="fc-choices fc-levels" role="group" aria-label="Level">
            {FC_LEVELS.map((l, k) => (
              <button key={k} type="button" aria-pressed={level === k} onClick={() => setLevel(k)}>
                {l.name}{k === earned && <i class="fc-earned" aria-label="your level" />}
              </button>
            ))}
          </div>
          <span class="fc-note">{LEVEL_NOTES[level]}{level === earned ? ' · your level' : ''}</span>
        </div>
        <label class="fc-setting fc-check">
          <input type="checkbox" checked={practice} onChange={(e) => setPractice((e.target as HTMLInputElement).checked)} />
          <span><b>Practice</b><span class="fc-note">Never hide tiles. No points, and the round isn't saved.</span></span>
        </label>
        <label class="fc-setting fc-check">
          <input type="checkbox" checked={unlimited} onChange={(e) => setUnlimited((e.target as HTMLInputElement).checked)} />
          <span><b>Unlimited Chain</b>
            <span class="fc-note">A full row with a full row above it drops off. Play until three mistakes; the timer
              speeds up after {QUEUE_LEN} tiles. Not counted in Stats.</span></span>
        </label>
        <button type="button" class="btn-ink btn-wide fc-start" onClick={() => onStart(level, practice, unlimited)}>Start</button>
      </div>
    </div>
  );
}

const hideRule = (visible: number) => (visible === 1
  ? 'Each tile hides as soon as the next one is placed.' : `Each tile hides once ${visible} more are placed.`);

export const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
export const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
export const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
const keyOf = (s: Spot) => `${s.c}-${s.r}`;

export function play(el: Element | null, frames: Keyframe[], opts: KeyframeAnimationOptions): Promise<unknown> {
  if (!el || reduced() || typeof (el as HTMLElement).animate !== 'function') return Promise.resolve();
  return (el as HTMLElement).animate(frames, opts).finished.catch(() => undefined);
}

type End = 'cleared' | 'mistakes';
type Phase =
  | { k: 'play' }
  | { k: 'ending'; end: End }
  | { k: 'result'; stats: FoodChainRoundStats; points: number; endedAt: number };

interface Feedback { text: string; sub?: string }

function Round({ level, practice, unlimited, puzzle, startedAt, onExit, onAgain }: {
  level: number; practice: boolean; unlimited: boolean; puzzle: FcPuzzle; startedAt: number; onExit: () => void; onAgain: () => void;
}) {
  const app = useApp();
  const lvl = FC_LEVELS[level];
  /** Nothing hides, so the round is unscored and isn't saved. */
  /** Tiles hide once this many newer ones are placed; null in practice, where nothing hides. */
  const visible = practice ? null : lvl.visible;
  /** Every placement so far, newest last: the keys it hides and the row shift when it was placed. */
  const laid = useRef<{ keys: string[]; since: number }[]>([]);
  const snails = lvl.snails[1] > 0;
  const [board, setBoard] = useState<Board>(() => startBoard(puzzle.base));
  // The tiles dealt so far. A normal round has its whole queue; an Unlimited one deals the next tile as it goes.
  const [queue, setQueue] = useState<Tile[]>(() => {
    if (!unlimited) return puzzle.queue;
    const b = startBoard(puzzle.base);
    const first = dealUnlimited(b, null, [], level);
    return [first, dealUnlimited(b, first, [first], level)];
  });
  const [placed, setPlaced] = useState(0);
  /** Rows dropped so far: a tile's spot moves down by this much, so timers set earlier can find it again. */
  const shift = useRef(0);
  const [idx, setIdx] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [busy, setBusy] = useState(false);
  const [phase, setPhase] = useState<Phase>({ k: 'play' });
  const [huh, setHuh] = useState<Spot | null>(null);
  const [active, setActive] = useState<Spot | null>(null);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [peek, setPeek] = useState<Set<string>>(new Set());
  const [flash, setFlash] = useState<Record<string, number>>({});
  const [revealFrom, setRevealFrom] = useState<Spot | null>(null);
  const [fb, setFb] = useState<Feedback | null>(null);
  const [tileStart, setTileStart] = useState(Date.now());
  const [now, setNow] = useState(Date.now());
  const boardRef = useRef<HTMLDivElement>(null);
  const hiddenRef = useRef(hidden);
  hiddenRef.current = hidden;
  const lastSpot = useRef<Spot | null>(null);
  const timers = useRef<number[]>([]);
  const later = (ms: number, fn: () => void) => { timers.current.push(window.setTimeout(fn, ms)); };
  useEffect(() => () => timers.current.forEach((t) => clearTimeout(t)), []);

  const current = queue[idx] as Tile | undefined;
  const next = queue[idx + 1] as Tile | undefined;
  const limitMs = unlimited ? unlimitedTileMs(level, placed) : lvl.tileS === null ? null : lvl.tileS * 1000;
  const timed = limitMs !== null && phase.k === 'play' && !busy && current !== undefined;
  const leftMs = limitMs !== null ? Math.max(0, limitMs - (now - tileStart)) : 0;

  useEffect(() => {
    if (!timed) return;
    const t = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(t);
  }, [timed]);

  /** Where tiles that were at these keys are now, after any rows dropped since `since`; dropped tiles are left out. */
  const moved = (keys: string[], since: number) => {
    const d = shift.current - since;
    if (!d) return keys;
    return keys.flatMap((k) => { const [c, r] = k.split('-').map(Number); return r - d >= 0 ? [`${c}-${r - d}`] : []; });
  };
  const bump = (keys: string[]) => setFlash((f) => {
    const n = { ...f };
    keys.forEach((x) => { n[x] = (n[x] ?? 0) + 1; });
    return n;
  });
  const hide = (keys: string[]) => {
    setHidden((h) => new Set([...h, ...keys]));
    bump(keys);
  };
  /** Show some hidden tiles for a moment, then flash them hidden again. */
  const peekAt = (keys: string[]) => {
    if (!keys.length) return;
    setPeek((p) => new Set([...p, ...keys]));
    const since = shift.current;
    later(PEEK_MS, () => {
      const now = moved(keys, since);
      setPeek((p) => { const n = new Set(p); now.forEach((x) => n.delete(x)); return n; });
      bump(now.filter((x) => hiddenRef.current.has(x)));
    });
  };
  const say = (f: Feedback, ms = 1800) => {
    setFb(f);
    later(ms, () => setFb((cur) => (cur === f ? null : cur)));
  };

  const placedOf = (b: Board) => b.reduce((n, col) => n + col.length, 0) - COLS;

  const finish = (end: End, from: Spot | null, finalBoard: Board, finalMistakes: number, finalPlaced = placed) => {
    if (end === 'cleared') sfx.cleared();
    setPhase({ k: 'ending', end });
    setPeek(new Set());
    setRevealFrom(from ?? { c: (COLS - 1) / 2, r: (ROWS - 1) / 2 });
    later(REVEAL_MS + 900, () => {
      const endedAt = Date.now();
      if (unlimited) {
        const stats: FoodChainRoundStats = { level, placed: finalPlaced, total: finalPlaced, end, mistakes: finalMistakes, visible, unlimited: true };
        const points = practice ? 0 : unlimitedPoints(level, finalPlaced);
        if (!practice) saveUnlimited({ ...stats, startedAt, durationMs: endedAt - startedAt, points });
        setPhase({ k: 'result', stats, points, endedAt });
        return;
      }
      const stats: FoodChainRoundStats = { level, placed: placedOf(finalBoard), total: QUEUE_LEN, end, mistakes: finalMistakes, visible };
      const points = fcPoints(stats);
      if (!practice) app.addRound({ activity: 'food-chain', day: app.day, startedAt, durationMs: endedAt - startedAt, input: 'typing', points, answers: [], foodChain: stats });
      setPhase({ k: 'result', stats, points, endedAt });
    });
  };

  /** Move on to the next tile, or end the round at the end of the queue. */
  const advance = (b: Board, m: number) => {
    const n = idx + 1;
    if (unlimited) {
      // The tile shown as Next was dealt before this drop; after a mistake or a skip it may no longer fit.
      // Then deal one that does, or, when nothing fits anywhere, a plant (placing it is a mistake).
      const q = queue.slice(0, n + 1);
      if (!q[n] || !b.some((_, c) => check(b, c, q[n]).ok)) {
        if (anyFits(b)) q[n] = dealUnlimited(b, null, q.slice(0, n), level);
        else {
          q[n] = 'plant';
          later(HUH_MS + 400, () => say({ text: 'Nothing fits anywhere', sub: 'Every open column has a snail. Drop this plant to free the board.' }, 3600));
        }
      }
      q.push(dealUnlimited(b, q[n], q, level));
      setQueue(q);
    }
    setIdx(n);
    if (!unlimited && n >= QUEUE_LEN) { finish('cleared', lastSpot.current, b, m); return; }
    setTileStart(Date.now());
    setNow(Date.now());
    setBusy(false);
  };

  // The last three seconds tick: a tick on each whole second and a quieter tock on each half (3, 2.5 … 0.5 s left).
  const lastTick = useRef<number | null>(null);
  useEffect(() => { lastTick.current = null; }, [tileStart]);
  useEffect(() => {
    if (!timed || leftMs <= 0 || leftMs > 3000) return;
    const half = Math.ceil(leftMs / 500); // 6 at 3.0 s … 1 at 0.5 s
    if (lastTick.current === null || half < lastTick.current) {
      lastTick.current = half;
      sfx.tick(half % 2 === 1);
    }
  }, [timed, leftMs]);

  // Running out of time is a mistake; that tile is skipped.
  useEffect(() => {
    if (!timed || leftMs > 0) return;
    const m = mistakes + 1;
    setMistakes(m);
    if (m >= MAX_MISTAKES) { sfx.gameOver(); setBusy(true); finish('mistakes', lastSpot.current, board, m); return; }
    sfx.mistake();
    say({ text: "Time's up", sub: m >= MAX_MISTAKES ? 'Third mistake' : unlimited || practice ? `Mistake ${m} of ${MAX_MISTAKES}` : `Mistake ${m} of ${MAX_MISTAKES} · −${MISTAKE_COST} points` });
    advance(board, m);
  }, [timed, leftMs]);

  const cellEl = (s: Spot) => boardRef.current?.querySelector(`[data-pos="${keyOf(s)}"]`) ?? null;

  // A falling snail leaves a pink trail: each empty cell it passes (where plants are now banned) flashes pink
  // as the snail reaches it, then fades over two seconds.
  const trailPink = (c: number, row: number, fallMs: number) => {
    const slots = boardRef.current?.querySelectorAll<HTMLElement>('.fc-slots i');
    if (!slots) return;
    const pink = getComputedStyle(boardRef.current!).getPropertyValue('--t-snail').trim() || '#F1C6D3';
    const dist = ROWS - row;
    for (let r = row + 1; r < ROWS; r++) {
      // The snail's top edge reaches the top of cell r when it has fallen (ROWS - 1 - r) of its dist cells.
      const at = fallMs * timeForProgress((ROWS - 1 - r) / dist);
      slots[(ROWS - 1 - r) * COLS + c]?.animate(
        [{ backgroundColor: pink }, { backgroundColor: 'transparent' }],
        { duration: SNAIL_TRAIL_MS, delay: at, easing: 'cubic-bezier(.4,0,.6,1)' });
    }
  };

  // A plant dropped above a snail: the whole column above the lowest snail flashes pink, the area plants can't use.
  const flashAboveSnail = (c: number, snailRow: number) => {
    const host = boardRef.current?.querySelector<HTMLElement>('.fc-board');
    if (!host) return;
    const el = document.createElement('div');
    el.className = 'fc-colflash';
    el.style.left = `${(c * 100) / COLS}%`;
    el.style.height = `${((ROWS - 1 - snailRow) * 100) / ROWS}%`;
    host.appendChild(el);
    const done = () => el.remove();
    if (reduced() || typeof el.animate !== 'function') { later(SNAIL_TRAIL_MS, done); return; }
    el.animate([{ opacity: 1 }, { opacity: 1, offset: 0.2 }, { opacity: 0 }], { duration: SNAIL_TRAIL_MS, easing: 'ease-in' }).finished.then(done, done);
  };

  const dropInto = async (c: number) => {
    if (busy || phase.k !== 'play' || current === undefined) return;
    const res = check(board, c, current);
    if (!res.ok && res.reason === 'full') return;
    setBusy(true);
    const spot = { c, r: res.row };
    const around = neighbours(board, c);
    const nextBoard = board.map((col, i) => (i === c ? [...col, current] : col));
    setBoard(nextBoard);
    setActive(spot);
    lastSpot.current = spot;
    const nowPlaced = placed + 1;
    setPlaced(nowPlaced);
    // Each tile hides once enough newer ones are placed (wrong drops count too); a bottom-row tile hides with the
    // tile that covers it.
    laid.current.push({ keys: spot.r === 1 ? [keyOf(spot), keyOf({ c, r: 0 })] : [keyOf(spot)], since: shift.current });
    const due = visible === null ? undefined : hidesNow(laid.current, visible);
    if (due) { const keys = moved(due.keys, due.since); if (keys.length) hide(keys); }
    await nextFrame();
    const el = cellEl(spot);
    const dist = ROWS - res.row;
    const fallMs = 110 + 55 * dist;
    if (current === 'snail') trailPink(c, res.row, fallMs);
    await play(el, [{ transform: `translateY(${-dist * 100}%)` }, { transform: 'translateY(0)' }],
      { duration: fallMs, easing: FALL_EASE });
    await play(el, [
      { transform: 'translateY(0) scale(1, 1)' },
      { transform: 'translateY(0) scale(1.1, .86)', offset: 0.28 },
      { transform: 'translateY(-11%) scale(.97, 1.04)', offset: 0.65 },
      { transform: 'translateY(0) scale(1, 1)' },
    ], { duration: 240, easing: 'ease-out' });

    const m = res.ok ? mistakes : mistakes + 1;
    if (!res.ok) (m >= MAX_MISTAKES ? sfx.gameOver : sfx.mistake)();
    else if (current === 'plant') sfx.pop();

    if (!res.ok) {
      // Show what was really there: the tiles around it, or the snail below a plant.
      const shown = res.reason === 'snail'
        ? board[c].map((t, r) => (t === 'snail' ? { c, r } : null)).filter((s): s is Spot => s !== null)
        : around;
      peekAt(shown.map(keyOf));
      if (res.reason === 'snail') flashAboveSnail(c, shown[0]?.r ?? 0);
      setHuh(spot);
      setMistakes(m);
      setActive(null);
      if (m >= MAX_MISTAKES) {
        await wait(HUH_MS);
        setHuh(null);
        finish('mistakes', spot, nextBoard, m, nowPlaced);
        return;
      }
      say({ text: res.reason === 'snail' ? 'No plants above a snail' : 'Nothing to eat there', sub: m >= MAX_MISTAKES ? 'Third mistake' : unlimited || practice ? `Mistake ${m} of ${MAX_MISTAKES}` : `Mistake ${m} of ${MAX_MISTAKES} · −${MISTAKE_COST} points` }, 2200);
      await wait(HUH_MS);
      setHuh(null);
      advance(await dropRows(nextBoard), m);
      return;
    }

    peekAt(res.food.map(keyOf));
    for (const f of res.food) {
      const dx = f.c - c, dy = f.r === res.row ? 0 : 1;
      const lunge = play(el, [
        { transform: 'translate(0, 0)' },
        { transform: `translate(${dx * 52}%, ${dy * 52}%) scale(1.06)`, offset: 0.45 },
        { transform: 'translate(0, 0)' },
      ], { duration: 300, easing: 'ease-in-out' });
      await wait(reduced() ? 0 : 135);
      EAT_SOUND[current]?.();
      play(cellEl(f), [
        { transform: 'translateX(0) rotate(0)' },
        { transform: 'translateX(-8%) rotate(-7deg)' },
        { transform: 'translateX(7%) rotate(6deg)' },
        { transform: 'translateX(-5%) rotate(-4deg)' },
        { transform: 'translateX(3%) rotate(2deg)' },
        { transform: 'translateX(0) rotate(0)' },
      ], { duration: 320, easing: 'ease-out' });
      await lunge;
    }
    setActive(null);
    advance(await dropRows(nextBoard), mistakes);
  };

  /**
   * Unlimited Chain: drop every full row that has a full row above it. Its tiles show, removed snails glow and
   * lift, they all fall away, and the rest of the board moves down.
   */
  const dropRows = async (b: Board): Promise<Board> => {
    if (!unlimited) return b;
    const { board: after, gone } = clearRows(b);
    if (!gone) return b;
    const keys = b.flatMap((col, c) => col.slice(0, gone).map((_, r) => keyOf({ c, r })));
    setPeek((p) => new Set([...p, ...keys]));
    await nextFrame();
    await wait(reduced() ? 0 : 380);
    const snailEls = b.flatMap((col, c) => col.slice(0, gone).flatMap((t, r) => (t === 'snail' ? [cellEl({ c, r })] : [])));
    if (snailEls.length) {
      sfx.crunch();
      await Promise.all(snailEls.map((el) => play(el, [
        { transform: 'translateY(0) scale(1)', filter: 'drop-shadow(0 0 0 rgba(229, 143, 176, 0))' },
        { transform: 'translateY(-14%) scale(1.1)', filter: 'drop-shadow(0 0 9px rgba(229, 143, 176, 1))' },
      ], { duration: 480, easing: 'ease-out', fill: 'forwards' })));
    }
    await Promise.all(keys.map((k, i) => play(cellEl({ c: Number(k.split('-')[0]), r: Number(k.split('-')[1]) }), [
      { opacity: 1 },
      { transform: `translateY(${(ROWS + 1) * 100}%) rotate(${i % 2 ? 9 : -9}deg)`, opacity: 0 },
    ], { duration: 650, delay: (i % COLS) * 35, easing: 'cubic-bezier(.5,0,1,.5)', fill: 'forwards', composite: 'add' })));
    shift.current += gone;
    const down = (k: string) => { const [c, r] = k.split('-').map(Number); return r >= gone ? [`${c}-${r - gone}`] : []; };
    setHidden((h) => new Set([...h].flatMap(down)));
    setPeek(new Set());
    setFlash({});
    if (lastSpot.current) lastSpot.current = lastSpot.current.r >= gone ? { c: lastSpot.current.c, r: lastSpot.current.r - gone } : null;
    setBoard(after);
    await nextFrame();
    boardRef.current?.querySelectorAll<HTMLElement>('.fc-tile').forEach((el) => el.getAnimations().forEach((a) => a.cancel()));
    await Promise.all([...(boardRef.current?.querySelectorAll<HTMLElement>('.fc-tile') ?? [])].map((el) =>
      play(el, [{ transform: `translateY(${-gone * 100}%)` }, { transform: 'translateY(0)' }], { duration: 300, easing: 'cubic-bezier(.3,0,.3,1)' })));
    return after;
  };

  const stopped = phase.k === 'result' ? phase.endedAt : undefined;

  if (phase.k === 'result') {
    const { stats } = phase;
    const m = stats.mistakes ?? 0;
    return (
      <div class="screen activity food-chain">
        <ActivityHeader title={info.title} onExit={onExit} startedAt={startedAt} stopped={stopped} />
        <Result activity="food-chain" points={phase.points} answers={[]} onAgain={onAgain} onMenu={onExit} bests={!unlimited} practice={practice}
          summary={unlimited ? `${stats.placed} tiles placed · Unlimited Chain · ${lvl.name.toLowerCase()}` : `${stats.placed} of ${stats.total} tiles placed · ${lvl.name.toLowerCase()}`}>
          <span class="muted" style={{ fontSize: '16px' }}>
            {m === 0 ? 'No mistakes' : `${m} ${m === 1 ? 'mistake' : 'mistakes'}${stats.end === 'mistakes' ? ', round over' : ''}`}
          </span>
          <div class="fc-reveal"><BoardView board={board} hidden={new Set()} peek={new Set()} flash={{}} /></div>
        </Result>
      </div>
    );
  }

  const canDrop = !busy && phase.k === 'play';
  const foods = current ? EATS[current].filter((x) => snails || x !== 'snail') : [];

  return (
    <div class="screen activity food-chain">
      <ActivityHeader title={info.title} onExit={onExit} startedAt={startedAt} stopped={stopped} />
      <div class="fc-body">
        <div class="fc-top">
          <div class="deco fc-deal">
            <div class="fc-deal-now">
              <svg class="fc-deal-word" viewBox="0 0 100 22" aria-hidden="true">
                <text x="0" y="19" textLength="100" lengthAdjust="spacingAndGlyphs">NEXT</text>
              </svg>
              <span class={`fc-deal-tile${current ? ` t-${current}` : ''}`}>
                <span class="fc-emoji" aria-label={current ? `Place now: ${current}` : 'Done'}>{current ? EMOJI[current] : ''}</span>
              </span>
            </div>
            <span class={`fc-deal-after${next ? ` t-${next}` : ''}`} title="After that">
              <span class="fc-emoji" aria-label={next ? `After that: ${next}` : 'Nothing after'}>{next ? EMOJI[next] : ''}</span>
            </span>
          </div>
          <div class="fc-info">
            {unlimited
              ? <span class="fc-left"><b>{placed}</b> placed</span>
              : <span class="fc-left"><b>{QUEUE_LEN - idx}</b> {QUEUE_LEN - idx === 1 ? 'tile' : 'tiles'} left</span>}
            <span class="sc muted fc-small">{lvl.name.toLowerCase()}</span>
            <span class="fc-misses" role="img" aria-label={`${mistakes} of ${MAX_MISTAKES} mistakes`}>
              {Array.from({ length: MAX_MISTAKES }, (_, k) => <Miss key={k} used={k < mistakes} />)}
            </span>
            {current && (
              <span class="fc-info-eats">
                {current === 'plant'
                  ? <><span class="fc-foods" aria-label="goes anywhere">🌍</span>{snails && <span class="fc-except">not above {EMOJI.snail}</span>}</>
                  : <>
                      <span class="sc muted fc-small">eats</span>
                      <span class="fc-foods">{foods.map((x) => EMOJI[x]).join(' ')}</span>
                      {NEEDS[current] > 1 && <b class="fc-x2" aria-label={`needs ${NEEDS[current]}`}>{NEEDS[current]}×</b>}
                    </>}
              </span>
            )}
          </div>
        </div>
        {(lvl.tileS !== null || unlimited) && (
          <div class="meter fc-timer" role="img" aria-label={limitMs === null ? 'No time limit yet' : `${Math.ceil(leftMs / 1000)} seconds for this tile`}>
            <div class="fc-countdown" style={{ width: `${limitMs !== null && phase.k === 'play' && !busy ? (leftMs / limitMs) * 100 : 0}%` }} />
          </div>
        )}
        <div class="fc-stage" ref={boardRef}>
          <div class="fc-drops" role="group" aria-label="Drop into a column">
            {board.map((col, c) => (
              <button key={c} type="button" class="fc-drop" disabled={!canDrop || col.length >= ROWS}
                aria-label={`Drop into column ${c + 1}`} onClick={() => dropInto(c)}>
                <span class="fc-ghost">{current && col.length < ROWS ? EMOJI[current] : ''}</span>
                <svg width="12" height="8" viewBox="0 0 12 8" aria-hidden="true"><path d="M1 1L6 6L11 1" fill="none" stroke="var(--gold)" stroke-width="1.3" /></svg>
              </button>
            ))}
          </div>
          <BoardView board={board} hidden={hidden} peek={peek} flash={flash} huh={huh} active={active} revealFrom={revealFrom}
            onColumn={canDrop ? dropInto : undefined} />
        </div>
        <div class="feedback compact fc-fb" aria-live="polite">
          {phase.k === 'ending'
            ? <span class={phase.end === 'cleared' ? 'right' : 'wrong'}>{phase.end === 'cleared' ? 'Every tile placed' : 'Three mistakes'}</span>
            : fb
              ? <><span class="wrong">{fb.text}</span>{fb.sub && <span class="newfact">{fb.sub}</span>}</>
              : <span class="newfact">{practice ? 'Tiles stay visible this round' : 'Remember what lies under each diamond'}</span>}
        </div>
      </div>
    </div>
  );
}

export function Miss({ used }: { used: boolean }) {
  return used
    ? <svg class="fc-miss used" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10.5" fill="var(--ink)" /><path d="M8 8L16 16M16 8L8 16" stroke="var(--card)" stroke-width="2.4" stroke-linecap="round" /></svg>
    : <svg class="fc-miss" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="none" stroke="var(--gold)" stroke-width="1.5" /></svg>;
}

/** The hidden-tile motif: a plain line diamond, pointed on all four sides. */
export function Diamond() {
  return (
    <svg class="fc-diamond" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 2.5L21.5 12L12 21.5L2.5 12Z" fill="none" stroke="var(--gold)" stroke-width="1.2" />
      <path d="M12 8L16 12L12 16L8 12Z" fill="none" stroke="var(--gold)" stroke-width=".9" />
    </svg>
  );
}

function BoardView({ board, hidden, peek, flash, huh = null, active = null, revealFrom = null, onColumn }: {
  board: Board; hidden: Set<string>; peek: Set<string>; flash: Record<string, number>;
  huh?: Spot | null; active?: Spot | null; revealFrom?: Spot | null; onColumn?: (c: number) => void;
}) {
  const tiles: { s: Spot; t: Tile }[] = [];
  board.forEach((col, c) => col.forEach((t, r) => tiles.push({ s: { c, r }, t })));
  const far = revealFrom ? Math.max(...tiles.map(({ s }) => Math.hypot(s.c - revealFrom.c, s.r - revealFrom.r)), 1) : 1;
  const isHidden = (k: string) => hidden.has(k) && !peek.has(k);
  return (
    <div class="fc-board">
      <div class="fc-slots" aria-hidden="true">
        {Array.from({ length: COLS * ROWS }, (_, i) => <i key={i} />)}
      </div>
      <div class="fc-tiles" role="img" aria-label={describe(board, (s) => !revealFrom && isHidden(keyOf(s)))}>
        {tiles.map(({ s, t }) => {
          const k = keyOf(s);
          const unveil = !!revealFrom && hidden.has(k);
          const veiled = !unveil && isHidden(k);
          const delay = unveil ? `${Math.round((Math.hypot(s.c - revealFrom!.c, s.r - revealFrom!.r) / far) * (REVEAL_MS - 350))}ms` : undefined;
          return (
            <div key={k} data-pos={k}
              class={`fc-tile t-${t}${unveil ? ' unveil' : ''}${s.r === 0 ? ' preset' : ''}${active && keyOf(active) === k ? ' active' : ''}${veiled ? ' veiled' : ''}`}
              style={{ left: `${(s.c * 100) / COLS}%`, top: `${((ROWS - 1 - s.r) * 100) / ROWS}%` }}>
              <span class="fc-face" style={unveil ? { animationDelay: delay } : undefined}>
                {unveil
                  ? <><span class="fc-out" style={{ animationDelay: delay }}><Diamond /></span><span class="fc-in" style={{ animationDelay: delay }}><span class="fc-emoji">{EMOJI[t]}</span></span></>
                  : veiled ? <Diamond /> : <span class="fc-emoji">{EMOJI[t]}</span>}
              </span>
              {unveil
                ? <span class="fc-flash" style={{ animationDelay: delay }} aria-hidden="true" />
                : flash[k] ? <span key={`f${flash[k]}`} class="fc-flash" aria-hidden="true" /> : null}
              {huh && keyOf(huh) === k && (
                <span class="fc-huh" aria-hidden="true">{[0, 1, 2, 3, 4].map((q) => <b key={q} class={`q${q}`}>?</b>)}</span>
              )}
            </div>
          );
        })}
      </div>
      {onColumn && (
        <div class="fc-hit" aria-hidden="true">
          {board.map((col, c) => (
            <button key={c} type="button" tabIndex={-1} disabled={col.length >= ROWS} onClick={() => onColumn(c)} />
          ))}
        </div>
      )}
    </div>
  );
}

const FALL_EASE = 'cubic-bezier(.5,0,1,.5)';
const SNAIL_TRAIL_MS = 2000;

/** The share of the fall's time at which FALL_EASE has covered the given share of the distance. */
function timeForProgress(y: number): number {
  const b = (s: number, p1: number, p2: number) => 3 * (1 - s) * (1 - s) * s * p1 + 3 * (1 - s) * s * s * p2 + s * s * s;
  let lo = 0, hi = 1;
  for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (b(m, 0, 0.5) < y) lo = m; else hi = m; }
  return b(lo, 0.5, 1);
}

function describe(board: Board, veiled: (s: Spot) => boolean): string {
  return board.map((col, c) => `Column ${c + 1}: ${col.length ? col.map((t, r) => (veiled({ c, r }) ? 'hidden' : t)).join(', ') : 'empty'}`).join('. ');
}
