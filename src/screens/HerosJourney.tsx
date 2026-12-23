import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { KnightFigure, Shovel } from '../components/Knight';
import {
  FOES, FOOD, ITEMS, LINES, MAX_ENERGY, MONSTERS, SIZE, WEAPONS,
  isFoe, keepsWeapons, neighbors, saveJourney, saveJourneyRun, savedJourney, tryStep, usesEnergy, walk,
  type Foe, type Item, type Journey, type Knight, type SavedJourney, type Tile,
} from '../logic/journey';
import { prepareJourney, takeJourney } from '../logic/nextJourney';
import * as sfx from '../logic/sfx';
import { ACTIVITIES, useApp } from '../store/app';
import { ActivityHeader } from './Activity';
import { CheckRow } from './HiddenPipes';

/**
 * Hero's Journey 1.5: without energy, one sword, one shield and one garlic last the whole board, each foe needs different ones,
 * and he fights them in any order. Two rocks more, and maps with more to figure out.
 * Tapping any tile on the path goes back to it.
 * 1.4: without energy, he hunts a zombie, a ghost and a vampire in that order, with two rocks fewer.
 * 1.3: without energy, he starts beside his castle, locks stand in doorways, each monster has a lock before it
 * and two keys are easy to reach, with one monster fewer.
 * 1.2: an option to play without energy, with holes to cross and more rocks instead.
 * 1.1: 8 × 8 boards with more room, ham bones as the only food, and no holes or shovels.
 * 1.0: lead the knight through every tile once and finish at his castle. Each board has one solution.
 * There is nothing to memorize and any step can be taken back. An unfinished board is kept for later. Unscored for now.
 */

const info = ACTIVITIES.find((a) => a.id === 'heros-journey')!;

export function HerosJourney({ onExit }: { onExit: () => void }) {
  const [game, setGame] = useState<(SavedJourney & { id: number }) | null>(null);
  const open = (saved: SavedJourney) => {
    sfx.unlockAudio();
    setGame({ id: Date.now(), ...saved });
    window.scrollTo(0, 0);
  };
  const [making, setMaking] = useState(false);
  const start = async (energy: boolean) => {
    if (making) return;
    sfx.unlockAudio(); // has to happen during the tap, before any wait
    setMaking(true);
    const journey = await takeJourney(energy);
    setMaking(false);
    open({ journey, path: [journey.solution[0]], elapsedMs: 0 });
  };
  if (!game) return <Intro onExit={onExit} making={making} onStart={start} onContinue={open} />;
  return <Round key={game.id} saved={game} making={making} onExit={onExit} onAgain={() => start(usesEnergy(game.journey.tiles))} />;
}

/** Shown on the button in the rare case that the next board isn't ready yet. */
const MAKING = 'Drawing the map…';

const OPTIONS_KEY = 'herosJourney.options';
function savedEnergy(): boolean {
  try { return JSON.parse(localStorage.getItem(OPTIONS_KEY) ?? '{}').energy !== false; } catch { return true; }
}
function saveEnergy(energy: boolean) {
  try { localStorage.setItem(OPTIONS_KEY, JSON.stringify({ energy })); } catch { /* private mode */ }
}

const EMOJI: Partial<Record<Tile, string>> = {
  zombie: '🧟', ghost: '👻', vampire: '🧛', ham: '🍖', hole: '🕳️', key: '🗝️', lock: '🔒', sword: '🗡️', shield: '🛡️', garlic: '🧄', castle: '🏰',
};
const NAMES: Record<Tile, string> = {
  plain: 'empty', rock: 'rock', start: 'start', castle: 'castle', ham: 'ham bone', shovel: 'shovel', hole: 'hole', key: 'key', lock: 'lock', sword: 'sword', shield: 'shield', garlic: 'garlic', monster: 'monster', zombie: 'zombie', ghost: 'ghost', vampire: 'vampire',
};

const FOE_INFO: Record<Foe, { name: string; rank: string }> = {
  zombie: { name: 'Zombie', rank: 'The weakest' },
  ghost: { name: 'Ghost', rank: 'Stronger' },
  vampire: { name: 'Vampire', rank: 'The strongest' },
};

