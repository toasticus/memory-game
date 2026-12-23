import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Board, NAMES, Picture, TileFace } from '../components/JourneyBoard';
import { KnightFigure } from '../components/Knight';
import {
  FOES, FOOD, ITEMS, LINES, MAX_ENERGY, MONSTERS, WEAPONS,
  isFoe, keepsWeapons, openCount, neighbors, saveJourney, saveJourneyRun, savedJourney, tryStep, usesEnergy, walk,
  type Foe, type Item, type Journey, type Knight, type SavedJourney, type Tile,
} from '../logic/journey';
import { prepareJourney, takeJourney } from '../logic/nextJourney';
import * as sfx from '../logic/sfx';
import { ACTIVITIES, useApp } from '../store/app';
import { ActivityHeader } from './Activity';
import { CheckRow } from './HiddenPipes';
import { MapEditor } from './MapEditor';

/**
 * Hero's Journey 1.6: a map editor, where a map can be painted, tested and checked for its number of solutions.
 * 1.5: without energy, one sword, one shield and one garlic last the whole board, each foe needs different ones,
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
  const [editing, setEditing] = useState(false);
  /** A map from the editor being tried out. */
  const [test, setTest] = useState<{ id: number; journey: Journey } | null>(null);
  const tryOut = (journey: Journey) => { sfx.unlockAudio(); setTest({ id: Date.now(), journey }); window.scrollTo(0, 0); };
  const start = async (energy: boolean) => {
    if (making) return;
    sfx.unlockAudio(); // has to happen during the tap, before any wait
    setMaking(true);
    const journey = await takeJourney(energy);
    setMaking(false);
    open({ journey, path: [journey.solution[0]], elapsedMs: 0 });
  };
  if (test) {
    const back = () => { setTest(null); window.scrollTo(0, 0); };
    return <Round key={test.id} test saved={{ journey: test.journey, path: [test.journey.tiles.indexOf('start')], elapsedMs: 0 }} making={false} onExit={back} onAgain={() => tryOut(test.journey)} />;
  }
  if (editing) return <MapEditor onExit={() => setEditing(false)} onTest={tryOut} />;
  if (!game) return <Intro onExit={onExit} making={making} onStart={start} onContinue={open} onEdit={() => { setEditing(true); window.scrollTo(0, 0); }} />;
  return <Round key={game.id} saved={game} making={making} onExit={onExit} onAgain={() => start(usesEnergy(game.journey.tiles))} />;
}

/** Shown on the button in the rare case that the next board isn't ready yet. */
const MAKING = 'Drawing the map…';

const OPTIONS_KEY = 'herosJourney.options';
interface Options { energy: boolean; editor: boolean }
function savedOptions(): Options {
  const defaults = { energy: true, editor: false };
  try { return { ...defaults, ...JSON.parse(localStorage.getItem(OPTIONS_KEY) ?? '{}') }; } catch { return defaults; }
}
function saveOptions(options: Options) {
  try { localStorage.setItem(OPTIONS_KEY, JSON.stringify(options)); } catch { /* private mode */ }
}

const FOE_INFO: Record<Foe, { name: string; rank: string }> = {
  zombie: { name: 'Zombie', rank: 'The weakest' },
  ghost: { name: 'Ghost', rank: 'Stronger' },
  vampire: { name: 'Vampire', rank: 'The strongest' },
};

function Intro({ making, onStart, onContinue, onEdit, onExit }: {
  making: boolean;
  onStart: (energy: boolean) => void; onContinue: (saved: SavedJourney) => void; onEdit: () => void; onExit: () => void;
}) {
  const [options, setOptions] = useState(savedOptions);
  const change = (part: Partial<Options>) => { const o = { ...options, ...part }; setOptions(o); saveOptions(o); };
  const { editor } = options;
  const energy = options.energy && !editor; // maps from the editor never use energy
  const [unfinished] = useState(savedJourney);
  useEffect(() => { if (!energy && !editor) prepareJourney(); }, [energy, editor]);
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
        <div class="hp-checks">
          <CheckRow label="Map editor" on={editor} onChange={(on) => change({ editor: on })} />
          {!editor && <CheckRow label="Play without energy" on={!energy} onChange={(off) => change({ energy: !off })} />}
        </div>
        {editor ? <button type="button" class="btn-ink btn-wide fc-start" onClick={onEdit}>Open the editor</button> : unfinished ? (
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

/** One board. A `test` of a map from the editor isn't saved or counted, and exits to the editor. */
function Round({ saved, making, test = false, onExit, onAgain }: { saved: SavedJourney; making: boolean; test?: boolean; onExit: () => void; onAgain: () => void }) {
  const { day, openDailyStats } = useApp();
  const { journey } = saved;
  const { tiles, solution } = journey;
  const [path, setPath] = useState(saved.path);
  useEffect(() => { if (!test && !usesEnergy(tiles)) prepareJourney(); }, []);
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
    if (l.playing && !test) saveJourney({ journey, path: l.path, elapsedMs: Date.now() - l.startedAt });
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
  const left = openCount(tiles) - path.length;
  /** With lasting weapons he picks his own fights. An unfinished board from 1.4 has a fixed order instead. */
  const free = keepsWeapons(tiles);
  /** Whether he hunts the zombie, the ghost and the vampire. An unfinished board from before 1.4 has plain monsters. */
  const hunting = free || tiles.some(isFoe);
  /** All three, except on some maps from the editor. */
  const foes = FOES.filter((f) => tiles.includes(f));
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
    if (isFoe(tiles[i])) setCheer({ id: Date.now(), at: i, text: knight.beaten + 1 === foes.length ? 'Evil vanquished' : 'Level up' });
    if (tiles[i] !== 'castle') { stepSound(tiles[i]); return; }
    const now = Date.now();
    sfx.cleared();
    setEndedAt(now);
    setPhase('home');
    if (!test) saveJourneyRun({ day, endedAt: now, durationMs: now - startedAt, energy: usesEnergy(tiles) });
    end();
  };

  const end = () => {
    live.current.playing = false;
    if (!test) saveJourney(null);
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
          <span class="muted" style={{ fontSize: '17px' }}>{test ? 'A test of your map' : home ? 'No points yet: this game is still being tested' : 'This was the only path to the castle'}</span>
          <Board journey={journey} path={home ? path : solution} />
          <div class="result-actions">
            <button type="button" class="btn-ink btn-wide" onClick={onExit}>{test ? 'Back to the editor' : 'Back to menu'}</button>
            <div class="result-pair">
              <button type="button" class="btn-line" disabled={making} onClick={onAgain}>{making ? MAKING : test ? 'Test again' : 'Play again'}</button>
              {!test && <button type="button" class="btn-line" onClick={() => openDailyStats('heros-journey')}>Daily stats</button>}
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
          : knight.beaten === foes.length ? <GoHome left={left} />
          : free ? <Hunt foes={foes} beaten={path.map((i) => tiles[i]).filter(isFoe)} pack={knight.pack} />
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
          {test ? <button type="button" class="btn-line" onClick={onExit}>End test</button>
            : <button type="button" class="btn-line" onClick={showSolution}>{giveUp ? 'Tap again to give up' : 'Show solution'}</button>}
        </div>
      </div>
    </div>
  );
}

/** Every foe with what it takes to defeat it. */
function Hunt({ foes, beaten, pack }: { foes: Foe[]; beaten: Foe[]; pack: Knight['pack'] }) {
  return (
    <div class="deco hj-hunt" aria-live="polite">
      {foes.map((foe) => {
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
