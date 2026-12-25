import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { FencePicture } from '../components/Fences';
import { Clump } from '../components/Forest';
import { Board, NAMES, Picture, TileFace } from '../components/JourneyBoard';
import { Gravestone, KnightFigure } from '../components/Knight';
import { LessonTip, LessonWindow } from '../components/LessonTips';
import { Victory } from '../components/Victory';
import {
  FOES, ITEMS, LINES, MAX_ENERGY, SIZE,
  isFoe, isRoundTrip, movesLeft, neighbors, saveJourney, saveJourneyRun, savedJourney, startOf, tryStep, usesEnergy, walk, weaponsOn,
  type Foe, type Item, type Journey, type Knight, type Level, type SavedJourney, type Tile, type Weapons,
} from '../logic/journey';
import { drag, type Point } from '../logic/journeyDrag';
import { CHALLENGES, challengeByCode, challengeJourney, challengeProgress, finishChallenge, saveChallenge, type Challenge } from '../logic/journeyChallenges';
import { CLUES, clueTiles } from '../logic/journeyClues';
import { LESSONS, finishLesson, lessonJourney, lessonsDone, refusal, sceneOf, tipFor, type Lesson, type Tip } from '../logic/journeyLessons';
import { LEVELS, findJourney, prepareJourney, takeJourney } from '../logic/journeyMaps';
import { CODE_LENGTH, boardName } from '../logic/journeyNames';
import {
  RATINGS, amend, markCopied, moved, newRecords, newTrack, record, recordsText, trackOf, type Clue, type Feedback, type Mark, type PlayRecord,
} from '../logic/journeyRecords';
import * as sfx from '../logic/sfx';
import { ACTIVITIES, useApp } from '../store/app';
import { ActivityHeader } from './Activity';
import { CheckRow } from './HiddenPipes';
import { MapEditor } from './MapEditor';

/**
 * Hero's Journey 2.16: any map can be played by its code, from the tab with the challenges.
 * 2.15: after a map, one button opens a window to pick the level of the next one. The clock stays
 * only when he didn't get home. Very Hard is called Expert.
 * 2.14: a map ends with a brass fanfare, three fireworks over the board and his time in large letters.
 * Tutorials and tests of a map keep the short chime.
 * 2.13: shorter rules on the intro, since the tutorials teach the rest.
 * 2.12: special maps, each built around an idea, in one of every four games on Hard and Very Hard. They have
 * a title, and there can be several of the same monster, also in the map editor.
 * 2.11: after "I'm stuck" he can write what he noticed, in a box below the board. It is kept with that moment.
 * 2.10: a tab with the hardest maps, to pick from. Each keeps its own path and time until he is home,
 * and has a check mark after that. They have no clues, no solution to look at, and can't be opened in the editor.
 * 2.9: two clues for each map. The first shows eight tiles from the middle of the right path, the second its
 * first eight. They don't tell which way he walks, and the record of the game says when he asked for them.
 * 2.8: three tutorials, on small maps with captions that answer what the player does.
 * 2.7: new maps for Hard and Very Hard, where the last monster can fall anywhere near the end, axe maps on Hard too,
 * and maps sorted anew by how long he took. The axe in his pack rings after the weapons. Each kind of tile has its color.
 * 2.6: one of every two games above easy has a church, to find out more about them.
 * 2.5: maps from the editor can give him an axe, and very hard boards can be edited too.
 * 2.4: he can be dragged along his path. Levels sorted by how many wrong positions a careful player can get into,
 * churches from Medium up, no key that gives away the first step, and axes that are needed early on. Grass and wheat on the tiles,
 * and each weapon rings when a new map opens.
 * 2.3: churches, which he can walk over twice, and fences in the map editor. While playing, one button opens
 * everything he can tell about a map: that he is stuck, a wow, a rating and a note, all kept with the record of the game.
 * After a test of a map, his path stays drawn over it in the editor.
 * 2.2: four levels. Easy ones are new maps with no holes and many trees, and very hard ones need the axe.
 * Fences between tiles keep players from wasting time on dull mistakes, fewer of them the harder the level.
 * Every map has a name of five letters.
 * 2.1: every game is recorded with its map, the time and his longest stops, to find out what makes a map hard.
 * On axe maps, a set of their own, he has to cut down the trees of one blocked tile to get home.
 * He can rate a map, start its record afresh, and copy the records. 400 simpler maps with a lock or a hole fewer join the others.
 * 2.0: he sets out from the castle itself and his last move takes him back onto it. New maps, each with a line
 * of trees and locks across it, some with a monster or a hole that he could deal with early but has to leave for later.
 * 1.9: forests on the blocked tiles, a knight and a path in blue, rays under the weapons, items that fly into
 * the pack, and a sound and a gravestone for each defeated monster.
 * 1.8: the ghost takes a candle and nothing else, the vampire no longer takes a shield, and any of the three
 * can be the first to fall. New maps, most of them with wrong ways that still reach the weapon he needs first.
 * 1.7: boards come from a set made ahead of time, with real choices, locks that divide the board, and swords
 * that are never a gift.
 * 1.6: a map editor, where a map can be painted, tested and checked for its number of solutions,
 * starting from scratch or from a board he is playing. New boards never use energy.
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
  /** The board to open in the editor, or the last map edited. */
  const [editing, setEditing] = useState<Journey | 'last' | null>(null);
  const edit = (what: Journey | 'last') => { setGame(null); setTrail(undefined); setEditing(what); window.scrollTo(0, 0); };
  /** A map from the editor being tried out. */
  const [test, setTest] = useState<{ id: number; journey: Journey } | null>(null);
  /** His path in the last test. */
  const [trail, setTrail] = useState<number[]>();
  const tryOut = (journey: Journey) => { sfx.unlockAudio(); setTest({ id: Date.now(), journey }); setEditing('last'); window.scrollTo(0, 0); };
  /** A new map, of the level last chosen or a new choice. */
  const start = async (level = savedOptions().level) => {
    if (making) return;
    sfx.unlockAudio(); // has to happen during the tap, before any wait
    leaveUnfinished();
    saveOptions({ ...savedOptions(), tab: 'normal', level });
    setMaking(true);
    const journey = await takeJourney(level, true);
    setMaking(false);
    open({ journey, path: [journey.solution[0]], elapsedMs: 0 });
  };
  /** The tutorial being played. */
  const [lesson, setLesson] = useState<{ id: number; lesson: Lesson } | null>(null);
  const teach = (which: Lesson) => { sfx.unlockAudio(); setLesson({ id: Date.now(), lesson: which }); saveOptions({ ...savedOptions(), lesson: which.id }); window.scrollTo(0, 0); };
  if (lesson) return <LessonRound key={lesson.id} lesson={lesson.lesson} onTeach={teach} onExit={() => { setLesson(null); window.scrollTo(0, 0); }} />;
  /** The challenge map being played. */
  const [challenge, setChallenge] = useState<{ id: number; map: Challenge; saved: SavedJourney } | null>(null);
  const take = (map: Challenge) => {
    sfx.unlockAudio();
    const journey = challengeJourney(map);
    setChallenge({ id: Date.now(), map, saved: challengeProgress()[map.id].left ?? { journey, path: [journey.solution[0]], elapsedMs: 0 } });
    window.scrollTo(0, 0);
  };
  /** Opens the map with this code. A challenge keeps its own progress, and the unfinished map just goes on. */
  const playCode = async (code: string) => {
    sfx.unlockAudio();
    const dare = challengeByCode(code), left = savedJourney();
    if (dare) { take(dare); return true; }
    if (left && boardName(left.journey.tiles) === code) { open(left); return true; }
    const journey = await findJourney(code);
    if (!journey) return false;
    leaveUnfinished();
    open({ journey, path: [journey.solution[0]], elapsedMs: 0 });
    return true;
  };
  if (challenge) return <Round key={challenge.id} challenge={challenge.map} saved={challenge.saved} making={false} onExit={() => { setChallenge(null); window.scrollTo(0, 0); }} onMenu={onExit} onAgain={() => take(challenge.map)} />;
  if (test) {
    const back = (path: number[]) => { setTest(null); setTrail(path); window.scrollTo(0, 0); };
    return <Round key={test.id} test saved={{ journey: test.journey, path: [startOf(test.journey.tiles)], elapsedMs: 0 }} making={false} onExit={back} onAgain={() => tryOut(test.journey)} />;
  }
  if (editing) return <MapEditor open={editing === 'last' ? undefined : editing} trail={trail} onExit={() => setEditing(null)} onTest={tryOut} />;
  if (!game) return <Intro onExit={onExit} making={making} onStart={() => start()} onContinue={open} onEdit={() => edit('last')} onTeach={teach} onTake={take} onCode={playCode} />;
  return <Round key={game.id} saved={game} making={making} onExit={onExit} onMenu={onExit} onAgain={start} onOptions={() => { setGame(null); window.scrollTo(0, 0); }} onEdit={() => edit(game.journey)} />;
}