function Picture({ tile, monster }: { tile: Tile; monster: string }) {
  return <span class="hj-pic">{tile === 'shovel' ? <Shovel /> : tile === 'monster' ? monster : EMOJI[tile]}</span>;
}

function TileFace({ tile, monster }: { tile: Tile; monster: string }) {
  if (tile === 'plain' || tile === 'start') return null;
  if (tile === 'rock') return <span class="hj-tile is-rock" />;
  return (
    <span class={`hj-tile is-${isFoe(tile) ? 'monster' : tile}`}>
      <Picture tile={tile} monster={monster} />
      {tile === 'ham' && <b>+{FOOD}</b>}
    </span>
  );
}

function Intro({ making, onStart, onContinue, onExit }: {
  making: boolean;
  onStart: (energy: boolean) => void; onContinue: (saved: SavedJourney) => void; onExit: () => void;
}) {
  const [energy, setEnergy] = useState(savedEnergy);
  const [unfinished] = useState(savedJourney);
  useEffect(() => { if (!energy) prepareJourney(); }, [energy]);
  const row = (tiles: Tile[], text: string) => (
    <>
      <span class="hj-row">{tiles.map((t) => <TileFace key={t} tile={t} monster={MONSTERS[0]} />)}</span>
      <span>{text}</span>
    </>
  );
  return (
    <div class="screen activity heros-journey">
      <ActivityHeader title={info.title} onExit={onExit} />
      <div class="fc-intro fade-in-late">
        <div class="deco fc-rules">
          <h2>How to play</h2>
          <p>Lead the knight through every tile once, and finish at his castle.{energy && ' Each step costs 1 energy.'}</p>
          <div class="hj-legend">
            {energy ? row(['ham'], `A ham bone gives ${FOOD} energy, but only if it fits. The most he can hold is ${MAX_ENERGY}.`)
              : row(['shovel', 'hole'], 'A shovel gets him across one hole.')}
            {row(['key', 'lock'], 'A key opens one lock.')}
            {energy ? row(['sword', 'shield', 'monster'], 'A sword and a shield defeat one monster.') : (
              <>
                {row(['sword', 'zombie'], 'He needs the sword to defeat the zombie.')}
                {row(['shield', 'ghost'], 'For the ghost, he needs the shield too.')}
                {row(['garlic', 'vampire'], 'For the vampire, he needs all that and the garlic.')}
              </>
            )}
          </div>
          <p>{energy ? 'He can carry only one of each item.' : 'He keeps his weapons, but can carry only one shovel and one key at a time.'} Tiles he can enter next are outlined in green. Tap anywhere on his path to go back there.</p>
        </div>
        <span class="fc-note center">Every board has exactly one solution. Leave any time and your path is saved.</span>
        <CheckRow label="Play without energy" on={!energy} onChange={(off) => { setEnergy(!off); saveEnergy(!off); }} />
        {unfinished ? (
          <div class="result-actions fc-start">
            <button type="button" class="btn-ink btn-wide" onClick={() => onContinue(unfinished)}>Continue journey</button>
            <button type="button" class="btn-line" disabled={making} onClick={() => onStart(energy)}>{making ? MAKING : 'New board'}</button>
          </div>
        ) : <button type="button" class="btn-ink btn-wide fc-start" disabled={making} onClick={() => onStart(energy)}>{making ? MAKING : 'Start'}</button>}
      </div>
    </div>
  );
}

/** The sound of stepping onto a tile. */
function stepSound(tile: Tile) {
  if (tile === 'ham') sfx.crunch();
  else if (tile === 'monster' || isFoe(tile)) sfx.growl();
  else if (tile === 'lock') sfx.clink('corner');
  else if (tile !== 'plain') sfx.pop();
}

type Phase = 'play' | 'home' | 'shown';

