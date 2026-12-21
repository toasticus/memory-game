import { useEffect, useRef, useState } from 'preact/hooks';
import { ACTIVITIES, useApp } from '../store/app';
import { ActivityHeader } from './Activity';
import { Result } from './Result';
import { Miss } from './FoodChain';
import {
  HIDDEN_SIZES, LAST_CALL_S, MAX_MISTAKES, extendable, hideBonus, hiddenPoints, lineKey, linesFor, makePuzzle, sizeFor,
  type Puzzle,
} from '../logic/hidden';
import type { HiddenRoundStats } from '../model/types';
import * as sfx from '../logic/sfx';

/**
 * Hidden Numbers 2.0: an intro screen picks the grid size. Study the grid (the last 10 seconds tick), then find
 * lines of three that add up to the target. Three mistakes end the round, with Food Chain's markers and sounds.
 */

const info = ACTIVITIES.find((a) => a.id === 'hidden-sums')!;
const SIZE_KEY = 'hiddenNumbers.size';

function savedSize(): number {
  try {
    const n = Number(localStorage.getItem(SIZE_KEY));
    return HIDDEN_SIZES.some((s) => s.n === n) ? n : HIDDEN_SIZES[0].n;
  } catch { return HIDDEN_SIZES[0].n; }
}
function saveSize(n: number) {
  try { localStorage.setItem(SIZE_KEY, String(n)); } catch { /* private mode */ }
}

export function HiddenNumbers({ onExit }: { onExit: () => void }) {
  const [game, setGame] = useState<ReturnType<typeof newGame> | null>(null);
  if (!game) {
    return <Intro onExit={onExit} onStart={(n) => { sfx.unlockAudio(); saveSize(n); setGame(newGame(n)); }} />;
  }
  return <Round key={game.id} puzzle={game.puzzle} startedAt={game.startedAt} onExit={onExit} onAgain={() => setGame(newGame(game.puzzle.n))} />;
}

function newGame(n: number) {
  return { id: Date.now(), puzzle: makePuzzle(sizeFor(n)), startedAt: Date.now() };
}

const fmtStudy = (s: number) => (s % 60 ? `${Math.floor(s / 60)}½ min` : `${s / 60} min`);

function Intro({ onStart, onExit }: { onStart: (n: number) => void; onExit: () => void }) {
  const [n, setN] = useState(savedSize);
  const size = sizeFor(n);
  return (
    <div class="screen activity hidden-numbers">
      <ActivityHeader title={info.title} onExit={onExit} />
      <div class="fc-intro fade-in-late">
        <div class="deco fc-rules">
          <h2>How to play</h2>
          <p>Study the grid. When it hides, every other tile stays visible.</p>
          <p>Then tap three tiles in a straight line (across, down or diagonal) that add up to the target. Tap <i>I'm done</i> when you think you've found them all.</p>
          <p>Hide the grid early for a bonus. Three mistakes end the round.</p>
        </div>
        <div class="fc-setting">
          <span class="sc muted fc-small">grid</span>
          <div class="fc-choices" role="group" aria-label="Grid size">
            {HIDDEN_SIZES.map((s) => (
              <button key={s.n} type="button" aria-pressed={n === s.n} onClick={() => setN(s.n)}>{s.n}×{s.n}</button>
            ))}
          </div>
          <span class="fc-note">{fmtStudy(size.memorizeS)} to study · points ×{size.mult}</span>
        </div>
        <button type="button" class="btn-ink btn-wide fc-start" onClick={() => onStart(n)}>Start</button>
      </div>
    </div>
  );
}

type Feedback = { kind: 'right' | 'wrong'; text: string; sub?: string } | null;
type Phase =
  | { k: 'study' }
  | {
      k: 'find'; found: number[][]; mistakes: number; picked: number[]; bad: number[]; fb: Feedback;
      bonus: number; studiedS: number;
      /** The round is over (every line found, or the third mistake): a moment before the result, taps ignored. */
      closing?: 'all' | 'mistakes';
    }
  | { k: 'result'; stats: HiddenRoundStats; points: number; endedAt: number; found: number[][] };