/** Keeps the record of an unfinished board that is about to make way for a new one. */
function leaveUnfinished() {
  const left = savedJourney();
  if (!left) return;
  if (left.track?.steps) record(left.journey, info.version!, 'left', left.track, left.path, left.elapsedMs);
  saveJourney(null);
}

/** Shown on the button in the rare case that the maps aren't loaded yet. */
const MAKING = 'Drawing the map…';

const OPTIONS_KEY = 'herosJourney.options';
/** What is chosen on the intro screen: the tab, and on the normal one the map editor, or the tutorials and which one, or the level. */
interface Options { tab: 'normal' | 'challenge'; editor: boolean; tutorials: boolean; lesson: string; level: Level }
function savedOptions(): Options {
  try {
    // Before 2.2 there was a checkbox for the axe.
    const { tab, editor, tutorials, lesson, level, axe } = JSON.parse(localStorage.getItem(OPTIONS_KEY) ?? '{}');
    return { tab: tab === 'challenge' ? tab : 'normal', editor: editor === true, tutorials: tutorials === true, lesson: LESSONS.find((l) => l.id === lesson)?.id ?? LESSONS[0].id, level: LEVELS.find((l) => l.id === level)?.id ?? (axe === true ? 'very-hard' : 'easy') };
  } catch { return { tab: 'normal', editor: false, tutorials: false, lesson: LESSONS[0].id, level: 'easy' }; }
}
function saveOptions(options: Options) {
  try { localStorage.setItem(OPTIONS_KEY, JSON.stringify(options)); } catch { /* private mode */ }
}

const FOE_INFO: Record<Foe, { name: string; rank: string }> = {
  zombie: { name: 'Zombie', rank: 'The weakest' },
  ghost: { name: 'Ghost', rank: 'Stronger' },
  vampire: { name: 'Vampire', rank: 'The strongest' },
};

