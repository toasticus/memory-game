import { useEffect, useState } from 'preact/hooks';
import { ACTIVITIES, useApp } from '../store/app';
import { ActivityHeader } from './Activity';
import { Result } from './Result';
import {
  HIDDEN_LEVELS, WRONG_COST, LINE_POINTS, currentLevel, extendable, hiddenPoints, lineKey, linesFor, makePuzzle, type Puzzle,
} from '../logic/hidden';
import type { CallResult, HiddenRoundStats } from '../model/types';

const info = ACTIVITIES.find((a) => a.id === 'hidden-sums')!;

type Phase =
  | { k: 'study' }
  | {
      k: 'find'; call: number; found: number[][]; wrong: number; picked: number[]; bad: number[]; fb: Feedback;
      /** Every tile whose digit has come back, across targets. */
      known: number[];
      done: CallResult[]; foundByCall: number[][][]; unusedS: number;
      /** All lines found: waiting a moment before moving on, so taps are ignored. */
      closing?: boolean;
    }
  | { k: 'result'; stats: HiddenRoundStats; points: number; endedAt: number; foundByCall: number[][][] };

type Feedback = { kind: 'right' | 'wrong' | 'note'; text: string; sub?: string } | null;

export function HiddenNumbers({ onExit }: { onExit: () => void }) {
  const app = useApp();
  const level = () => currentLevel(app.rounds.filter((r) => r.activity === 'hidden-sums' && r.hidden)
    .sort((a, b) => a.startedAt - b.startedAt).map((r) => r.hidden!));
  const [game, setGame] = useState(() => newGame(level()));
  return <Round key={game.id} level={game.level} puzzle={game.puzzle} startedAt={game.startedAt} onExit={onExit} onAgain={() => setGame(newGame(level()))} />;
}

function newGame(level: number) {
  return { id: Date.now(), level, puzzle: makePuzzle(HIDDEN_LEVELS[level]), startedAt: Date.now() };
}

function Round({ level, puzzle, startedAt, onExit, onAgain }: {
  level: number; puzzle: Puzzle; startedAt: number; onExit: () => void; onAgain: () => void;
}) {
  const app = useApp();
  const lvl = HIDDEN_LEVELS[level];
  const [phase, setPhase] = useState<Phase>({ k: 'study' });
  const [now, setNow] = useState(Date.now());
  const left = Math.max(0, lvl.memorizeS - Math.floor((now - startedAt) / 1000));

  useEffect(() => {
    if (phase.k !== 'study') return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [phase.k]);

  const hide = () => setPhase({
    k: 'find', call: 0, found: [], wrong: 0, picked: [], bad: [], fb: null, done: [], foundByCall: [], known: [],
    unusedS: Math.max(0, lvl.memorizeS - Math.ceil((Date.now() - startedAt) / 1000)),
  });
  useEffect(() => { if (phase.k === 'study' && left === 0) hide(); }, [left, phase.k]);

  const allFor = (call: number) => linesFor(puzzle.grid, puzzle.n, puzzle.targets[call]);

  /** Close the current target: move to the second call, or finish the round. */
  const endCall = (p: Extract<Phase, { k: 'find' }>) => {
    const done = [...p.done, { target: puzzle.targets[p.call], total: allFor(p.call).length, found: p.found.length, wrong: p.wrong }];
    const foundByCall = [...p.foundByCall, p.found];
    if (p.call + 1 < puzzle.targets.length) {
      setPhase({ ...p, call: p.call + 1, found: [], wrong: 0, picked: [], bad: [], done, foundByCall, closing: false,
        fb: { kind: 'note', text: 'Second call', sub: 'Same grid, new target' } });
      return;
    }
    const stats: HiddenRoundStats = { level, unusedS: p.unusedS, memorizeS: lvl.memorizeS, calls: done };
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
      const known = [...new Set([...p.known, ...picked])];
      const total = allFor(p.call).length;
      const next = { ...p, found, known, picked: [], bad: [], closing: found.length === total,
        fb: { kind: 'right' as const, text: `Right, ${target}`, sub: found.length === total ? 'Every line found' : `+${Math.round(LINE_POINTS / total)} points` } };
      setPhase(next);
      if (found.length === total) setTimeout(() => endCall(next), 1100);
    } else {
      setPhase({ ...p, wrong: p.wrong + 1, picked: [], bad: picked, fb: { kind: 'wrong', text: `Not ${target}`, sub: `−${WRONG_COST} points` } });
    }
  };

  const stopped = phase.k === 'result' ? phase.endedAt : undefined;

  return (
    <div class="screen activity hidden-numbers">
      <ActivityHeader title={info.title} onExit={onExit} startedAt={startedAt} stopped={stopped} />

      {phase.k === 'study' && (
        <div class="hn-body fade-in-late">
          <div class="question compact">
            <h2>Memorize the grid</h2>
            <span class="hint">{left} seconds left · hiding early earns a bonus</span>
          </div>
          <div class="meter" role="img" aria-label={`${left} seconds left`}>
            <div class="hn-countdown" style={{ width: `${(left / lvl.memorizeS) * 100}%` }} />
          </div>
          <Grid n={puzzle.n} grid={puzzle.grid} mode="study" />
          <div class="hn-actions">
            <button type="button" class="btn-ink btn-wide" onClick={hide}>Hide the numbers</button>
          </div>
        </div>
      )}

      {phase.k === 'find' && (() => {
        const allowed = extendable(puzzle.n, phase.picked, phase.found);
        const calls = puzzle.targets.length;
        const last = phase.call === calls - 1;
        return (
          <div class="hn-body">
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
            <Grid n={puzzle.n} grid={puzzle.grid} shown={puzzle.shown} mode="find" known={phase.known} picked={phase.picked} bad={phase.bad}
              allowed={allowed} lines={phase.found} onTap={tap} />
            <div class="feedback compact hn-fb" aria-live="polite">
              {phase.fb
                ? <>
                    <span class={phase.fb.kind === 'wrong' ? 'wrong' : 'right'}>{phase.fb.text}</span>
                    {phase.fb.sub && <span class="newfact">{phase.fb.sub}</span>}
                  </>
                : <span class="newfact">Tap three tiles in a straight line</span>}
            </div>
            <div class="hn-actions row">
              <button type="button" class="btn-line" disabled={!phase.picked.length || phase.closing} onClick={() => setPhase({ ...phase, picked: [], bad: [], fb: null })}>Clear pick</button>
              <button type="button" class="btn-line" disabled={phase.closing} onClick={() => endCall(phase)}>{last ? "I'm done" : 'Next target'}</button>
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
  const wrong = stats.calls.reduce((s, c) => s + c.wrong, 0);
  const foundLines = phase.foundByCall[shown] ?? [];
  const fk = new Set(foundLines.map(lineKey));
  const missed = linesFor(puzzle.grid, puzzle.n, puzzle.targets[shown]).filter((l) => !fk.has(lineKey(l)));
  return (
    <Result activity="hidden-sums" points={phase.points} answers={[]} onAgain={onAgain} onMenu={onMenu}
      summary={`${found} of ${total} lines · ${wrong} wrong · hid with ${stats.unusedS} s to spare`}>
      <div class="hn-reveal">
        {puzzle.targets.length > 1 && (
          <div class="hn-tabs" role="group" aria-label="Show lines for target">
            {puzzle.targets.map((t, k) => (
              <button type="button" aria-pressed={shown === k} onClick={() => setShown(k)}>Target {t}</button>
            ))}
          </div>
        )}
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
