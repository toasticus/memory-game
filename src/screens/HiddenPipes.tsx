import { useEffect, useRef, useState } from 'preact/hooks';
import { ACTIVITIES, useApp } from '../store/app';
import { ActivityHeader } from './Activity';
import { Result } from './Result';
import { Diamond, Miss, nextFrame, play, reduced, wait } from './FoodChain';
import { DEFAULT_HIDE_MS, HIDE_CHOICES } from '../logic/foodchain';
import {
  KINDS, MAX_MISTAKES, MISTAKE_COST, PIPE_LEVELS, SIDES,
  beside, check, deal, isOpen, kindOf, piecesFor, pipesPoints, sizeOf, startBoard, turn,
  type Board, type Shape, type Side,
} from '../logic/pipes';
import type { PipesRoundStats } from '../model/types';
import * as sfx from '../logic/sfx';

/**
 * Hidden Pipes 1.3: lay each piece so it joins the pipes already on the board, before its timer runs out. Pieces
 * hide after they land. A piece that doesn't fit falls off the screen, and three mistakes end the round. The
 * intro screen picks the level and hide delay, and whether mistakes are explained.
 */

const info = ACTIVITIES.find((a) => a.id === 'hidden-pipes')!;
const OPTIONS_KEY = 'hiddenPipes.options';
/**
 * Offers "Let me turn pieces" on the intro screen. Off since 1.1: with turning, some building patterns leave the
 * dealer only pieces that trace one obvious path. The rest of the turning code is kept to revisit later.
 */
const OFFER_TURNING: boolean = false;

interface Options { level: number; hideMs: number | null; rotate: boolean; explain: boolean }
const DEFAULTS: Options = { level: 0, hideMs: DEFAULT_HIDE_MS, rotate: false, explain: true };

function savedOptions(): Options {
  try {
    const o = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(OPTIONS_KEY) ?? '{}') } as Options;
    return {
      level: PIPE_LEVELS[o.level] ? o.level : DEFAULTS.level,
      hideMs: HIDE_CHOICES.includes(o.hideMs) ? o.hideMs : DEFAULTS.hideMs,
      rotate: OFFER_TURNING && o.rotate === true,
      explain: o.explain !== false,
    };
  } catch { return DEFAULTS; }
}
function saveOptions(o: Options) {
  try { localStorage.setItem(OPTIONS_KEY, JSON.stringify(o)); } catch { /* private mode */ }
}

/** How long a mistake stays on show before the next piece, with and without the explanation. */
const EXPLAIN_MS = 2200;
const NO_EXPLAIN_MS = 1100;
/** The end-of-round reveal spreads out from the last piece over about this long. */
const REVEAL_MS = 1500;

export function HiddenPipes({ onExit }: { onExit: () => void }) {
  const [game, setGame] = useState<ReturnType<typeof newGame> | null>(null);
  if (!game) {
    return <Intro onExit={onExit} onStart={(o) => { sfx.unlockAudio(); saveOptions(o); setGame(newGame(o)); }} />;
  }
  return <Round key={game.id} options={game.options} start={game.start} first={game.first} startedAt={game.startedAt}
    onExit={onExit} onAgain={() => setGame(newGame(game.options))} />;
}

function newGame(options: Options) {
  const start = startBoard(PIPE_LEVELS[options.level]);
  return { id: Date.now(), options, start, first: deal(start, options.rotate)!, startedAt: Date.now() };
}