function Round({ puzzle, startedAt, onExit, onAgain }: {
  puzzle: Puzzle; startedAt: number; onExit: () => void; onAgain: () => void;
}) {
  const app = useApp();
  const size = sizeFor(puzzle.n);
  const [phase, setPhase] = useState<Phase>({ k: 'study' });
  const [now, setNow] = useState(Date.now());
  const leftMs = Math.max(0, size.memorizeS * 1000 - (now - startedAt));
  const left = Math.ceil(leftMs / 1000);
  const total = linesFor(puzzle.grid, puzzle.n, puzzle.target).length;

  useEffect(() => {
    if (phase.k !== 'study') return;
    const t = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(t);
  }, [phase.k]);

  const hide = () => {
    const studiedS = Math.min(size.memorizeS, Math.floor((Date.now() - startedAt) / 1000));
    setPhase({ k: 'find', found: [], mistakes: 0, picked: [], bad: [], fb: null, bonus: hideBonus(studiedS, size.memorizeS), studiedS });
  };
  useEffect(() => { if (phase.k === 'study' && leftMs === 0) hide(); }, [leftMs, phase.k]);

  // The last 10 seconds tick, like Food Chain: a tick on each whole second and a quieter tock on each half.
  const lastTick = useRef<number | null>(null);
  useEffect(() => {
    if (phase.k !== 'study' || leftMs <= 0 || leftMs > LAST_CALL_S * 1000) return;
    const half = Math.ceil(leftMs / 500);
    if (lastTick.current === null || half < lastTick.current) {
      lastTick.current = half;
      sfx.tick(half % 2 === 1);
    }
  }, [phase.k, leftMs]);

  const finish = (p: Extract<Phase, { k: 'find' }>, end: HiddenRoundStats['end']) => {
    const stats: HiddenRoundStats = {
      n: puzzle.n, target: puzzle.target, total, found: p.found.length, mistakes: p.mistakes, bonus: p.bonus, studiedS: p.studiedS, end,
    };
    const points = hiddenPoints(stats);
    const endedAt = Date.now();
    app.addRound({ activity: 'hidden-sums', day: app.day, startedAt, durationMs: endedAt - startedAt, input: 'typing', points, answers: [], hidden: stats });
    setPhase({ k: 'result', stats, points, endedAt, found: p.found });
  };

  const tap = (i: number) => {
    if (phase.k !== 'find' || phase.closing) return;
    const p = phase;
    if (p.picked.includes(i)) { setPhase({ ...p, picked: p.picked.filter((x) => x !== i), bad: [], fb: null }); return; }
    const picked = [...p.picked, i];
    if (picked.length < 3) { setPhase({ ...p, picked, bad: [], fb: null }); return; }
    const sum = picked.reduce((s, j) => s + puzzle.grid[j], 0);
    if (sum === puzzle.target) {
      const found = [...p.found, picked];
      const all = found.length === total;
      const next = { ...p, found, picked: [], bad: [], closing: all ? 'all' as const : undefined,
        fb: { kind: 'right' as const, text: all ? 'Every line found' : `Right, ${puzzle.target}` } };
      setPhase(next);
      if (all) { sfx.cleared(); setTimeout(() => finish(next, 'all'), 1300); } else sfx.pop();
    } else {
      const mistakes = p.mistakes + 1;
      const out = mistakes >= MAX_MISTAKES;
      const next = { ...p, mistakes, picked: [], bad: picked, closing: out ? 'mistakes' as const : undefined,
        fb: { kind: 'wrong' as const, text: out ? 'Three mistakes' : `Not ${puzzle.target}`, sub: out ? undefined : `Mistake ${mistakes} of ${MAX_MISTAKES}` } };
      setPhase(next);
      if (out) { sfx.gameOver(); setTimeout(() => finish(next, 'mistakes'), 1600); } else sfx.mistake();
    }
  };

  const stopped = phase.k === 'result' ? phase.endedAt : undefined;
  const elapsedS = Math.floor((now - startedAt) / 1000);

  return (
    <div class="screen activity hidden-numbers">
      <ActivityHeader title={info.title} onExit={onExit} startedAt={startedAt} stopped={stopped} />

      {phase.k === 'study' && (
        <div class="hn-body fade-in-late">
          <div class="question compact">
            <h2>Memorize the grid</h2>
            <span class="hint">{left} seconds left{left > LAST_CALL_S ? ` · hide now for +${hideBonus(elapsedS, size.memorizeS)}` : ''}</span>
          </div>
          <div class={`meter hn-study${left <= LAST_CALL_S ? ' last' : ''}`} role="img" aria-label={`${left} seconds left`}>
            <div class="hn-countdown" style={{ width: `${(leftMs / (size.memorizeS * 1000)) * 100}%` }} />
          </div>
          <Grid n={puzzle.n} grid={puzzle.grid} mode="study" />
          <div class="hn-actions">
            {left > LAST_CALL_S
              ? <button type="button" class="btn-ink btn-wide" onClick={hide}>Hide the numbers</button>
              : <p class="hn-last" aria-live="polite">Hiding in {left}…</p>}
          </div>
        </div>
      )}

      {phase.k === 'find' && (() => {
        const allowed = extendable(puzzle.n, phase.picked, phase.found);
        const known = phase.found.flat();
        return (
          <div class="hn-body">
            <div class="fc-status">
              <span class="sc muted fc-small">{puzzle.n}×{puzzle.n} grid</span>
              <span class="fc-misses" role="img" aria-label={`${phase.mistakes} of ${MAX_MISTAKES} mistakes`}>
                {Array.from({ length: MAX_MISTAKES }, (_, k) => <Miss key={k} used={k < phase.mistakes} />)}
              </span>
            </div>
            <div class="deco hn-target">
              <div>
                <div class="sc muted hn-small">target</div>
                <div class="hn-num">{puzzle.target}</div>
              </div>
              <div class="hn-found">
                <span><b>{phase.found.length}</b> found</span>
                <span class="hn-dots" aria-hidden="true">{phase.found.map((_, k) => <i key={k} />)}</span>
              </div>
            </div>
            <Grid n={puzzle.n} grid={puzzle.grid} shown={puzzle.shown} mode="find" known={known} picked={phase.picked} bad={phase.bad}
              allowed={phase.closing ? new Set() : allowed} lines={phase.found} onTap={tap} />
            <div class="feedback compact hn-fb" aria-live="polite">
              {phase.fb
                ? <>
                    <span class={phase.fb.kind}>{phase.fb.text}</span>
                    {phase.fb.sub && <span class="newfact">{phase.fb.sub}</span>}
                  </>
                : <span class="newfact">Tap three tiles in a straight line</span>}
            </div>
            <div class="hn-actions row">
              <button type="button" class="btn-line" disabled={!phase.picked.length || !!phase.closing} onClick={() => setPhase({ ...phase, picked: [], bad: [], fb: null })}>Clear pick</button>
              <button type="button" class="btn-line" disabled={!!phase.closing} onClick={() => finish(phase, 'done')}>I'm done</button>
            </div>
          </div>
        );
      })()}

      {phase.k === 'result' && (
        <ResultView puzzle={puzzle} phase={phase} onAgain={onAgain} onMenu={onExit} />
      )}
    </div>
  );
}

