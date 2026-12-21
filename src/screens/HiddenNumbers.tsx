import { useEffect, useRef, useState } from 'preact/hooks';
import { ACTIVITIES, useApp } from '../store/app';
import { ActivityHeader } from './Activity';
import { Result } from './Result';
import { Miss } from './FoodChain';
import {
  HIDDEN_SIZES, LAST_CALL_S, MAX_MISTAKES, extendable, hideBonus, hiddenPoints, lineKey, linesFor, makePuzzle, sizeFor,
  SECOND_CALL_MULT, type Puzzle,
} from '../logic/hidden';
import type { HiddenCall, HiddenRoundStats } from '../model/types';
import * as sfx from '../logic/sfx';

/**
 * Hidden Numbers 2.0: an intro screen picks the grid size. Study the grid (the last 10 seconds tick), then find
 * lines of three that add up to the target. Three mistakes end the round, with Food Chain's markers and sounds.
 */

const info = ACTIVITIES.find((a) => a.id === 'hidden-sums')!;
const SIZE_KEY = 'hiddenNumbers.size';
const SECOND_KEY = 'hiddenNumbers.secondCall';

function savedSize(): number {
  try {
    const n = Number(localStorage.getItem(SIZE_KEY));
    return HIDDEN_SIZES.some((s) => s.n === n) ? n : HIDDEN_SIZES[0].n;
  } catch { return HIDDEN_SIZES[0].n; }
}
function savedSecond(): boolean {
  try { return localStorage.getItem(SECOND_KEY) === 'on'; } catch { return false; }
}
function saveChoices(n: number, second: boolean) {
  try {
    localStorage.setItem(SIZE_KEY, String(n));
    localStorage.setItem(SECOND_KEY, second ? 'on' : 'off');
  } catch { /* private mode */ }
}

export function HiddenNumbers({ onExit }: { onExit: () => void }) {
  const [game, setGame] = useState<ReturnType<typeof newGame> | null>(null);
  if (!game) {
    return <Intro onExit={onExit} onStart={(n, second) => { sfx.unlockAudio(); saveChoices(n, second); setGame(newGame(n, second)); }} />;
  }
  return <Round key={game.id} puzzle={game.puzzle} startedAt={game.startedAt} onExit={onExit}
    onAgain={() => setGame(newGame(game.puzzle.n, game.puzzle.targets.length > 1))} />;
}

function newGame(n: number, second: boolean) {
  return { id: Date.now(), puzzle: makePuzzle(sizeFor(n), second ? 2 : 1), startedAt: Date.now() };
}

const fmtStudy = (s: number) => (s % 60 ? `${Math.floor(s / 60)}½ min` : `${s / 60} min`);

function Intro({ onStart, onExit }: { onStart: (n: number, second: boolean) => void; onExit: () => void }) {
  const [n, setN] = useState(savedSize);
  const [second, setSecond] = useState(savedSecond);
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
        <div class="fc-setting">
          <span class="sc muted fc-small">second call</span>
          <div class="fc-choices" role="group" aria-label="Second call">
            <button type="button" aria-pressed={!second} onClick={() => setSecond(false)}>Off</button>
            <button type="button" aria-pressed={second} onClick={() => setSecond(true)}>On</button>
          </div>
          <span class="fc-note">{second
            ? `A second target on the same hidden grid, with fresh mistakes · points ×${SECOND_CALL_MULT}`
            : 'One target per round'}</span>
        </div>
        <button type="button" class="btn-ink btn-wide fc-start" onClick={() => onStart(n, second)}>Start</button>
      </div>
    </div>
  );
}

type Feedback = { kind: 'right' | 'wrong'; text: string; sub?: string } | null;
type Find = {
  k: 'find'; call: number; found: number[][]; mistakes: number; picked: number[]; bad: number[]; fb: Feedback;
  /** Tiles whose digits came back on earlier targets: they stay shown. */
  earlier: number[];
  done: HiddenCall[]; foundByCall: number[][][]; bonus: number; studiedS: number;
  /** This target is over (every line found, or the third mistake): a moment before moving on, taps ignored. */
  closing?: 'all' | 'mistakes';
};
type Phase =
  | { k: 'study' }
  | Find
  | { k: 'result'; stats: HiddenRoundStats; points: number; endedAt: number; foundByCall: number[][][] };