function Intro({ onStart, onExit }: { onStart: (o: Options) => void; onExit: () => void }) {
  const [o, setO] = useState(savedOptions);
  const set = (part: Partial<Options>) => setO((prev) => ({ ...prev, ...part }));
  const lvl = PIPE_LEVELS[o.level];
  return (
    <div class="screen activity hidden-pipes">
      <ActivityHeader title={info.title} onExit={onExit} />
      <div class="fc-intro fade-in-late">
        <div class="deco fc-rules">
          <h2>How to play</h2>
          <p>Lay each piece so it joins the pipes already on the board. {o.rotate ? 'Tap the piece to turn it.' : "Pieces can't be turned."}</p>
          <div class="hp-kinds" aria-hidden="true">{[10, 6, 14, 15].map((s) => <Pipe key={s} shape={s} />)}</div>
          <ul>
            <li>Join at least one open pipe.</li>
            <li>Every touching side must match: pipe to pipe, blank to blank.</li>
            <li>Pipes may run into the outer wall.</li>
          </ul>
          <p>{o.hideMs === null ? '' : 'Pieces hide after they land. '}Three mistakes end the round.</p>
        </div>
        <div class="fc-setting">
          <span class="sc muted fc-small">level</span>
          <div class="fc-choices fc-levels" role="group" aria-label="Level">
            {PIPE_LEVELS.map((l, k) => (
              <button key={l.name} type="button" aria-pressed={o.level === k} onClick={() => set({ level: k })}>{l.name}</button>
            ))}
          </div>
          <span class="fc-note">{lvl.size}×{lvl.size}{lvl.starts > 1 ? ', two starts' : ''} · {lvl.pieceS} s per piece · points ×{lvl.mult}</span>
        </div>
        <div class="fc-setting">
          <span class="sc muted fc-small">hide pieces after</span>
          <div class="fc-choices" role="group" aria-label="Hide pieces after">
            {HIDE_CHOICES.map((ms) => (
              <button key={String(ms)} type="button" aria-pressed={o.hideMs === ms} onClick={() => set({ hideMs: ms })}>
                {ms === null ? 'Never' : `${ms / 1000} s`}
              </button>
            ))}
          </div>
          {o.hideMs === null && <span class="fc-note">Practice: pieces stay visible, no points</span>}
        </div>
        <div class="hp-checks">
          {OFFER_TURNING && <CheckRow label="Let me turn pieces" on={o.rotate} onChange={(rotate) => set({ rotate })} />}
          <CheckRow label="Show why after a mistake" on={o.explain} onChange={(explain) => set({ explain })} />
        </div>
        <button type="button" class="btn-ink btn-wide fc-start" onClick={() => onStart(o)}>Start</button>
      </div>
    </div>
  );
}

function CheckRow({ label, on, onChange }: { label: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <label class="hp-check">
      <input type="checkbox" class="visually-hidden" checked={on} onChange={(e) => onChange(e.currentTarget.checked)} />
      <span class="hp-box" aria-hidden="true">
        {on && <svg viewBox="0 0 28 22" width="18"><path d="M2 12C6 15 9 18 11 20C16 11 21 6 26 2" fill="none" stroke="var(--gold)" stroke-width="3" stroke-linecap="round" /></svg>}
      </span>
      {label}
    </label>
  );
}

type End = PipesRoundStats['end'];
type Phase =
  | { k: 'play' }
  | { k: 'ending'; end: End }
  | { k: 'result'; stats: PipesRoundStats; points: number; endedAt: number };

/** A piece that didn't fit: where it was tried, and the sides that were wrong. */
interface Misfit { i: number; shape: Shape; sides: Side[]; fallen: boolean }