function ResultView({ puzzle, phase, onAgain, onMenu }: {
  puzzle: Puzzle; phase: Extract<Phase, { k: 'result' }>; onAgain: () => void; onMenu: () => void;
}) {
  const { stats } = phase;
  const fk = new Set(phase.found.map(lineKey));
  const missed = linesFor(puzzle.grid, puzzle.n, puzzle.target).filter((l) => !fk.has(lineKey(l)));
  const m = stats.mistakes;
  const extra = m === 0
    ? (stats.bonus ? `No mistakes · +${stats.bonus} for hiding early` : 'No mistakes')
    : `${m} ${m === 1 ? 'mistake' : 'mistakes'}${stats.end === 'mistakes' ? ', round over' : ''}`;
  return (
    <Result activity="hidden-sums" points={phase.points} answers={[]} onAgain={onAgain} onMenu={onMenu}
      summary={`${stats.found} of ${stats.total} lines · ${puzzle.n}×${puzzle.n} · target ${puzzle.target}`}>
      <span class="muted" style={{ fontSize: '16px' }}>{extra}</span>
      <div class="hn-reveal">
        <Grid n={puzzle.n} grid={puzzle.grid} mode="reveal" lines={phase.found} missed={missed} />
        <div class="hn-legend">
          <span><svg width="26" height="6" aria-hidden="true"><line x1="1" y1="3" x2="25" y2="3" stroke="var(--gold)" stroke-width="3" stroke-linecap="round" /></svg>found</span>
          <span><svg width="26" height="6" aria-hidden="true"><line x1="1" y1="3" x2="25" y2="3" stroke="var(--gold)" stroke-width="1.6" stroke-dasharray="4 4" /></svg>missed</span>
        </div>
      </div>
    </Result>
  );
}