function Intro({ making, onStart, onContinue, onEdit, onTeach, onTake, onCode, onExit }: {
  making: boolean;
  onStart: () => void; onContinue: (saved: SavedJourney) => void; onEdit: () => void; onTeach: (lesson: Lesson) => void; onTake: (map: Challenge) => void; onCode: (code: string) => Promise<boolean>; onExit: () => void;
}) {
  const [options, setOptions] = useState(savedOptions);
  const { editor, tutorials, level } = options, lesson = LESSONS.find((l) => l.id === options.lesson)!, [done] = useState(lessonsDone);
  const axe = level === 'hard' || level === 'very-hard';
  const set = (part: Partial<Options>) => { const o = { ...options, ...part }; setOptions(o); saveOptions(o); };
  const [unfinished] = useState(savedJourney);
  useEffect(() => { if (!editor) prepareJourney(level); }, [editor, level]);
  const row = (tiles: (Tile | Item)[], text: string) => (
    <>
      <span class="hj-row">{tiles.map((t) => (t === 'axe' ? <span key={t} class="hj-tile is-axe"><Picture tile={t} /></span> : t === 'rock' ? <span key={t} class="hj-tile is-rock"><Clump /></span> : <TileFace key={t} tile={t} />))}</span>
      <span>{text}</span>
    </>
  );
  return (
    <div class="screen activity heros-journey">
      <ActivityHeader title={info.title} onExit={onExit} />
      <div class="hj-tabs fade-in-late" role="tablist">
        {(['normal', 'challenge'] as const).map((tab) => (
          <button key={tab} type="button" role="tab" aria-selected={tab === options.tab} onClick={() => set({ tab })}>{tab === 'normal' ? 'Normal' : 'Challenge'}</button>
        ))}
      </div>
      {options.tab === 'challenge' ? <Challenges onTake={onTake} onCode={onCode} /> : <div class="fc-intro fade-in-late">
        <div class="deco fc-rules">
          <h2>How to play</h2>
          <p>The knight sets out from his castle on an adventure. Lead him through every tile once, and back home at the end.</p>
          <div class="hj-legend">
            {level !== 'easy' && row(['shovel', 'hole'], 'A shovel gets him across one hole.')}
            {row(['key', 'lock'], 'A key opens one lock.')}
            {level !== 'easy' && row(['church'], 'He can pass through a church tile twice.')}
            {row(['sword', 'zombie'], 'He needs the sword to defeat zombies.')}
            {row(['candle', 'ghost'], 'With the candle, he casts a spell on ghosts.')}
            {row(['garlic', 'vampire'], 'He needs the sword and the garlic to defeat vampires.')}
            <span class="hj-row"><span class="hj-tile is-fence"><FencePicture /></span></span><span>He can't climb over fences.</span>
            {axe && row(['axe', 'rock'], 'The axe can be used to cut a path through one forest tile.')}
          </div>
        </div>
        {tutorials && <span class="fc-note center">Three small maps teach the rules, a few at a time.</span>}
        {tutorials ? (
          <div class="fc-setting">
            <span class="sc muted fc-small">tutorial</span>
            <div class="fc-choices fc-levels hj-lessons" role="group" aria-label="Tutorial">
              {LESSONS.map((l) => <button key={l.id} type="button" aria-pressed={l === lesson} onClick={() => set({ lesson: l.id })}>{l.name}{done.includes(l.id) && <span class="hj-taught" role="img" aria-label="done"> ✓</span>}</button>)}
            </div>
            <span class="fc-note">{lesson.note}</span>
          </div>
        ) : <div class="fc-setting">
          <span class="sc muted fc-small">level</span>
          <div class="fc-choices fc-levels" role="group" aria-label="Level">
            {LEVELS.map((l) => <button key={l.id} type="button" aria-pressed={l.id === level} onClick={() => set({ level: l.id })}>{l.name}</button>)}
          </div>
          <span class="fc-note">{LEVELS.find((l) => l.id === level)!.note}</span>
        </div>}
        <CopyRecords />
        <div class="hp-checks">
          <CheckRow label="Tutorials" on={tutorials} onChange={(on) => set({ tutorials: on, ...(on ? { editor: false } : {}) })} />
          <CheckRow label="Map editor" on={editor} onChange={(on) => set({ editor: on, ...(on ? { tutorials: false } : {}) })} />
        </div>
        {tutorials ? <button type="button" class="btn-ink btn-wide fc-start" onClick={() => onTeach(lesson)}>Start tutorial</button> : editor ? <button type="button" class="btn-ink btn-wide fc-start" onClick={onEdit}>Open the editor</button> : unfinished ? (
          <div class="result-actions fc-start">
            <button type="button" class="btn-ink btn-wide" onClick={() => onContinue(unfinished)}>Continue journey</button>
            <button type="button" class="btn-line" disabled={making} onClick={() => onStart()}>{making ? MAKING : 'New board'}</button>
          </div>
        ) : <button type="button" class="btn-ink btn-wide fc-start" disabled={making} onClick={() => onStart()}>{making ? MAKING : 'Start'}</button>}
      </div>}
    </div>
  );
}