function Round({ options, start, first, startedAt, onExit, onAgain }: {
  options: Options; start: Board; first: Shape; startedAt: number; onExit: () => void; onAgain: () => void;
}) {
  const app = useApp();
  const { hideMs, rotate, explain } = options;
  const lvl = PIPE_LEVELS[options.level];
  const size = lvl.size, pieces = piecesFor(lvl);
  /** Nothing hides, so the round is unscored and isn't saved. */
  const practice = hideMs === null;
  /** The squares that start with a T. */
  const startCells = start.flatMap((s, i) => (s ? [i] : []));
  const [board, setBoard] = useState<Board>(start);
  const [piece, setPiece] = useState<Shape | null>(first);
  /** Quarter turns so far, so the piece always spins forwards. */
  const [turns, setTurns] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [busy, setBusy] = useState(false);
  const [phase, setPhase] = useState<Phase>({ k: 'play' });
  const [hidden, setHidden] = useState<Set<number>>(new Set());
  const [peek, setPeek] = useState<Set<number>>(new Set());
  const [flash, setFlash] = useState<Record<number, number>>({});
  const [miss, setMiss] = useState<Misfit | null>(null);
  const [revealFrom, setRevealFrom] = useState<number | null>(null);
  const [fb, setFb] = useState<{ text: string; sub: string } | null>(null);
  const [pieceStart, setPieceStart] = useState(Date.now());
  const [now, setNow] = useState(Date.now());
  const boardRef = useRef<HTMLDivElement>(null);
  const nowRef = useRef<HTMLDivElement>(null);
  const lastSpot = useRef(startCells[0]);
  const timers = useRef<number[]>([]);
  const alive = useRef(true);
  const later = (ms: number, fn: () => void) => { timers.current.push(window.setTimeout(fn, ms)); };
  useEffect(() => () => { alive.current = false; timers.current.forEach((t) => clearTimeout(t)); }, []);

  const placedOn = (b: Board) => b.filter((s) => s > 0).length - lvl.starts;
  const placed = placedOn(board);
  const canPlay = phase.k === 'play' && !busy && piece !== null;
  const leftMs = Math.max(0, lvl.pieceS * 1000 - (now - pieceStart));

  useEffect(() => {
    if (!canPlay) return;
    const t = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(t);
  }, [canPlay]);

  const bump = (cells: number[]) => setFlash((f) => {
    const n = { ...f };
    cells.forEach((i) => { n[i] = (n[i] ?? 0) + 1; });
    return n;
  });

  const nextPiece = (s: Shape) => {
    setPiece(s);
    setTurns(0);
    setPieceStart(Date.now());
    setNow(Date.now());
    setBusy(false);
  };

  const finish = (end: End, finalBoard: Board, finalMistakes: number) => {
    if (end === 'cleared') sfx.cleared();
    setPiece(null);
    setPhase({ k: 'ending', end });
    setPeek(new Set());
    setMiss(null);
    setFb(null);
    setRevealFrom(lastSpot.current);
    later(REVEAL_MS + 1200, () => {
      const stats: PipesRoundStats = {
        level: options.level, placed: placedOn(finalBoard), total: pieces, end, mistakes: finalMistakes, hideMs, rotate,
      };
      const points = pipesPoints(stats);
      const endedAt = Date.now();
      if (!practice) app.addRound({ activity: 'hidden-pipes', day: app.day, startedAt, durationMs: endedAt - startedAt, input: 'typing', points, answers: [], pipes: stats });
      setPhase({ k: 'result', stats, points, endedAt });
    });
  };

  // The last three seconds tick: a tick on each whole second and a quieter tock on each half (3, 2.5 … 0.5 s left).
  const lastTick = useRef<number | null>(null);
  useEffect(() => { lastTick.current = null; }, [pieceStart]);
  useEffect(() => {
    if (!canPlay || leftMs <= 0 || leftMs > 3000) return;
    const half = Math.ceil(leftMs / 500);
    if (lastTick.current === null || half < lastTick.current) {
      lastTick.current = half;
      sfx.tick(half % 2 === 1);
    }
  }, [canPlay, leftMs]);

  // Running out of time is a mistake: the piece drops out of its box.
  useEffect(() => {
    if (canPlay && leftMs <= 0) void timeUp(piece);
  }, [canPlay, leftMs]);

  /** Count a mistake, play its sound and show the message. Returns the new count. */
  const countMistake = (text: string) => {
    const m = mistakes + 1;
    setMistakes(m);
    (m >= MAX_MISTAKES ? sfx.gameOver : sfx.mistake)();
    setFb({ text, sub: `Mistake ${m} of ${MAX_MISTAKES}${m < MAX_MISTAKES && !practice ? ` · −${MISTAKE_COST} points` : ''}` });
    return m;
  };

  /** Deal the next piece. If nothing could ever fill the board (never seen), the round counts as finished. */
  const dealNext = (b: Board, m: number, lost: Shape | null = null) => {
    const s = deal(b, rotate, lost);
    if (s === null) finish('cleared', b, m);
    else nextPiece(s);
  };

  const afterMistake = (m: number, lost: Shape) => {
    if (!alive.current) return;
    if (m >= MAX_MISTAKES) { finish('mistakes', board, m); return; }
    setFb(null);
    dealNext(board, m, lost);
  };

  const timeUp = async (lost: Shape) => {
    setBusy(true);
    const m = countMistake("Time's up");
    await Promise.all([fall(nowRef.current?.querySelector('.hp-turn') ?? null), wait(NO_EXPLAIN_MS)]);
    afterMistake(m, lost);
  };

  const placeAt = async (i: number) => {
    if (!canPlay || board[i]) return;
    const res = check(board, i, piece);
    if (!res.ok && res.reason === 'apart') return;
    setBusy(true);

    if (!res.ok) {
      setMiss({ i, shape: piece, sides: explain ? res.sides : [], fallen: false });
      const m = countMistake(!explain ? "Doesn't fit" : res.reason === 'clash' ? "The sides don't match" : 'No pipe to join there');
      if (explain) setPeek(new Set(SIDES.map((d) => beside(size, i, d)).filter((n): n is number => n !== null && board[n] > 0)));
      await nextFrame();
      const el = boardRef.current?.querySelector('.hp-lost') ?? null;
      const show = wait(explain ? EXPLAIN_MS : NO_EXPLAIN_MS);
      await play(el, [
        { transform: 'translateX(0)' }, { transform: 'translateX(-7%)' }, { transform: 'translateX(6%)' }, { transform: 'translateX(-4%)' }, { transform: 'translateX(0)' },
      ], { duration: 260, easing: 'ease-out' });
      await fall(el);
      setMiss((x) => x && { ...x, fallen: true });
      await show;
      if (!alive.current) return;
      if (explain) {
        bump([...hidden].filter((n) => SIDES.some((d) => beside(size, i, d) === n)));
        setPeek(new Set());
      }
      setMiss(null);
      afterMistake(m, piece);
      return;
    }

    const nextBoard = board.map((s, j) => (j === i ? piece : s));
    const filled = nextBoard.every((s) => s > 0);
    setBoard(nextBoard);
    setPiece(null);
    lastSpot.current = i;
    // The new piece hides after the chosen delay. The starting Ts stay in view until the first piece hides.
    if (hideMs !== null && !filled) {
      const cells = placed === 0 ? [i, ...startCells] : [i];
      later(hideMs, () => { setHidden((h) => new Set([...h, ...cells])); bump(cells); });
    }
    await nextFrame();
    await play(boardRef.current?.querySelector(`[data-cell="${i}"] .hp-face`) ?? null, [
      { transform: 'scale(1.35)', opacity: 0.4 }, { transform: 'scale(1)', opacity: 1 },
    ], { duration: 130, easing: 'ease-in' });
    if (!alive.current) return;
    sfx.clink(kindOf(piece));
    await play(boardRef.current?.querySelector(`[data-cell="${i}"] .hp-face`) ?? null, [
      { transform: 'scale(1)' }, { transform: 'scale(.93)' }, { transform: 'scale(1)' },
    ], { duration: 160, easing: 'ease-out' });
    if (!alive.current) return;
    if (filled) { finish('cleared', nextBoard, mistakes); return; }
    dealNext(nextBoard, mistakes);
  };

  const turnPiece = () => {
    if (!rotate || !canPlay) return;
    setPiece(turn(piece));
    setTurns((t) => t + 1);
  };

  const stopped = phase.k === 'result' ? phase.endedAt : undefined;

  if (phase.k === 'result') {
    const { stats } = phase;
    return (
      <div class="screen activity hidden-pipes">
        <ActivityHeader title={info.title} onExit={onExit} startedAt={startedAt} stopped={stopped} />
        <Result activity="hidden-pipes" points={phase.points} answers={[]} onAgain={onAgain} onMenu={onExit} practice={practice}
          summary={`${stats.placed} of ${stats.total} pieces laid · ${lvl.name.toLowerCase()}`}>
          <span class="muted" style={{ fontSize: '16px' }}>
            {stats.mistakes === 0 ? 'No mistakes' : `${stats.mistakes} ${stats.mistakes === 1 ? 'mistake' : 'mistakes'}${stats.end === 'mistakes' ? ', round over' : ''}`}
          </span>
          <div class="fc-reveal"><PipeBoard board={board} hidden={new Set()} peek={new Set()} flash={{}} /></div>
        </Result>
      </div>
    );
  }

  const left = pieces - placed;
  // The box spins the shape it was dealt, so turning animates; the shape itself is already turned.
  const dealt = piece === null ? null : Array.from({ length: (4 - (turns % 4)) % 4 }).reduce<Shape>((s) => turn(s), piece);
  const seconds = Math.ceil(leftMs / 1000);

  return (
    <div class="screen activity hidden-pipes">
      <ActivityHeader title={info.title} onExit={onExit} startedAt={startedAt} stopped={stopped} />
      <div class="fc-body">
        <div class="fc-status">
          <span class="fc-left"><b>{left}</b> {left === 1 ? 'piece' : 'pieces'} left</span>
          <span class="sc muted fc-small">{lvl.name.toLowerCase()}</span>
          <span class="fc-misses" role="img" aria-label={`${mistakes} of ${MAX_MISTAKES} mistakes`}>
            {Array.from({ length: MAX_MISTAKES }, (_, k) => <Miss key={k} used={k < mistakes} />)}
          </span>
        </div>
        <div class="deco hp-now" ref={nowRef}>
          <span class="sc muted fc-small hp-side">now</span>
          <button type="button" class="hp-piece" disabled={!rotate || !canPlay} onClick={turnPiece}
            aria-label={piece === null ? 'No piece' : `${describe(piece)}${rotate ? '. Tap to turn' : ''}`}>
            {dealt !== null && !miss && (
              <span class="hp-turn" key={`${pieceStart}`} style={{ rotate: `${turns * 90}deg` }}><Pipe shape={dealt} /></span>
            )}
          </button>
          <div class="hp-time">
            <span class="sc muted fc-small">{rotate ? 'tap the piece to turn it' : 'time to place it'}</span>
            <div class="meter fc-timer" role="img" aria-label={`${seconds} seconds for this piece`}>
              <div class="fc-countdown" style={{ width: `${canPlay ? (leftMs / (lvl.pieceS * 1000)) * 100 : 0}%` }} />
            </div>
            <span class="hp-seconds">{canPlay ? `${seconds} s` : ''}</span>
          </div>
        </div>
        <div class="hp-stage" ref={boardRef}>
          <PipeBoard board={board} hidden={hidden} peek={peek} flash={flash} miss={miss} revealFrom={revealFrom} onCell={canPlay ? placeAt : undefined} />
        </div>
        <div class="feedback compact fc-fb" aria-live="polite">
          {phase.k === 'ending'
            ? <span class={phase.end === 'cleared' ? 'right' : 'wrong'}>{phase.end === 'cleared' ? 'Every piece laid' : 'Three mistakes'}</span>
            : fb
              ? <><span class="wrong">{fb.text}</span><span class="newfact">{fb.sub}</span></>
              : <span class="newfact">{placed === 0 ? 'Tap a square to place the piece' : hideMs === null ? 'Pieces stay visible this round' : 'Remember where the open pipes are'}</span>}
        </div>
      </div>
    </div>
  );
}

