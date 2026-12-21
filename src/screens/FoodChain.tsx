import { useEffect, useRef, useState } from 'preact/hooks';
import { ACTIVITIES, useApp } from '../store/app';
import { ActivityHeader } from './Activity';
import { Result } from './Result';
import {
  COLS, EATS, EMOJI, FC_LEVELS, NEEDS, QUEUE_LEN, ROWS, check, currentFcLevel, fcPoints, makeFcPuzzle, startBoard,
  type Board, type FailReason, type FcPuzzle, type Spot, type Tile,
} from '../logic/foodchain';
import type { FoodChainRoundStats } from '../model/types';

const info = ACTIVITIES.find((a) => a.id === 'food-chain')!;

const END_TEXT: Record<FoodChainRoundStats['end'], string> = {
  cleared: 'Every tile placed',
  'no-food': 'Nothing to eat there',
  snail: 'No plants above a snail',
  timeout: "Time's up",
};

export function FoodChain({ onExit }: { onExit: () => void }) {
  const app = useApp();
  const level = () => currentFcLevel(app.rounds.filter((r) => r.activity === 'food-chain' && r.foodChain)
    .sort((a, b) => a.startedAt - b.startedAt).map((r) => r.foodChain!));
  const [game, setGame] = useState(() => newGame(level()));
  return <Round key={game.id} level={game.level} puzzle={game.puzzle} startedAt={game.startedAt} onExit={onExit} onAgain={() => setGame(newGame(level()))} />;
}

function newGame(level: number) {
  return { id: Date.now(), level, puzzle: makeFcPuzzle(FC_LEVELS[level]), startedAt: Date.now() };
}

const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));

function play(el: Element | null, frames: Keyframe[], opts: KeyframeAnimationOptions): Promise<unknown> {
  if (!el || reduced() || typeof (el as HTMLElement).animate !== 'function') return Promise.resolve();
  return (el as HTMLElement).animate(frames, opts).finished.catch(() => undefined);
}

type Phase =
  | { k: 'play' }
  | { k: 'ending'; end: FoodChainRoundStats['end'] }
  | { k: 'result'; stats: FoodChainRoundStats; points: number; endedAt: number };