/** The hardest maps, to pick from. */
function Challenges({ onTake, onCode }: { onTake: (map: Challenge) => void; /** Resolves to false if no map has that code. */ onCode: (code: string) => Promise<boolean> }) {
  const [progress] = useState(challengeProgress), beaten = CHALLENGES.filter((c) => progress[c.id].best !== undefined).length;
  return (
    <div class="fc-intro fade-in-late" role="tabpanel">
      <p class="hj-dare">The hardest maps in the land. Play them in any order. If one has you stumped, try another and come back later: each map keeps your path and your time.</p>
      <CodeButton onCode={onCode} />
      <div class="hj-challenges">
        {CHALLENGES.map((c) => {
          const { left, best } = progress[c.id], begun = !!left && (left.path.length > 1 || !!left.track?.steps);
          return (
            <button key={c.id} type="button" onClick={() => onTake(c)}>
              <ChallengeMap challenge={c} />
              <span class="hj-challenge">
                <b>{c.title}</b>
                <span>{c.note}</span>
                {(begun || best !== undefined) && <i>{[best !== undefined && `Best time ${clock(best)}`, begun && `Continue at ${clock(left.elapsedMs)}`].filter(Boolean).join(' · ')}</i>}
              </span>
              <span class={`hj-beaten${best !== undefined ? ' done' : ''}`} role="img" aria-label={best !== undefined ? 'beaten' : 'not beaten yet'}>{best !== undefined && '✓'}</span>
            </button>
          );
        })}
      </div>
      <span class="fc-note center">{beaten} of {CHALLENGES.length} beaten</span>
      <CopyRecords />
    </div>
  );
}
/** Opens a window to play any map of the game by the code that is shown below it. */
function CodeButton({ onCode }: { onCode: (code: string) => Promise<boolean> }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const close = () => dialog.current!.close();
  const [code, setCode] = useState(''), [problem, setProblem] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const [left] = useState(savedJourney), waiting = left && left.path.length > 1 ? boardName(left.journey.tiles) : null;
  const play = async (e: Event) => {
    e.preventDefault();
    if (busy) return;
    if (code.length < CODE_LENGTH) { setProblem(`A code has ${CODE_LENGTH} letters.`); return; }
    setBusy(true);
    try { if (!await onCode(code)) setProblem(`There is no map with the code ${code}.`); } catch { setProblem('The maps could not be loaded. Please try again.'); }
    setBusy(false);
  };
  return (
    <>
      <button type="button" class="btn-line" onClick={() => { setCode(''); setProblem(null); dialog.current!.showModal(); }}>Enter a map code</button>
      <dialog ref={dialog} class="hj-feedback" aria-label="Enter a map code" onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
        <form class="deco hj-code" onSubmit={play}>
          <h2>Enter a map code</h2>
          <span class="fc-note center">Every map has a code of five letters, shown below it.</span>
          <input type="text" aria-label="Map code" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck={false} enterkeyhint="go" value={code}
            onInput={(e) => { const typed = e.currentTarget.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, CODE_LENGTH); e.currentTarget.value = typed; setCode(typed); setProblem(null); }} />
          <span class="fc-note center hj-code-note" role="status">{problem ?? (waiting && code !== waiting ? `Your unfinished map ${waiting} will be given up.` : '')}</span>
          <div class="hj-pair">
            <button type="submit" class="btn-ink" disabled={busy}>Play</button>
            <button type="button" class="btn-line" onClick={close}>Cancel</button>
          </div>
        </form>
      </dialog>
    </>
  );
}
const clock = (ms: number) => `${Math.floor(ms / 60_000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;

/** A small picture of a map. */
function ChallengeMap({ challenge }: { challenge: Challenge }) {
  const [journey] = useState(() => challengeJourney(challenge));
  return <span class="hj-small" aria-hidden="true"><Board journey={journey} path={[]} /></span>;
}

/** A tutorial. Nothing about it is recorded except that it was finished. */
function LessonRound({ lesson, onTeach, onExit }: { lesson: Lesson; onTeach: (lesson: Lesson) => void; onExit: () => void }) {
  const [journey] = useState(() => lessonJourney(lesson));
  return <Round test lesson={lesson} onTeach={onTeach} saved={{ journey, path: [journey.solution[0]], elapsedMs: 0 }} making={false} onExit={onExit} onAgain={() => onTeach(lesson)} />;
}

/** Copies the games played since the last time, to send them on. A second tap copies the same ones again. */
function CopyRecords() {
  const [records] = useState(newRecords);
  const [copied, setCopied] = useState<'copied' | 'failed' | null>(null);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(recordsText(records));
      markCopied(records);
      setCopied('copied');
    } catch { setCopied('failed'); }
  };
  const games = `${records.length} ${records.length === 1 ? 'game' : 'games'}`;
  return (
    <button type="button" class="btn-line hj-copy" disabled={!records.length} onClick={copy}>
      {copied === 'failed' ? "Can't copy" : copied ? `Copied ${games}` : records.length ? `Copy play records (${games})` : 'No new play records'}
    </button>
  );
}

/** How long the button says that a mark was noted. */
const NOTED_MS = 1500;

/** Everything he can tell about a map, in a window over the screen. None of it changes the game. */
function FeedbackButton({ feedback: { rating, note }, over, onTell, onMark, onOpen, onClose }: {
  feedback: Feedback; /** The game has ended, so he can't be stuck. */ over?: boolean;
  onTell: (part: Feedback) => void; onMark: (kind: Mark['kind']) => void; onOpen?: () => void; onClose?: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const close = () => dialog.current!.close();
  const [noted, setNoted] = useState(0);
  useEffect(() => {
    if (!noted) return;
    const later = setTimeout(() => setNoted(0), NOTED_MS);
    return () => clearTimeout(later);
  }, [noted]);
  const mark = (kind: Mark['kind']) => { onMark(kind); setNoted(Date.now()); close(); };
  return (
    <>
      <button type="button" class="btn-line" onClick={() => { onOpen?.(); dialog.current!.showModal(); }}>{noted ? 'Noted' : 'Feedback'}</button>
      <dialog ref={dialog} class="hj-feedback" aria-label="Feedback" onClose={onClose} onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
        <div class="deco">
          <h2>Feedback</h2>
          <div class="hj-pair">
            {!over && <button type="button" class="btn-ink" onClick={() => mark('stuck')}>I'm stuck</button>}
            <button type="button" class="btn-ink" onClick={() => mark('wow')}>Wow!</button>
          </div>
          <span class="sc muted fc-small">rating</span>
          <div class="hj-pair">
            {RATINGS.map((r) => (
              <button key={r} type="button" class="btn-line" aria-pressed={r === rating} onClick={() => onTell({ rating: r === rating ? undefined : r })}>{r}</button>
            ))}
          </div>
          <label>
            <span class="sc muted fc-small">notes on this map</span>
            <textarea rows={3} value={note ?? ''} onInput={(e) => onTell({ note: e.currentTarget.value || undefined })} />
          </label>
          <button type="button" class="btn-line" onClick={close}>Done</button>
        </div>
      </dialog>
    </>
  );
}

/** The main button after a map, with a window to pick the level of the next one. */
function NextMap({ played, making, onPick, onOptions }: { /** The level of the map just played. */ played?: Level; making: boolean; onPick: (level: Level) => void; onOptions: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const close = () => dialog.current!.close();
  return (
    <>
      <button type="button" class="btn-ink btn-wide" disabled={making} onClick={() => dialog.current!.showModal()}>{making ? MAKING : 'Play another map'}</button>
      <dialog ref={dialog} class="hj-feedback hj-next" aria-label="Play another map" onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
        <div class="deco">
          <h2>Play another map</h2>
          <div class="fc-choices fc-levels" role="group" aria-label="Level">
            {LEVELS.map((l) => (
              <button key={l.id} type="button" class={l.id === played ? 'played' : undefined} aria-label={l.id === played ? `${l.name}, just played` : undefined} onClick={() => { close(); onPick(l.id); }}>{l.name}</button>
            ))}
          </div>
          <div class="hj-pair">
            <button type="button" class="btn-line" onClick={onOptions}>Options</button>
            <button type="button" class="btn-line" onClick={close}>Cancel</button>
          </div>
        </div>
      </dialog>
    </>
  );
}

/** After "I'm stuck", asks what he noticed. It stands below the board, so that he can look at the map while he writes. */
function StuckNote({ why, onWrite, onDone }: { why?: string; onWrite: (why: string) => void; onDone: () => void }) {
  const box = useRef<HTMLDivElement>(null), field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { field.current!.focus({ preventScroll: true }); box.current!.scrollIntoView({ block: 'nearest' }); }, []);
  return (
    <div ref={box} class="deco hj-stuck" role="group" aria-label="I'm stuck" onKeyDown={(e) => { if (e.key === 'Escape') onDone(); }}>
      <label>
        <span><b>I'm stuck.</b> What did you notice?</span>
        <textarea ref={field} rows={2} value={why ?? ''} onInput={(e) => onWrite(e.currentTarget.value)} />
      </label>
      <button type="button" class="btn-ink" onClick={onDone}>Done</button>
    </div>
  );
}

/** The sound of stepping onto a tile. */
function stepSound(tile: Tile) {
  if (tile === 'ham') sfx.crunch();
  else if (isFoe(tile)) sfx.defeat(tile);
  else if (tile === 'rock') sfx.chop();
  else if (tile === 'monster') sfx.growl();
  else if (tile === 'lock') sfx.clink('corner');
  else if (tile !== 'plain') sfx.pop();
}

/** How long an item takes to fly to the pack. */
const FLIGHT_MS = 200;
const isItem = (tile: Tile): tile is Exclude<Item, 'axe'> => (ITEMS as string[]).includes(tile);

/** A copy of an item on its way from the board to its slot in the pack. */
function Flight({ item, at, onLand }: { item: Item; at: number; onLand: () => void }) {
  const ref = useRef<HTMLSpanElement>(null);
  const land = useRef(onLand);
  land.current = onLand;
  useLayoutEffect(() => {
    const el = ref.current!, from = document.querySelector(`[data-cell="${at}"]`)?.getBoundingClientRect();
    const slot = document.querySelector<HTMLElement>(`[data-slot="${item}"]`), to = slot?.getBoundingClientRect();
    if (!from || !slot || !to || matchMedia('(prefers-reduced-motion: reduce)').matches) { land.current(); return; }
    el.style.fontSize = getComputedStyle(slot).fontSize;
    const { width, height } = el.getBoundingClientRect();
    const over = (box: DOMRect, scale: number) => `translate(${box.x + (box.width - width * scale) / 2}px, ${box.y + (box.height - height * scale) / 2}px) scale(${scale})`;
    const flight = el.animate([{ transform: over(from, 1.25) }, { transform: over(to, 1) }], { duration: FLIGHT_MS, easing: 'cubic-bezier(.5, 0, .25, 1)', fill: 'both' });
    flight.onfinish = () => land.current();
    return () => { flight.onfinish = null; flight.cancel(); };
  }, []);
  return <span ref={ref} class="hj-flight" aria-hidden="true"><Picture tile={item} monster="" /></span>;
}

/** One weapon after another rings when a new map opens. */
const PING_WAIT_MS = 400, PING_EVERY_MS = 500, PING_MS = 1100;
/** Then the axe in his pack, louder. */
const RING_AFTER_MS = 900, RING_MS = 1900;
const PINGED: Tile[] = ['sword', 'candle', 'garlic'];

/** How long he takes for each tile when the finger is ahead of him. */
const WALK_MS = 55;

/** So many moves from home, tapping the castle no longer takes him back to the start. */
const HOME_STRETCH = 5;

const WEAPON_ITEMS: Tile[] = ['sword', 'candle', 'garlic'];

type Phase = 'play' | 'home' | 'shown';

/** For so many moves a caption stays when there is no new one. */
const TIP_MOVES = 2;

/** One board. A `test` of a map from the editor isn't saved or counted, and exits to the editor. The same goes for a tutorial, which exits to the intro. */
function Round({ saved, making, test = false, challenge, lesson, onTeach, onExit: exit, onAgain, onOptions, onMenu, onEdit }: { saved: SavedJourney; making: boolean; test?: boolean; /** A map from the list of the hardest, which keeps its own progress and gives no help. */ challenge?: Challenge; lesson?: Lesson; /** Opens another tutorial. */ onTeach?: (lesson: Lesson) => void; /** Gets the path he took. */ onExit: (path: number[]) => void; /** The same map, or a new one of this level. */ onAgain: (level?: Level) => void; /** Opens the intro. */ onOptions?: () => void; /** Leaves the game. */ onMenu?: () => void; onEdit?: () => void }) {
  const { day, openDailyStats } = useApp();
  const { journey } = saved;
  const { tiles, solution, axe, fences } = journey;
  const digs = tiles.includes('shovel'), locks = tiles.includes('key');
  /** Whether coming home is a real win, with fireworks. */
  const celebrated = !test && !lesson;
  const name = useMemo(() => boardName(tiles), [tiles]);
  const [path, setPath] = useState(saved.path);
  useEffect(() => { if (!test && !challenge) prepareJourney(savedOptions().level); }, []);
  const [phase, setPhase] = useState<Phase>('play');
  /** What he says about the tile just tapped. */
  const [said, setSaid] = useState<{ at: number; text: string } | null>(null);
  /** Show solution ends the board, so it takes a second tap. */
  const [giveUp, setGiveUp] = useState(false);
  const [startedAt, setStartedAt] = useState(() => Date.now() - saved.elapsedMs);
  const [endedAt, setEndedAt] = useState<number>();
  const track = useRef(trackOf(saved));
  const [feedback, setFeedback] = useState<Feedback>({ rating: track.current.rating, marks: track.current.marks, note: track.current.note });
  /** The clues he asked for on this map. They stay on the board. */
  const [clues, setClues] = useState<Clue[]>(track.current.clues ?? []);
  const shownClues = useMemo(() => clues.map((c) => clueTiles(journey, c.kind)), [clues]);
  /** A clue can't be taken back, so it takes a second tap. */
  const [asking, setAsking] = useState(false);
  /** When the feedback window was opened. The clock waits until it is closed. */
  const [pausedAt, setPausedAt] = useState<number>();
  const paused = useRef<number | undefined>(undefined);
  const pause = () => { if (phase === 'play' && paused.current === undefined) setPausedAt((paused.current = Date.now())); };
  const resume = () => {
    if (paused.current === undefined) return;
    const gone = Date.now() - paused.current;
    paused.current = undefined;
    setPausedAt(undefined);
    setStartedAt((t) => t + gone);
  };
  /** He has marked that he is stuck and is writing down why. Until then he stays where he is. */
  const [stuck, setStuck] = useState(false);
  const explaining = useRef(false);
  /** Wiping the record takes a second tap too. */
  const [wipe, setWipe] = useState(false);

  const keep = (board: SavedJourney | null) => { if (challenge) saveChallenge(challenge.id, board); else saveJourney(board); };
  // The clock stops while the board is left or the app is in the background.
  const live = useRef({ path, startedAt, playing: true });
  live.current = { path, startedAt, playing: phase === 'play' };
  const save = () => {
    const l = live.current;
    if (l.playing && !test) keep({ journey, path: l.path, elapsedMs: (paused.current ?? Date.now()) - l.startedAt, track: track.current });
  };
  useEffect(save, [path]);
  useEffect(() => {
    let away: number | null = null;
    const onVisibility = () => {
      if (document.hidden) { save(); away = Date.now(); }
      else if (away !== null) {
        const gone = Date.now() - away;
        away = null;
        if (paused.current === undefined) setStartedAt((t) => t + gone);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => { document.removeEventListener('visibilitychange', onVisibility); if (!document.hidden) save(); };
  }, []);

  const onExit = () => exit(live.current.path);

  const knight = useMemo(() => walk(tiles, path, axe), [path]);
  const at = path[path.length - 1];
  const next = useMemo(() => new Set(neighbors(at).filter((i) => tryStep(tiles, path, i, axe, fences, knight) === 'ok')), [path]);
  const left = movesLeft(tiles, path, axe);
  /** With lasting weapons he picks his own fights. An unfinished board from 1.4 has a fixed order instead. */
  const weapons = weaponsOn(tiles), free = weapons !== null;
  /** Whether he hunts the zombie, the ghost and the vampire. An unfinished board from before 1.4 has plain monsters. */
  const hunting = free || tiles.some(isFoe);
  /** Every monster on the map, and the kinds there are. */
  const hunted = tiles.filter(isFoe), foes = FOES.filter((f) => tiles.includes(f));
  useEffect(() => { const later = setTimeout(() => { sfx.prepareDefeats(foes); if (celebrated) sfx.prepareFanfare(); }, 300); return () => clearTimeout(later); }, []);
  /** The words rising from him after a fight. */
  const [cheer, setCheer] = useState<{ id: number; at: number; text: string } | null>(null);

  /** The item flying to the pack, or the last one that landed. */
  const [flight, setFlight] = useState<{ id: number; item: Item; at: number; landed: boolean } | null>(null);

  /** The path drawn by dragging him, which he follows tile by tile. */
  const plan = useRef<number[] | null>(null);
  const [drawn, setDrawn] = useState(0);
  const finger = useRef<(Point & { id: number }) | null>(null);
  const walkedAt = useRef(0);

  const [pings, setPings] = useState<number[]>([]);
  const [ringing, setRinging] = useState(false);
  /** A tutorial begins when its window is closed. */
  const [begun, setBegun] = useState(!lesson);
  useEffect(() => {
    if ((test && !lesson) || !begun || saved.path.length > 1 || saved.elapsedMs) return;
    const weapons = PINGED.map((w) => tiles.indexOf(w)).filter((i) => i >= 0);
    const timers = weapons.flatMap((i, n) => {
      const at = PING_WAIT_MS + n * PING_EVERY_MS;
      return [
        setTimeout(() => { if (live.current.playing && !live.current.path.includes(i)) { sfx.chime(); setPings((all) => [...all, i]); } }, at),
        setTimeout(() => setPings((all) => all.filter((p) => p !== i)), at + PING_MS),
      ];
    });
    if (axe) {
      const at = PING_WAIT_MS + (weapons.length - 1) * PING_EVERY_MS + RING_AFTER_MS;
      timers.push(
        setTimeout(() => { if (live.current.playing && !live.current.path.some((i) => tiles[i] === 'rock')) { sfx.dong(); setRinging(true); } }, at),
        setTimeout(() => setRinging(false), at + RING_MS),
      );
    }
    return () => timers.forEach(clearTimeout);
  }, [begun]);

  /** The caption of a tutorial, and those read before. */
  const [tip, setTip] = useState<Tip | null>(null);
  const seen = useRef(new Set<string>()), tipAge = useRef(0);
  // This comes before the effect that walks along a drawn path, so that he stops for a new caption.
  useEffect(() => {
    if (!lesson || !begun || phase !== 'play') return;
    const found = tipFor(lesson, sceneOf(journey, path, knight), seen.current);
    if (found) {
      seen.current.add(found.id);
      tipAge.current = 0;
      plan.current = null;
      finger.current = null;
      setTip(found);
    } else if (++tipAge.current >= TIP_MOVES || tip?.id === 'stuck' || tip?.id === 'refused') setTip(null);
  }, [path, begun]);
  /** How much each tile matters now, so that a caption covers what doesn't. */
  const worth = useMemo(() => tiles.map((t, i) => (next.has(i) && t !== 'rock' ? 100 : i === at ? 60 : t === 'rock' ? 0 : path.includes(i) ? 4 : 15)), [path]);

  const go = (p: number[]) => {
    setFlight(null);
    if (p.length < path.length) setCheer(null);
    track.current = moved(track.current, path, p, Date.now() - startedAt);
    setPath(p);
    setSaid(null);
    setGiveUp(false);
    setWipe(false);
    setAsking(false);
  };

  const tap = (i: number) => {
    if (phase !== 'play') return;
    plan.current = null;
    // The castle takes him back to the start, but near the end it only waits for his last move.
    const castle = isRoundTrip(tiles) && tiles[i] === 'castle';
    // A church he can walk over again takes him there, and otherwise back to when he last stood on it.
    const visited = (castle && left <= HOME_STRETCH) || (tiles[i] === 'church' && next.has(i)) ? -1 : castle ? path.indexOf(i) : path.lastIndexOf(i);
    if (visited >= 0) {
      if (visited < path.length - 1) go(path.slice(0, visited + 1));
      return;
    }
    const step = tryStep(tiles, path, i, axe, fences, knight);
    if (step === null) return;
    if (step !== 'ok' && lesson) { tipAge.current = 0; setTip(refusal(step, tiles[i], i)); return; }
    if (step !== 'ok') { setSaid({ at: i, text: LINES[step] }); return; }
    advance(i);
  };

  /** One legal step onto a tile. */
  const advance = (i: number) => {
    go([...path, i]);
    const tile = tiles[i];
    if (isItem(tile)) setFlight({ id: Date.now(), item: tile, at: i, landed: false });
    if (isFoe(tiles[i])) setCheer({ id: Date.now(), at: i, text: knight.beaten + 1 === hunted.length ? 'Evil vanquished' : 'Level up' });
    if (tiles[i] !== 'castle') { stepSound(tiles[i]); return; }
    const now = Date.now();
    if (!celebrated) sfx.cleared();
    setEndedAt(now);
    setPhase('home');
    if (lesson) finishLesson(lesson.id);
    if (!test) saveJourneyRun({ day, endedAt: now, durationMs: now - startedAt, energy: usesEnergy(tiles) });
    end('home', now, [...path, i]);
  };

  /** Where the finger is, in tiles from the top left of the board. */
  const pointOf = (e: PointerEvent): Point => {
    const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
    return { x: ((e.clientX - box.left) / box.width) * SIZE, y: ((e.clientY - box.top) / box.height) * SIZE };
  };
  const grab = (e: PointerEvent) => {
    if (e.button !== 0 || finger.current) return;
    const p = pointOf(e), way = plan.current ?? path;
    if (Math.floor(p.y) * SIZE + Math.floor(p.x) !== way[way.length - 1]) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    finger.current = { ...p, id: e.pointerId };
    plan.current = way;
  };
  const draw = (e: PointerEvent) => {
    const from = finger.current;
    if (from?.id !== e.pointerId || !plan.current) return;
    const to = pointOf(e), way = drag({ tiles, axe, fences }, plan.current, from, to);
    finger.current = { ...to, id: e.pointerId };
    if (way === plan.current) return;
    plan.current = way;
    setDrawn((n) => n + 1);
  };
  const release = (e: PointerEvent) => { if (finger.current?.id === e.pointerId) finger.current = null; };
  useEffect(() => {
    const way = plan.current;
    if (!way || phase !== 'play') return;
    const back = path.some((i, n) => way[n] !== i);
    if (!back && way.length === path.length) { if (!finger.current) plan.current = null; return; }
    const later = setTimeout(() => {
      walkedAt.current = Date.now();
      if (back) go(path.slice(0, -1)); else advance(way[path.length]);
    }, Math.max(0, walkedAt.current + WALK_MS - Date.now()));
    return () => clearTimeout(later);
  }, [path, drawn, phase]);

  const end = (how: PlayRecord['end'], now: number, last: number[]) => {
    live.current.playing = false;
    if (test) return;
    record(journey, info.version!, how, track.current, last, now - startedAt, now);
    keep(null);
    if (challenge && how === 'home') finishChallenge(challenge.id, now - startedAt);
  };

  const tell = (part: Feedback) => {
    const all = { ...feedback, ...part };
    setFeedback(all);
    track.current = { ...track.current, ...all };
    if (endedAt) amend(endedAt, all); else save();
  };
  const mark = (kind: Mark['kind']) => {
    tell({ marks: [...(feedback.marks ?? []), { kind, ms: (endedAt ?? paused.current ?? Date.now()) - startedAt, path }] });
    if (kind === 'stuck') { plan.current = null; explaining.current = true; setStuck(true); }
  };
  /** Puts his words with the moment he marked last. */
  const explain = (why: string) => tell({ marks: feedback.marks!.map((m, i, all) => (i === all.length - 1 ? { ...m, why: why || undefined } : m)) });
  /** The clock goes on once the window is closed, or once he has written what he noticed. */
  const feedbackClosed = () => { if (!explaining.current) resume(); };
  const explained = () => { explaining.current = false; setStuck(false); resume(); };

  const nextClue = CLUES[clues.length];
  const askClue = () => {
    if (!asking) { setAsking(true); setGiveUp(false); setWipe(false); return; }
    const all = [...clues, { kind: nextClue, ms: Date.now() - startedAt, path }];
    sfx.chime();
    setAsking(false);
    setClues(all);
    track.current = { ...track.current, clues: all };
    save();
  };

  /** For when real life got in the way: back on the castle with nothing recorded for this map yet. */
  const reset = () => {
    if (!wipe) { setWipe(true); setGiveUp(false); setAsking(false); return; }
    plan.current = null;
    const now = Date.now();
    const { rating, note } = feedback;
    // He has seen the clues, so they count from the start.
    const known = clues.length ? { clues: clues.map((c) => ({ ...c, ms: 0, path: path.slice(0, 1) })) } : {};
    track.current = { ...newTrack(track.current.resets + 1), rating, note, ...known };
    setFeedback({ rating, note });
    live.current.startedAt = now;
    setStartedAt(now);
    setFlight(null);
    setCheer(null);
    setSaid(null);
    setWipe(false);
    setPath(path.slice(0, 1));
    if (!test) keep({ journey, path: path.slice(0, 1), elapsedMs: 0, track: track.current });
  };

  const showSolution = () => {
    if (!giveUp) { setGiveUp(true); setWipe(false); setAsking(false); return; }
    plan.current = null;
    const now = Date.now();
    end('solution', now, path);
    setEndedAt(now);
    setSaid(null);
    setPhase('shown');
  };

  if (lesson && phase !== 'play') {
    const following = LESSONS[LESSONS.indexOf(lesson) + 1];
    return (
      <div class="screen activity heros-journey">
        <ActivityHeader title={lesson.title} onExit={onExit} />
        <div class="result fade-in">
          <span class="sc big-label" role="status">{phase === 'home' ? 'well done' : 'the way home'}</span>
          <span class="muted" style={{ fontSize: '17px' }}>{phase !== 'home' ? 'This was the only path to the castle' : following ? 'Like every map, this one had only one way home' : 'Now you know everything there is to know'}</span>
          <Board journey={journey} path={phase === 'home' ? path : solution} />
          <div class="result-actions">
            {following && <button type="button" class="btn-ink btn-wide" onClick={() => onTeach!(following)}>Next: {following.title}</button>}
            <div class="result-pair hj-tools">
              <button type="button" class="btn-line" onClick={() => onAgain()}>Play again</button>
              <button type="button" class="btn-line" onClick={onExit}>{following ? 'Back' : 'Choose a map'}</button>
            </div>
          </div>
        </div>
      </div>
    );
  }
  if (phase !== 'play') {
    const seconds = Math.floor((endedAt! - startedAt) / 1000);
    const home = phase === 'home';
    return (
      <div class="screen activity heros-journey">
        <ActivityHeader title={info.title} onExit={onExit} startedAt={home && !test ? undefined : startedAt} stopped={endedAt} />
        <div class="result fade-in">
          <span class="sc big-label" role="status">{home ? (challenge ? 'challenge beaten' : 'journey complete') : 'the way home'}</span>
          {home && <span class="pts">{seconds >= 60 && `${Math.floor(seconds / 60)} min `}{seconds % 60} s</span>}
          {(test || !home) && <span class="muted" style={{ fontSize: '17px' }}>{test ? 'A test of your map' : 'This was the only path to the castle'}</span>}
          {home && celebrated ? <Victory time={clock(endedAt! - startedAt)}><Board journey={journey} path={path} /></Victory> : <Board journey={journey} path={home ? path : solution} />}
          {!test && <MapName name={name} title={challenge?.title ?? journey.title} level={journey.level} />}
          <div class="result-actions">
            {test ? <>
              <button type="button" class="btn-ink btn-wide" onClick={onExit}>Back to the editor</button>
              <button type="button" class="btn-line" onClick={() => onAgain()}>Test again</button>
            </> : <>
              {challenge ? <button type="button" class="btn-ink btn-wide" onClick={onExit}>Play another map</button> : <NextMap played={journey.level} making={making} onPick={onAgain} onOptions={onOptions!} />}
              <div class="result-pair hj-tools">
                {free && onEdit && <button type="button" class="btn-line" onClick={onEdit}>Edit map</button>}
                <button type="button" class="btn-line" onClick={() => openDailyStats('heros-journey')}>Stats</button>
                <button type="button" class="btn-line" onClick={onMenu}>Menu</button>
              </div>
              <FeedbackButton feedback={feedback} over onTell={tell} onMark={mark} />
            </>}
          </div>
        </div>
      </div>
    );
  }

  const line = said?.text ?? (next.size === 0 ? "I'm stuck! Let's go back a little." : null);
  return (
    <div class="screen activity heros-journey">
      <ActivityHeader title={lesson?.title ?? info.title} onExit={() => { save(); onExit(); }} startedAt={lesson ? undefined : startedAt} stopped={pausedAt} />
      {lesson && <LessonWindow lesson={lesson} onStart={() => setBegun(true)} />}
      <div class="fc-body">
        {!hunting ? <Status tiles={tiles} knight={knight} flight={flight} axe={axe} digs={digs} locks={locks} ringing={ringing} />
          : knight.beaten === hunted.length ? <GoHome left={isRoundTrip(tiles) ? left - 1 : left} peace={!foes.length} />
          : weapons ? <Hunt weapons={weapons} foes={foes} hunted={hunted} beaten={path.map((i) => tiles[i]).filter(isFoe)} pack={knight.pack} />
          : <Target beaten={knight.beaten} />}
        <div class="hj-stage" inert={stuck}>
          <div class="hj-drag" onPointerDown={grab} onPointerMove={draw} onPointerUp={release} onPointerCancel={release}>
            <Board journey={journey} path={path} clues={shownClues} shine pings={pings} next={next} refused={said?.at} cheer={cheer} onTap={tap} />
          </div>
          {tip && <LessonTip tip={tip} worth={worth} />}
          {lesson && <span class="visually-hidden" aria-live="polite">{tip?.text}</span>}
        </div>
        {!test && <MapName name={name} title={challenge?.title ?? journey.title} level={journey.level} />}
        {stuck && <StuckNote why={feedback.marks?.[feedback.marks.length - 1]?.why} onWrite={explain} onDone={explained} />}
        {hunting && <Status tiles={tiles} knight={knight} flight={flight} axe={axe} digs={digs} locks={locks} peace={!foes.length && !tiles.some((t) => WEAPON_ITEMS.includes(t))} ringing={ringing} />}
        {flight && !flight.landed && <Flight key={flight.id} item={flight.item} at={flight.at} onLand={() => setFlight((f) => f && { ...f, landed: true })} />}
        {/* While he hunts he doesn't speak. His lines may come back as captions over the board. */}
        {!hunting && (
          <div class="hj-talk" aria-live="polite">
            <span class="hj-portrait"><KnightFigure /></span>
            {line
              ? <span class="hj-say">{line}</span>
              : <span class="fc-note">{left} {left === 1 ? 'tile' : 'tiles'} left. Tap his path to go back.</span>}
          </div>
        )}
        {!stuck && <>
          <div class="result-pair hj-tools">
            <button type="button" class="btn-line" disabled={path.length === 1} onClick={() => { plan.current = null; go(path.slice(0, 1)); }}>Start over</button>
            {challenge && <button type="button" class="btn-line" onClick={reset}>{wipe ? 'Tap again' : 'Reset data'}</button>}
            {!test && !challenge && <button type="button" class="btn-line" disabled={!nextClue} onClick={askClue}>{asking ? 'Tap again' : !nextClue ? 'No more clues' : clues.length ? 'Second clue' : 'Clue'}</button>}
            {test ? <button type="button" class="btn-line" onClick={onExit}>{lesson ? 'End tutorial' : 'End test'}</button>
              : challenge ? <FeedbackButton feedback={feedback} onTell={tell} onMark={mark} onOpen={pause} onClose={feedbackClosed} />
              : <button type="button" class="btn-line" onClick={showSolution}>{giveUp ? 'Tap again' : 'Show solution'}</button>}
          </div>
          {!test && !challenge && (
            <div class="result-pair hj-tools">
              {free && onEdit && <button type="button" class="btn-line" onClick={onEdit}>Edit map</button>}
              <button type="button" class="btn-line" onClick={reset}>{wipe ? 'Tap again' : 'Reset data'}</button>
              <FeedbackButton feedback={feedback} onTell={tell} onMark={mark} onOpen={pause} onClose={feedbackClosed} />
            </div>
          )}
        </>}
      </div>
    </div>
  );
}

/** Under the board, to have something to call it by. */
function MapName({ name, level, title }: { name: string | null; level?: Level; title?: string }) {
  const kind = [LEVELS.find((l) => l.id === level)?.name, title].filter(Boolean).join(' · ');
  return name && <span class="fc-note center hj-name">{kind && `${kind} · `}Map {name}</span>;
}

/** Every foe with what it takes to defeat it. */
function Hunt({ weapons, foes, hunted, beaten, pack }: { weapons: Weapons; foes: Foe[]; /** Every one on the map. */ hunted: Foe[]; beaten: Foe[]; pack: Knight['pack'] }) {
  return (
    <div class="deco hj-hunt" aria-live="polite">
      {foes.map((foe) => {
        const many = hunted.filter((f) => f === foe).length, fallen = beaten.filter((f) => f === foe).length, done = fallen === many;
        const needs = weapons[foe].map((w) => `${NAMES[w]}${pack[w] ? ' (found)' : ''}`).join(', ');
        return (
          <span key={foe} class={done ? 'done' : ''} role="img" aria-label={`${FOE_INFO[foe].name}: ${done ? 'defeated' : `needs ${needs}`}${many > 1 ? `, ${fallen} of ${many} defeated` : ''}`}>
            <span class="hj-prey">{done ? <Gravestone /> : <Picture tile={foe} monster="" />}{many > 1 && <i class="hj-many">{fallen}/{many}</i>}</span>
            <span class="hj-needs">
              {done ? '✓' : weapons[foe].map((w) => <span key={w} class={pack[w] ? 'has' : ''}><Picture tile={w} monster="" /></span>)}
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
function GoHome({ left, peace }: { left: number; /** There was none on this map. */ peace?: boolean }) {
  return (
    <div class="deco hj-target" aria-live="polite">
      <span class="hj-foe is-home"><Picture tile="castle" monster="" /></span>
      <span class="hj-aim">
        <span class="sc muted fc-small">{peace ? 'no monsters here' : 'evil vanquished'}</span>
        <b>{peace ? 'Find the way home' : 'Time to go home'}</b>
        <span class="fc-note">{left ? `${left} ${left === 1 ? 'tile' : 'tiles'} left to explore` : 'One last step'}</span>
      </span>
    </div>
  );
}

function Status({ tiles, knight, flight, axe, digs, locks, peace, ringing }: { tiles: Tile[]; /** No monsters, so no weapons. */ peace?: boolean; axe?: boolean; /** There are holes, so he needs room for a shovel. */ digs: boolean; /** The same for a key. */ locks: boolean; /** The axe calls for attention. */ ringing: boolean; knight: Knight; flight: { item: Item; landed: boolean } | null }) {
  const { energy, pack, weapons } = knight;
  const useful: Item[] = [...(axe ? ['axe' as const] : []), ...(digs ? ['shovel' as const] : []), ...(locks ? ['key' as const] : []), ...(peace ? [] : weapons ? Object.values(weapons).flat().filter((w) => tiles.some((t) => t === w)) : ['sword' as const, 'shield' as const])];
  const items = ITEMS.filter((i) => useful.includes(i));
  const slot = (item: Item): ComponentChildren => (
    <span key={item} data-slot={item} class={`hj-slot is-${item}${item === 'axe' && ringing ? ' ring' : ''}${flight?.item !== item ? (pack[item] ? ' has' : '') : flight.landed ? ' has landed' : ''}`} role="img" aria-label={`${NAMES[item]}: ${pack[item] ? 'carried' : 'none'}`}>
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