function Round({ puzzle, startedAt, onExit, onAgain }: {
  puzzle: Puzzle; startedAt: number; onExit: () => void; onAgain: () => void;
}) {
  const app = useApp();
  const size = sizeFor(puzzle.n);
  const [phase, setPhase] = useState<Phase>({ k: 'study' });
  const [now, setNow] = useState(Date.now());
  const leftMs = Math.max(0, size.memorizeS * 1000 - (now - startedAt));
  const left = Math.ceil(leftMs / 1000);
  const totalFor = (call: number) => linesFor(puzzle.grid, puzzle.n, puzzle.targets[call]).length;

  useEffect(() => {
    if (phase.k !== 'study') return;
    const t = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(t);
  }, [phase.k]);

  const hide = () => {
    const studiedS = Math.min(size.memorizeS, Math.floor((Date.now() - startedAt) / 1000));
    setPhase({ k: 'find', call: 0, found: [], mistakes: 0, picked: [], bad: [], fb: null, earlier: [], done: [], foundByCall: [],
      bonus: hideBonus(studiedS, size.memorizeS), studiedS });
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

  /** Close the current target: on to the second call (mistakes reset), or finish the round. */
  const endCall = (p: Find, end: HiddenCall['end']) => {
    const done = [...p.done, { target: puzzle.targets[p.call], total: totalFor(p.call), found: p.found.length, mistakes: p.mistakes, end }];
    const foundByCall = [...p.foundByCall, p.found];
    if (p.call + 1 < puzzle.targets.length) {
      setPhase({ ...p, call: p.call + 1, found: [], mistakes: 0, picked: [], bad: [], closing: undefined, done, foundByCall,
        earlier: [...new Set([...p.earlier, ...p.found.flat()])],
        fb: { kind: 'right', text: 'Second call', sub: 'Same grid, new target, mistakes reset' } });
      return;
    }
    const stats: HiddenRoundStats = { n: puzzle.n, calls: done, bonus: p.bonus, studiedS: p.studiedS };
    const points = hiddenPoints(stats);
    const endedAt = Date.now();
    app.addRound({ activity: 'hidden-sums', day: app.day, startedAt, durationMs: endedAt - startedAt, input: 'typing', points, answers: [], hidden: stats });
    setPhase({ k: 'result', stats, points, endedAt, foundByCall });
  };

  const tap = (i: number) => {
    if (phase.k !== 'find' || phase.closing) return;
    const p = phase;
    if (p.picked.includes(i)) { setPhase({ ...p, picked: p.picked.filter((x) => x !== i), bad: [], fb: null }); return; }
    const picked = [...p.picked, i];
    if (picked.length < 3) { setPhase({ ...p, picked, bad: [], fb: null }); return; }
    const target = puzzle.targets[p.call];
    const sum = picked.reduce((s, j) => s + puzzle.grid[j], 0);
    if (sum === target) {
      const found = [...p.found, picked];
      const all = found.length === totalFor(p.call);
      const next: Find = { ...p, found, picked: [], bad: [], closing: all ? 'all' : undefined,
        fb: { kind: 'right', text: all ? 'Every line found' : `Right, ${target}` } };
      setPhase(next);
      if (all) { sfx.cleared(); setTimeout(() => endCall(next, 'all'), 1300); } else sfx.pop();
    } else {
      const mistakes = p.mistakes + 1;
      const out = mistakes >= MAX_MISTAKES;
      const next: Find = { ...p, mistakes, picked: [], bad: picked, closing: out ? 'mistakes' : undefined,
        fb: { kind: 'wrong', text: out ? 'Three mistakes' : `Not ${target}`, sub: out ? undefined : `Mistake ${mistakes} of ${MAX_MISTAKES}` } };
      setPhase(next);
      if (out) { sfx.gameOver(); setTimeout(() => endCall(next, 'mistakes'), 1600); } else sfx.mistake();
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
        const known = [...phase.earlier, ...phase.found.flat()];
        const calls = puzzle.targets.length;
        const last = phase.call === calls - 1;
        return (
          <div class="hn-body">
            <div class="fc-status">
              <span class="sc muted fc-small">{puzzle.n}×{puzzle.n} grid{calls > 1 ? ` · target ${phase.call + 1} of ${calls}` : ''}</span>
              <span class="fc-misses" role="img" aria-label={`${phase.mistakes} of ${MAX_MISTAKES} mistakes`}>
                {Array.from({ length: MAX_MISTAKES }, (_, k) => <Miss key={k} used={k < phase.mistakes} />)}
              </span>
            </div>
            <div class="deco hn-target">
              <div>
                <div class="sc muted hn-small">{phase.call === 0 ? 'target' : 'second call'}</div>
                <div class="hn-num">{puzzle.targets[phase.call]}</div>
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
              <button type="button" class="btn-line" disabled={!!phase.closing} onClick={() => endCall(phase, 'done')}>{last ? "I'm done" : 'Next target'}</button>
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
  const [shown, setShown] = useState(0);
  const { stats } = phase;
  const found = stats.calls.reduce((s, c) => s + c.found, 0);
  const total = stats.calls.reduce((s, c) => s + c.total, 0);
  const foundLines = phase.foundByCall[shown] ?? [];
  const fk = new Set(foundLines.map(lineKey));
  const missed = linesFor(puzzle.grid, puzzle.n, puzzle.targets[shown]).filter((l) => !fk.has(lineKey(l)));
  const callNote = (c: HiddenCall) => (c.end === 'mistakes' ? 'three mistakes'
    : c.mistakes === 0 ? 'no mistakes' : `${c.mistakes} ${c.mistakes === 1 ? 'mistake' : 'mistakes'}`) + (c.end === 'done' ? ', stopped early' : '');
  const bonusNote = stats.bonus && found > 0 ? ` · +${stats.bonus} for hiding early` : '';
  return (
    <Result activity="hidden-sums" points={phase.points} answers={[]} onAgain={onAgain} onMenu={onMenu}
      summary={`${found} of ${total} lines · ${puzzle.n}×${puzzle.n}${stats.calls.length > 1 ? ' · second call' : ''}`}>
      <span class="muted" style={{ fontSize: '16px' }}>
        {stats.calls.length > 1
          ? stats.calls.map((c, k) => `Target ${k + 1}: ${callNote(c)}`).join(' · ')
          : callNote(stats.calls[0]).replace(/^./, (x) => x.toUpperCase())}{bonusNote}
      </span>
      <div class="hn-reveal">
        {puzzle.targets.length > 1
          ? (
            <div class="hn-tabs" role="group" aria-label="Show lines for target">
              {puzzle.targets.map((t, k) => (
                <button key={k} type="button" aria-pressed={shown === k} onClick={() => setShown(k)}>Target {t}</button>
              ))}
            </div>
          )
          : <span class="sc muted">target {puzzle.targets[0]}</span>}
        <Grid n={puzzle.n} grid={puzzle.grid} mode="reveal" lines={foundLines} missed={missed} />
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