function Grid({ n, grid, shown, mode, known = [], picked = [], bad = [], allowed = null, lines = [], missed = [], onTap }: {
  n: number; grid: number[]; shown?: boolean[]; mode: 'study' | 'find' | 'reveal';
  known?: number[]; picked?: number[]; bad?: number[]; allowed?: Set<number> | null;
  lines?: number[][]; missed?: number[][]; onTap?: (i: number) => void;
}) {
  const centre = (i: number) => [(i % n) + 0.5, Math.floor(i / n) + 0.5];
  const stroke = (l: number[], dashed: boolean, k: number) => {
    const s = [...l].sort((a, b) => a - b);
    const [a, b] = [centre(s[0]), centre(s[2])];
    return (
      <line key={`${dashed ? 'm' : 'f'}${k}`} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="var(--gold)" stroke-linecap="round"
        stroke-width={dashed ? 0.05 : 0.09} stroke-dasharray={dashed ? '0.12 0.12' : undefined} opacity={dashed ? 0.9 : 0.75} />
    );
  };
  const knownSet = new Set(known), pickedSet = new Set(picked), badSet = new Set(bad);
  return (
    <div class={`hn-grid hn-${n} hn-${mode}`}>
      <div class="hn-cells" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${n}, minmax(0, 1fr))` }}>
        {grid.map((v, i) => {
          const given = mode === 'find' && !!shown?.[i] && !knownSet.has(i);
          const showDigit = mode !== 'find' || knownSet.has(i) || given;
          const off = mode === 'find' && allowed !== null && !allowed.has(i) && !pickedSet.has(i);
          const cls = ['hn-cell',
            showDigit ? '' : 'blank',
            given ? 'given' : '',
            mode === 'find' && knownSet.has(i) ? 'known' : '',
            pickedSet.has(i) ? 'picked' : '',
            badSet.has(i) ? 'bad' : '',
            off && !knownSet.has(i) ? 'dim' : ''].filter(Boolean).join(' ');
          const label = `Row ${Math.floor(i / n) + 1}, column ${(i % n) + 1}${showDigit ? `, ${v}` : ''}`;
          return mode === 'find'
            ? <button key={i} type="button" class={cls} disabled={off} aria-pressed={pickedSet.has(i)} aria-label={label} onClick={() => onTap?.(i)}>{showDigit ? v : ''}</button>
            : <div key={i} class={cls} aria-label={label} role="img">{v}</div>;
        })}
      </div>
      <svg class="hn-lines" viewBox={`0 0 ${n} ${n}`} preserveAspectRatio="none" aria-hidden="true">
        {lines.map((l, k) => stroke(l, false, k))}
        {missed.map((l, k) => stroke(l, true, k))}
      </svg>
    </div>
  );
}