/** Drops an element off the bottom of the screen, tumbling. */
async function fall(el: Element | null) {
  if (!el || reduced()) return;
  const drop = window.innerHeight - el.getBoundingClientRect().top + 60;
  await play(el, [
    { transform: 'translateY(0) rotate(0)' },
    { transform: `translateY(${drop}px) rotate(-75deg)` },
  ], { duration: 650, easing: 'cubic-bezier(.5,0,1,.6)', fill: 'forwards' });
}

function PipeBoard({ board, hidden, peek, flash, miss = null, revealFrom = null, onCell }: {
  board: Board; hidden: Set<number>; peek: Set<number>; flash: Record<number, number>;
  miss?: Misfit | null; revealFrom?: number | null; onCell?: (i: number) => void;
}) {
  const size = sizeOf(board);
  const dist = (i: number) => (revealFrom === null ? 0
    : Math.hypot((i % size) - (revealFrom % size), Math.floor(i / size) - Math.floor(revealFrom / size)));
  const far = Math.max(1, ...board.map((_, i) => dist(i)));
  return (
    <div class="hp-board" style={{ gridTemplate: `repeat(${size}, minmax(0, 1fr)) / repeat(${size}, minmax(0, 1fr))` }}>
      {board.map((s, i) => {
        const where = `Row ${Math.floor(i / size) + 1}, column ${(i % size) + 1}`;
        const unveil = revealFrom !== null && hidden.has(i);
        const veiled = s > 0 && !unveil && hidden.has(i) && !peek.has(i);
        const delay = unveil ? `${Math.round((dist(i) / far) * (REVEAL_MS - 350))}ms` : undefined;
        const lost = miss?.i === i ? miss : null;
        return (
          <div key={i} data-cell={i} class={`hp-cell${s ? (veiled ? ' veiled' : ' laid') : ''}${lost ? ' tried' : ''}`}>
            {s > 0
              ? (
                <span class="hp-face" role="img" aria-label={`${where}: ${veiled ? 'hidden' : describe(s)}`}>
                  {unveil
                    ? <><span class="fc-out" style={{ animationDelay: delay }}><Diamond /></span><span class="fc-in" style={{ animationDelay: delay }}><Pipe shape={s} /></span></>
                    : veiled ? <Diamond /> : <Pipe shape={s} />}
                </span>
              )
              : <button type="button" aria-label={`${where}: empty`} disabled={!onCell} onClick={() => onCell?.(i)} />}
            {s > 0 && (unveil
              ? <span class="fc-flash hp-flash" style={{ animationDelay: delay }} aria-hidden="true" />
              : flash[i] ? <span key={`f${flash[i]}`} class="fc-flash hp-flash" aria-hidden="true" /> : null)}
            {lost && !lost.fallen && <span class="hp-lost" aria-hidden="true"><Pipe shape={lost.shape} /></span>}
            {lost?.sides.map((d) => <span key={d} class={`hp-clash side-${d}`} aria-hidden="true"><Miss used /></span>)}
          </div>
        );
      })}
    </div>
  );
}