function Round({ saved, making, onExit, onAgain }: { saved: SavedJourney; making: boolean; onExit: () => void; onAgain: () => void }) {
  const { day, openDailyStats } = useApp();
  const { journey } = saved;
  const { tiles, solution } = journey;
  const [path, setPath] = useState(saved.path);
  useEffect(() => { if (!usesEnergy(tiles)) prepareJourney(); }, []);
  const [phase, setPhase] = useState<Phase>('play');
  /** What he says about the tile just tapped. */
  const [said, setSaid] = useState<{ at: number; text: string } | null>(null);
  /** Show solution ends the board, so it takes a second tap. */
  const [giveUp, setGiveUp] = useState(false);
  const [startedAt, setStartedAt] = useState(() => Date.now() - saved.elapsedMs);
  const [endedAt, setEndedAt] = useState<number>();

  // The clock stops while the board is left or the app is in the background.
  const live = useRef({ path, startedAt, playing: true });
  live.current = { path, startedAt, playing: phase === 'play' };
  const save = () => {
    const l = live.current;
    if (l.playing) saveJourney({ journey, path: l.path, elapsedMs: Date.now() - l.startedAt });
  };
  useEffect(save, [path]);
  useEffect(() => {
    let away: number | null = null;
    const onVisibility = () => {
      if (document.hidden) { save(); away = Date.now(); }
      else if (away !== null) {
        const gone = Date.now() - away;
        away = null;
        setStartedAt((t) => t + gone);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => { document.removeEventListener('visibilitychange', onVisibility); if (!document.hidden) save(); };
  }, []);

  const knight = useMemo(() => walk(tiles, path), [path]);
  const at = path[path.length - 1];
  const next = useMemo(() => new Set(neighbors(at).filter((i) => tryStep(tiles, path, i, knight) === 'ok')), [path]);
  const left = solution.length - path.length;
  /** Whether he hunts the zombie, the ghost and the vampire. An unfinished board from before 1.4 has plain monsters. */
  const hunting = tiles.some(isFoe);
  /** With lasting weapons he picks his own fights. An unfinished board from 1.4 has a fixed order instead. */
  const free = keepsWeapons(tiles);
  /** The words rising from him after a fight. */
  const [cheer, setCheer] = useState<{ id: number; at: number; text: string } | null>(null);

  const go = (p: number[]) => {
    if (p.length < path.length) setCheer(null);
    setPath(p);
    setSaid(null);
    setGiveUp(false);
  };

  const tap = (i: number) => {
    if (phase !== 'play') return;
    const visited = path.indexOf(i);
    if (visited >= 0) {
      if (visited < path.length - 1) go(path.slice(0, visited + 1));
      return;
    }
    const step = tryStep(tiles, path, i, knight);
    if (step === null) return;
    if (step !== 'ok') { setSaid({ at: i, text: LINES[step] }); return; }
    go([...path, i]);
    if (isFoe(tiles[i])) setCheer({ id: Date.now(), at: i, text: knight.beaten + 1 === FOES.length ? 'Evil vanquished' : 'Level up' });
    if (tiles[i] !== 'castle') { stepSound(tiles[i]); return; }
    const now = Date.now();
    sfx.cleared();
    setEndedAt(now);
    setPhase('home');
    saveJourneyRun({ day, endedAt: now, durationMs: now - startedAt, energy: usesEnergy(tiles) });
    end();
  };

  const end = () => {
    live.current.playing = false;
    saveJourney(null);
  };

  const showSolution = () => {
    if (!giveUp) { setGiveUp(true); return; }
    end();
    setEndedAt(Date.now());
    setSaid(null);
    setPhase('shown');
  };

  if (phase !== 'play') {
    const seconds = Math.floor((endedAt! - startedAt) / 1000);
    const home = phase === 'home';
    return (
      <div class="screen activity heros-journey">
        <ActivityHeader title={info.title} onExit={onExit} startedAt={startedAt} stopped={endedAt} />
        <div class="result fade-in">
          <span class="sc big-label" role="status">{home ? 'journey complete' : 'the way home'}</span>
          {home && <span class="pts">{seconds >= 60 && `${Math.floor(seconds / 60)} min `}{seconds % 60} s</span>}
          <span class="muted" style={{ fontSize: '17px' }}>{home ? 'No points yet: this game is still being tested' : 'This was the only path to the castle'}</span>
          <Board journey={journey} path={solution} />
          <div class="result-actions">
            <button type="button" class="btn-ink btn-wide" onClick={onExit}>Back to menu</button>
            <div class="result-pair">
              <button type="button" class="btn-line" disabled={making} onClick={onAgain}>{making ? MAKING : 'Play again'}</button>
              <button type="button" class="btn-line" onClick={() => openDailyStats('heros-journey')}>Daily stats</button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const line = said?.text ?? (next.size === 0 ? "I'm stuck! Let's go back a little." : null);
  return (
    <div class="screen activity heros-journey">
      <ActivityHeader title={info.title} onExit={() => { save(); onExit(); }} startedAt={startedAt} />
      <div class="fc-body">
        {!hunting ? <Status knight={knight} />
          : knight.beaten === FOES.length ? <GoHome left={left} />
          : free ? <Hunt beaten={path.map((i) => tiles[i]).filter(isFoe)} pack={knight.pack} />
          : <Target beaten={knight.beaten} />}
        <Board journey={journey} path={path} next={next} refused={said?.at} cheer={cheer} onTap={tap} />
        {hunting && <Status knight={knight} garlic={free} />}
        {/* While he hunts he doesn't speak. His lines may come back as captions over the board. */}
        {!hunting && (
          <div class="hj-talk" aria-live="polite">
            <span class="hj-portrait"><KnightFigure /></span>
            {line
              ? <span class="hj-say">{line}</span>
              : <span class="fc-note">{left} {left === 1 ? 'tile' : 'tiles'} left. Tap his path to go back.</span>}
          </div>
        )}
        <div class="result-pair">
          <button type="button" class="btn-line" disabled={path.length === 1} onClick={() => go(path.slice(0, 1))}>Start over</button>
          <button type="button" class="btn-line" onClick={showSolution}>{giveUp ? 'Tap again to give up' : 'Show solution'}</button>
        </div>
      </div>
    </div>
  );
}

/** Every foe with what it takes to defeat it. */
function Hunt({ beaten, pack }: { beaten: Foe[]; pack: Knight['pack'] }) {
  return (
    <div class="deco hj-hunt" aria-live="polite">
      {FOES.map((foe) => {
        const done = beaten.includes(foe);
        const needs = WEAPONS[foe].map((w) => `${NAMES[w]}${pack[w] ? ' (found)' : ''}`).join(', ');
        return (
          <span key={foe} class={done ? 'done' : ''} role="img" aria-label={`${FOE_INFO[foe].name}: ${done ? 'defeated' : `needs ${needs}`}`}>
            <span class="hj-prey"><Picture tile={foe} monster="" /></span>
            <span class="hj-needs">
              {done ? '✓' : WEAPONS[foe].map((w) => <span key={w} class={pack[w] ? 'has' : ''}><Picture tile={w} monster="" /></span>)}
            </span>
          </span>
        );
      })}
    </div>
  );
}

/** On boards from 1.4: who to fight next. */
function Target({ beaten }: { beaten: number }) {
  const foe = FOES[beaten];
  return (
    <div class="deco hj-target" aria-live="polite">
      <span class="hj-foe"><Picture tile={foe} monster="" /></span>
      <span class="hj-aim">
        <span class="sc muted fc-small">next foe</span>
        <b>{FOE_INFO[foe].name}</b>
        <span class="fc-note">{FOE_INFO[foe].rank}</span>
      </span>
      <span class="hj-ranks" role="img" aria-label={`${beaten} of ${FOES.length} defeated`}>
        {FOES.map((f, n) => <span key={f} class={n < beaten ? 'done' : n === beaten ? 'now' : ''}><Picture tile={f} monster="" /></span>)}
      </span>
    </div>
  );
}

/** Once every foe is defeated. */
function GoHome({ left }: { left: number }) {
  return (
    <div class="deco hj-target" aria-live="polite">
      <span class="hj-foe is-home"><Picture tile="castle" monster="" /></span>
      <span class="hj-aim">
        <span class="sc muted fc-small">evil vanquished</span>
        <b>Time to go home</b>
        <span class="fc-note">{left} {left === 1 ? 'tile' : 'tiles'} left to explore</span>
      </span>
    </div>
  );
}

function Status({ knight, garlic = false }: { knight: Knight; garlic?: boolean }) {
  const { energy, pack } = knight;
  // Without energy there are holes, so only then does he need room for a shovel.
  const items = ITEMS.filter((i) => (i !== 'shovel' || energy === null) && (i !== 'garlic' || garlic));
  const slot = (item: Item): ComponentChildren => (
    <span key={item} class={`hj-slot${pack[item] ? ' has' : ''}`} role="img" aria-label={`${NAMES[item]}: ${pack[item] ? 'carried' : 'none'}`}>
      <Picture tile={item} monster="" />
    </span>
  );
  return (
    <div class="deco hj-status">
      {energy !== null && (
        <div class="hj-energy" role="img" aria-label={`Energy ${energy} of ${MAX_ENERGY}`}>
          <span class="sc muted fc-small">energy</span>
          <span class="hj-pips">{Array.from({ length: MAX_ENERGY }, (_, i) => <i key={i} class={i < energy ? (energy < 3 ? 'low' : 'on') : ''} />)}</span>
          <span class="hj-count">{energy}<small> / {MAX_ENERGY}</small></span>
        </div>
      )}
      <div class="hj-pack">
        <span class="sc muted fc-small">pack</span>
        <span class="hj-slots">{items.map(slot)}</span>
      </div>
    </div>
  );
}

const x = (i: number) => (i % SIZE) * 100 + 50;
const y = (i: number) => Math.floor(i / SIZE) * 100 + 50;

function Board({ journey, path, next, refused, cheer, onTap }: {
  journey: Journey; path: number[]; next?: Set<number>; refused?: number; cheer?: { id: number; at: number; text: string } | null; onTap?: (i: number) => void;
}) {
  const { tiles, monster } = journey;
  const been = new Set(path), at = path[path.length - 1];
  return (
    <div class="hj-board">
      {tiles.map((tile, i) => {
        const open = next?.has(i);
        const label = `Row ${Math.floor(i / SIZE) + 1}, column ${(i % SIZE) + 1}: ${i === at ? 'the knight' : NAMES[tile]}${
          i !== at && been.has(i) ? ', visited, tap to go back here' : open ? ', can enter' : ''}`;
        return (
          <div key={i} class={`hj-cell${been.has(i) ? ' been' : ''}${open ? ' open' : ''}${i === refused ? ' refused' : ''}`}>
            <TileFace tile={tile} monster={monster} />
            {onTap && <button type="button" data-cell={i} aria-label={label} onClick={() => onTap(i)} />}
          </div>
        );
      })}
      <svg class="hj-trail" viewBox={`0 0 ${SIZE * 100} ${SIZE * 100}`} aria-hidden="true">
        <circle cx={x(path[0])} cy={y(path[0])} r="13" />
        <polyline points={path.map((i) => `${x(i)},${y(i)}`).join(' ')} />
      </svg>
      <div class="hj-knight" style={{ left: `${((at % SIZE) * 100) / SIZE}%`, top: `${(Math.floor(at / SIZE) * 100) / SIZE}%` }}>
        <KnightFigure />
      </div>
      {cheer && <Cheer key={cheer.id} at={cheer.at} text={cheer.text} />}
    </div>
  );
}

/** Rises from his tile and fades. Near an edge it moves inward so that the words stay on the board. */
function Cheer({ at, text }: { at: number; text: string }) {
  const half = text.length > 10 ? 45 : 22;
  const across = Math.min(100 - half, Math.max(half, ((at % SIZE) + 0.5) * 100 / SIZE));
  const down = Math.max(24, (Math.floor(at / SIZE) * 100) / SIZE);
  return <span class="hj-cheer" style={{ left: `${across}%`, top: `${down}%` }}>{text}</span>;
}