function Round({ level, puzzle, startedAt, onExit, onAgain }: {
  level: number; puzzle: FcPuzzle; startedAt: number; onExit: () => void; onAgain: () => void;
}) {
  const app = useApp();
  const lvl = FC_LEVELS[level];
  const [board, setBoard] = useState<Board>(() => startBoard(puzzle.base));
  const [idx, setIdx] = useState(0);
  const [busy, setBusy] = useState(false);
  const [phase, setPhase] = useState<Phase>({ k: 'play' });
  const [confused, setConfused] = useState<Spot | null>(null);
  const [active, setActive] = useState<Spot | null>(null);
  const [tileStart, setTileStart] = useState(Date.now());
  const [now, setNow] = useState(Date.now());
  const boardRef = useRef<HTMLDivElement>(null);

  const current = puzzle.queue[idx] as Tile | undefined;
  const next = puzzle.queue[idx + 1] as Tile | undefined;
  const timed = lvl.tileS !== null && phase.k === 'play' && !busy && current !== undefined;
  const leftMs = lvl.tileS !== null ? Math.max(0, lvl.tileS * 1000 - (now - tileStart)) : 0;

  useEffect(() => {
    if (!timed) return;
    const t = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(t);
  }, [timed]);

  const finish = (end: FoodChainRoundStats['end'], placed: number) => {
    setPhase({ k: 'ending', end });
    setTimeout(() => {
      const stats: FoodChainRoundStats = { level, placed, total: QUEUE_LEN, end };
      const points = fcPoints(stats);
      const endedAt = Date.now();
      app.addRound({ activity: 'food-chain', day: app.day, startedAt, durationMs: endedAt - startedAt, input: 'typing', points, answers: [], foodChain: stats });
      setPhase({ k: 'result', stats, points, endedAt });
    }, end === 'cleared' ? 900 : 1500);
  };

  useEffect(() => { if (timed && leftMs === 0) finish('timeout', idx); }, [timed, leftMs]);

  const cellEl = (s: Spot) => boardRef.current?.querySelector(`[data-pos="${s.c}-${s.r}"]`) ?? null;

  const dropInto = async (c: number) => {
    if (busy || phase.k !== 'play' || current === undefined) return;
    const res = check(board, c, current);
    if (!res.ok && res.reason === 'full') return;
    setBusy(true);
    const spot = { c, r: res.row };
    setBoard((b) => b.map((col, i) => (i === c ? [...col, current] : col)));
    setActive(spot);
    await nextFrame();
    const el = cellEl(spot);
    const dist = ROWS - res.row;
    await play(el, [{ transform: `translateY(${-dist * 100}%)` }, { transform: 'translateY(0)' }],
      { duration: 110 + 55 * dist, easing: 'cubic-bezier(.5,0,1,.5)' });
    await play(el, [
      { transform: 'translateY(0) scale(1, 1)' },
      { transform: 'translateY(0) scale(1.1, .86)', offset: 0.28 },
      { transform: 'translateY(-11%) scale(.97, 1.04)', offset: 0.65 },
      { transform: 'translateY(0) scale(1, 1)' },
    ], { duration: 240, easing: 'ease-out' });

    if (!res.ok) {
      setConfused(spot);
      finish(res.reason as FailReason, idx);
      return;
    }
    for (const f of res.food) {
      const dx = f.c - c, dy = f.r === res.row ? 0 : 1;
      const lunge = play(el, [
        { transform: 'translate(0, 0)' },
        { transform: `translate(${dx * 52}%, ${dy * 52}%) scale(1.06)`, offset: 0.45 },
        { transform: 'translate(0, 0)' },
      ], { duration: 300, easing: 'ease-in-out' });
      await wait(reduced() ? 0 : 135);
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
    const placed = idx + 1;
    setIdx(placed);
    if (placed === QUEUE_LEN) { finish('cleared', placed); return; }
    setTileStart(Date.now());
    setNow(Date.now());
    setBusy(false);
  };

  const stopped = phase.k === 'result' ? phase.endedAt : undefined;

  if (phase.k === 'result') {
    const { stats } = phase;
    return (
      <div class="screen activity food-chain">
        <ActivityHeader title={info.title} onExit={onExit} startedAt={startedAt} stopped={stopped} />
        <Result activity="food-chain" points={phase.points} answers={[]} onAgain={onAgain} onMenu={onExit}
          summary={`${stats.placed} of ${stats.total} tiles placed · level ${level + 1}`}>
          {stats.end !== 'cleared' && <span class="muted" style={{ fontSize: '16px' }}>{END_TEXT[stats.end]}</span>}
          <div class="fc-reveal"><BoardView board={board} confused={null} active={null} /></div>
        </Result>
      </div>
    );
  }

  return (
    <div class="screen activity food-chain">
      <ActivityHeader title={info.title} onExit={onExit} startedAt={startedAt} stopped={stopped} />
      <div class="fc-body">
        <div class="deco fc-queue">
          <div class="fc-now">
            <span class="sc muted fc-small">now</span>
            <span class="fc-emoji-big" aria-label={current ? `Now: ${current}` : 'Done'}>{current ? EMOJI[current] : ''}</span>
          </div>
          <div class="fc-next">
            <span class="sc muted fc-small">next</span>
            <span class="fc-emoji-small" aria-label={next ? `Next: ${next}` : 'Nothing next'}>{next ? EMOJI[next] : '·'}</span>
          </div>
          <div class="fc-count">
            <span><b>{Math.min(idx + 1, QUEUE_LEN)}</b> of {QUEUE_LEN}</span>
            <span class="sc muted fc-small">level {level + 1}</span>
          </div>
        </div>
        {lvl.tileS !== null && (
          <div class="meter" role="img" aria-label={`${Math.ceil(leftMs / 1000)} seconds for this tile`}>
            <div class="fc-countdown" style={{ width: `${phase.k === 'play' ? (leftMs / (lvl.tileS * 1000)) * 100 : 0}%` }} />
          </div>
        )}
        <div class="fc-stage" ref={boardRef}>
          <div class="fc-drops" role="group" aria-label="Drop into a column">
            {board.map((col, c) => (
              <button key={c} type="button" class="fc-drop" disabled={busy || phase.k !== 'play' || col.length >= ROWS}
                aria-label={`Drop into column ${c + 1}`} onClick={() => dropInto(c)}>
                <span class="fc-ghost">{current && col.length < ROWS ? EMOJI[current] : ''}</span>
                <svg width="12" height="8" viewBox="0 0 12 8" aria-hidden="true"><path d="M1 1L6 6L11 1" fill="none" stroke="var(--gold)" stroke-width="1.3" /></svg>
              </button>
            ))}
          </div>
          <BoardView board={board} confused={confused} active={active} />
        </div>
        <div class="feedback compact fc-fb" aria-live="polite">
          {phase.k === 'ending'
            ? <span class={phase.end === 'cleared' ? 'right' : 'wrong'}>{END_TEXT[phase.end]}</span>
            : <span class="newfact">Every animal must land next to something it eats</span>}
        </div>
        <Legend snails={lvl.snails[1] > 0} />
      </div>
    </div>
  );
}

function BoardView({ board, confused, active }: { board: Board; confused: Spot | null; active: Spot | null }) {
  const tiles: { s: Spot; t: Tile }[] = [];
  board.forEach((col, c) => col.forEach((t, r) => tiles.push({ s: { c, r }, t })));
  return (
    <div class="fc-board">
      <div class="fc-slots" aria-hidden="true">
        {Array.from({ length: COLS * ROWS }, (_, i) => <i key={i} />)}
      </div>
      <div class="fc-tiles" role="img" aria-label={describe(board)}>
        {tiles.map(({ s, t }) => (
          <div key={`${s.c}-${s.r}`} data-pos={`${s.c}-${s.r}`}
            class={`fc-tile${s.r === 0 ? ' preset' : ''}${active && active.c === s.c && active.r === s.r ? ' active' : ''}`}
            style={{ left: `${(s.c * 100) / COLS}%`, top: `${((ROWS - 1 - s.r) * 100) / ROWS}%` }}>
            <span>{EMOJI[t]}</span>
            {confused && confused.c === s.c && confused.r === s.r && (
              <span class="fc-huh" aria-hidden="true">{[0, 1, 2, 3, 4].map((k) => <b key={k} class={`q${k}`}>?</b>)}</span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function describe(board: Board): string {
  return board.map((col, c) => `Column ${c + 1}: ${col.length ? col.join(', ') : 'empty'}`).join('. ');
}

function Legend({ snails }: { snails: boolean }) {
  const rows: Tile[] = snails ? ['bear', 'duck', 'fish', 'snail'] : ['bear', 'duck', 'fish'];
  return (
    <div class="fc-legend">
      {rows.map((t) => (
        <span key={t}>
          {EMOJI[t]} eats {EATS[t].filter((x) => snails || x !== 'snail').map((x) => EMOJI[x]).join(' ')}
          {NEEDS[t] > 1 && <em> · needs {NEEDS[t]}</em>}
        </span>
      ))}
      <span>{EMOJI.plant} goes anywhere{snails ? ', but never above a 🐌' : ''}</span>
    </div>
  );
}