/** Where each side's pipe meets the edge of a 100 × 100 square, in side order: up, right, down, left. */
const MOUTH = ['50 -1', '101 50', '50 101', '-1 50'];

/** One pipe piece: gold with a thin ink outline, a highlight, and a collar at each open side. */
function Pipe({ shape }: { shape: Shape }) {
  const open = SIDES.filter((d) => isOpen(shape, d));
  const bend = KINDS.corner.includes(shape);
  const path = bend ? `M${MOUTH[open[0]]}Q50 50 ${MOUTH[open[1]]}` : open.map((d) => `M50 50L${MOUTH[d]}`).join('');
  const layer = (color: string, width: number) => (
    <>
      <path d={path} fill="none" stroke={color} stroke-width={width} />
      {!bend && <circle cx="50" cy="50" r={width / 2} fill={color} />}
    </>
  );
  return (
    <svg class="hp-pipe" viewBox="0 0 100 100" aria-hidden="true">
      {layer('var(--ink)', 33)}{layer('var(--pipe)', 28.5)}{layer('var(--pipe-shine)', 9)}
      {open.map((d) => (
        <rect key={d} x="28" y="1.2" width="44" height="11" rx="1.5" transform={`rotate(${d * 90} 50 50)`}
          fill="var(--pipe-collar)" stroke="var(--ink)" stroke-width="2.2" />
      ))}
    </svg>
  );
}

const SIDE_NAMES = ['up', 'right', 'down', 'left'];
function describe(s: Shape): string {
  const name = { straight: 'Straight pipe', corner: 'Corner', tee: 'T piece', plus: 'Plus piece' }[kindOf(s)];
  return `${name}, open ${SIDES.filter((d) => isOpen(s, d)).map((d) => SIDE_NAMES[d]).join(', ')}`;
}
