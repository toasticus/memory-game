import { useEffect, useRef, useState } from 'preact/hooks';
import { ACTIVITIES, useApp } from '../store/app';
import { ActivityHeader } from './Activity';
import { Result } from './Result';
import { Diamond, nextFrame, play, wait } from './FoodChain';
import {
  ANIMALS, DEFAULT_LEVEL, KINGDOM_LEVELS, LION, SCENERY, SIZE,
  answerCount, showsKind, colOf, kingdomPoints, makeKingdom, nearMiss, remaining, rowOf,
  type Animal, type Direction, type KingdomGame,
} from '../logic/kingdom';
import * as sfx from '../logic/sfx';

/**
 * Animal Kingdom 1.11: a panel below the board shows every phase of the round, with a frame around the current one.
 * 1.10: the level sets how long groups stay in view and the time to answer, in place of the selectors,
 * and a Practice checkbox keeps animals in view. Expert has four groups of four. The lion's path runs over hidden
 * tiles, and each new piece of it appears while the lion covers it.
 * 1.9: close groups appear within a section of the board, set by the level. Very Hard is called Expert,
 * and has four groups of three.
 * 1.8: on Very Hard, animals appear faster and the lion moves faster and stays a shorter time after a meal.
 * 1.6: scored, with levels named like the other games. A lion answer one square off gets an arrow and half the points.
 * 1.5: the far group always comes second, and each question opens with its animal's sound.
 * 1.4: two groups appear in loose clusters and one spread out, and no animal is boxed in by others.
 * 1.3: the lion's path is drawn as it walks and stays up, and each question's answers have a color.
 * 1.2: answers show one at a time, each with its own sound, and the lion question follows by itself.
 * 1.1: a timer bar shows how long a full group stays in view, and each question can have a time limit.
 * 1.0: three groups of animals appear one tile at a time and hide, then a lion walks over the board
 * and eats one of each. First find what is left of one kind, then the squares where the lion ate.
 */

const info = ACTIVITIES.find((a) => a.id === 'animal-kingdom')!;
const OPTIONS_KEY = 'animalKingdom.options';

/** With practice on nothing hides, so the round is unscored and isn't saved. */
interface Options { level: number; practice: boolean }
const DEFAULTS: Options = { level: DEFAULT_LEVEL, practice: false };

function savedOptions(): Options {
  try {
    const saved = JSON.parse(localStorage.getItem(OPTIONS_KEY) ?? '{}');
    // Before 1.9 the level was saved as its group size, 3 to 6.
    const level = saved.level ?? saved.groupSize - 3;
    return KINGDOM_LEVELS[level] ? { ...DEFAULTS, level } : DEFAULTS;
  } catch { return DEFAULTS; }
}
/** Practice is picked anew each time. */
function saveOptions({ level }: Options) {
  try { localStorage.setItem(OPTIONS_KEY, JSON.stringify({ level })); } catch { /* private mode */ }
}

/** Pauses, in ms: before the first tile, between tiles, and after a group hides. */
const START_MS = 900, TILE_MS = 900, GROUP_GAP_MS = 900;
/** The lion: time per square (it glides for GLIDE of it), and how long a meal takes. */
const STEP_MS = 330, GLIDE = 0.9, CHEW_MS = 700;
/** How long it stays after a meal before moving on, and the pause between its leaving the board and the first question. */
const FED_MS = 750, LION_GONE_MS = 1000;
/** Expert places animals and moves the lion a third faster, and cuts a third off its stay after a meal. */
const FAST_LEVEL = 3, FASTER = 4 / 3, SHORTER = 2 / 3;
/** Lets the last pick show before the answers. */
const LAST_PICK_MS = 450;
/** Answers: time per answer shown, the pause before the lion question, and before the end screen. */
const REVEAL_MS = 900, NEXT_QUESTION_MS = 2000, END_MS = 1500;

const newGame = (options: Options) => ({ options, board: makeKingdom(options.level), startedAt: Date.now() });

export function AnimalKingdom({ onExit }: { onExit: () => void }) {
  const [game, setGame] = useState<ReturnType<typeof newGame> | null>(null);
  if (!game) {
    return <Intro onExit={onExit} onStart={(o) => { sfx.unlockAudio(); saveOptions(o); setGame(newGame(o)); }} />;
  }
  return <Round key={game.startedAt} {...game} onExit={onExit} onAgain={() => setGame(newGame(game.options))} />;
}

const Emoji = ({ e }: { e: string }) => <span class="fc-emoji">{e}</span>;
const NUMBER_WORDS: Record<number, string> = { 3: 'three', 4: 'four' };
const color = (a: Animal | 'lion') => ({ background: `var(--a-${a})` });

function Intro({ onStart, onExit }: { onStart: (o: Options) => void; onExit: () => void }) {
  const [o, setO] = useState(savedOptions);
  const { groups, groupSize, hideMs, answerMs } = KINGDOM_LEVELS[o.level];
  const set = (part: Partial<Options>) => setO((prev) => ({ ...prev, ...part }));
  return (
    <div class="screen activity animal-kingdom">
      <ActivityHeader title={info.title} onExit={onExit} />
      <div class="fc-intro fade-in-late">
        <div class="deco fc-rules">
          <h2>How to play</h2>
          <p>{capital(NUMBER_WORDS[groups])} groups of animals appear, one tile at a time. {o.practice ? 'They stay in view.' : `Each group hides ${hideMs / 1000} seconds after it is complete.`}</p>
          <div class="ak-prey" aria-hidden="true">
            {(Object.keys(ANIMALS) as Animal[]).map((a) => <span key={a} style={color(a)}><Emoji e={ANIMALS[a].emoji} /></span>)}
          </div>
          <p>Then a lion {LION} prowls the board and eats one animal of each kind.</p>
          <p>First, find what is left of one kind. Then find the {NUMBER_WORDS[groups]} squares where the lion ate; one square off earns half.</p>
        </div>
        <div class="fc-setting">
          <span class="sc muted fc-small">level</span>
          <div class="fc-choices fc-levels" role="group" aria-label="Level">
            {KINGDOM_LEVELS.map((l, k) => (
              <button key={l.name} type="button" aria-pressed={o.level === k} onClick={() => set({ level: k })}>{l.name}</button>
            ))}
          </div>
          <span class="fc-note">{groups} groups of {groupSize} animals · {answerCount(o.level)} answers to find<br />{answerMs === null ? 'No time limit to answer' : `${answerMs / 1000} s to answer each question`}</span>
        </div>
        <label class="fc-setting fc-check">
          <input type="checkbox" checked={o.practice} onChange={(e) => set({ practice: (e.target as HTMLInputElement).checked })} />
          <span><b>Practice</b><span class="fc-note">Never hide animals. No points, and the round isn't saved.</span></span>
        </label>
        <button type="button" class="btn-ink btn-wide fc-start" onClick={() => onStart(o)}>Start</button>
      </div>
    </div>
  );
}

type Question = 'animals' | 'lion';
/** Each question ('find', 'meals') is followed by its answers appearing one at a time ('found', 'fed'). */
type Phase = 'groups' | 'lion' | 'find' | 'found' | 'meals' | 'fed' | 'end';

function Round({ options, board, startedAt, onExit, onAgain }: {
  options: Options; board: KingdomGame; startedAt: number; onExit: () => void; onAgain: () => void;
}) {
  const app = useApp();
  const { level, practice } = options;
  /** There are as many kinds, and so meals, as groups. */
  const { groups: kinds, groupSize, hideMs, answerMs } = KINGDOM_LEVELS[level];
  const fast = level === FAST_LEVEL;
  const tileMs = fast ? TILE_MS / FASTER : TILE_MS, stepMs = fast ? STEP_MS / FASTER : STEP_MS;
  const glideMs = stepMs * GLIDE;
  const fedMs = fast ? FED_MS * SHORTER : FED_MS;
  const [phase, setPhase] = useState<Phase>('groups');
  /** The group on show and how many of its tiles are down. */
  const [group, setGroup] = useState(0);
  const [placed, setPlaced] = useState(0);
  const [shown, setShown] = useState<Set<number>>(new Set());
  const [hidden, setHidden] = useState<Set<number>>(new Set());
  const [eaten, setEaten] = useState<Set<number>>(new Set());
  const [lion, setLion] = useState<{ row: number; col: number; visible: boolean } | null>(null);
  /** How much of the lion's walk is drawn, in squares, plus one once it has left; it stays up for the rest of the game. */
  const [walked, setWalked] = useState(0);
  const [picks, setPicks] = useState<number[]>([]);
  const [found, setFound] = useState<number[]>([]);
  /** Squares whose answer is up, for the question being answered. */
  const [revealed, setRevealed] = useState<Set<number>>(new Set());
  /** A full group is in view and its time is running. */
  const [waiting, setWaiting] = useState(false);
  const [endedAt, setEndedAt] = useState<number>();
  const lionRef = useRef<HTMLDivElement>(null);
  const alive = useRef(true);

  const asked = ANIMALS[board.asked];
  const answers = remaining(board);
  const animalAt = new Map(board.groups.flatMap((g) => g.cells.map((i) => [i, g.animal] as const)));

  useEffect(() => {
    alive.current = true;
    void show();
    return () => { alive.current = false; };
  }, []);

  /** The part to watch: the groups appear and hide, then the lion walks. Stops if the player leaves. */
  const show = async () => {
    sfx.prepareCalls(board.groups.map((g) => g.animal));
    const pause = async (ms: number) => { await wait(ms); return alive.current; };
    if (!await pause(START_MS)) return;
    for (const [k, g] of board.groups.entries()) {
      setGroup(k);
      for (const [n, cell] of g.cells.entries()) {
        if (n && !await pause(tileMs)) return;
        setPlaced(n + 1);
        setShown((s) => new Set([...s, cell]));
        sfx.call(g.animal);
      }
      setWaiting(!practice);
      if (!await pause(hideMs)) return;
      setWaiting(false);
      if (!practice) setHidden((h) => new Set([...h, ...g.cells]));
      if (!await pause(GROUP_GAP_MS)) return;
      setPlaced(0);
    }

    setPhase('lion');
    const { path, meals } = board;
    const start = outside(path[0]), exit = outside(path[path.length - 1]);
    /** One move. Halfway, the lion covers all of the line from the square it left to the next, so that is when it is drawn. */
    const moveLion = async (to: NonNullable<typeof lion>, drawn: number) => {
      setLion(to);
      if (!await pause(glideMs / 2)) return false;
      setWalked(drawn);
      return pause(stepMs - glideMs / 2);
    };
    setLion({ ...start, visible: false });
    await nextFrame();
    if (!await pause(700)) return;
    for (const [step, cell] of path.entries()) {
      if (!await moveLion({ row: rowOf(cell), col: colOf(cell), visible: true }, step + 1)) return;
      if (!meals.includes(cell)) continue;
      sfx.growl();
      // The tile empties under the lion, so nothing shows what it was.
      setEaten((e) => new Set([...e, cell]));
      void play(lionRef.current, SHAKE, { duration: CHEW_MS, easing: 'ease-in-out' });
      if (!await pause(CHEW_MS + fedMs)) return;
    }
    if (!await moveLion({ ...exit, visible: false }, path.length + 1)) return;
    setLion(null);
    if (!await pause(LION_GONE_MS)) return;
    setPhase('find');
    sfx.call(board.asked);
  };

  const need = phase === 'find' ? answers.length : kinds;
  const asking = phase === 'find' || phase === 'meals';
  const full = picks.length >= need;

  /** Whether a square answers the current question: an animal tile, or for the lion's meals a square that looks empty. */
  const canPick = (i: number) => {
    if (!asking || full || board.scenery.has(i)) return false;
    const isTile = animalAt.has(i) && !eaten.has(i);
    return phase === 'find' ? isTile : !isTile;
  };

  const tap = (i: number) => {
    if (!canPick(i)) return;
    const next = picks.includes(i) ? picks.filter((x) => x !== i) : [...picks, i];
    setPicks(next);
    sfx.pop();
    if (next.length < need) return;
    void wait(LAST_PICK_MS).then(() => { if (alive.current) judge(next); });
  };

  /** What these answers come to. `all` is every answer to the lion question, when only some are showing. */
  const tally = (animals: number[], meals: number[], all = meals) => ({
    animalsRight: animals.filter((i) => answers.includes(i)).length,
    mealsRight: meals.filter((i) => board.meals.includes(i)).length,
    mealsNear: meals.filter((i) => nearMiss(i, board.meals, all)).length,
  });

  /** Ends the current question with these picks. After a timeout there may be too few; the missing ones are mistakes. */
  const judge = (given: number[]) => {
    const key = phase === 'find' ? answers : board.meals;
    if (phase === 'find') {
      setFound(given);
      setPhase('found');
      void reveal(given, key).then((done) => {
        if (!done) return;
        void wait(NEXT_QUESTION_MS).then(() => {
          if (!alive.current) return;
          setPicks([]);
          setRevealed(new Set());
          setPhase('meals');
          sfx.growl();
        });
      });
      return;
    }
    const now = Date.now();
    setEndedAt(now);
    setPhase('fed');
    if (!practice) {
      const kingdom = {
        level, total: answerCount(level), hideMs, answerMs, askedSpread: board.groups.find((g) => g.animal === board.asked)!.spread, ...tally(found, given),
      };
      app.addRound({
        activity: 'animal-kingdom', day: app.day, startedAt, durationMs: now - startedAt, input: 'typing',
        points: kingdomPoints(kingdom), answers: [], kingdom,
      });
    }
    void reveal(given, key).then((done) => {
      if (done) void wait(END_MS).then(() => { if (alive.current) setPhase('end'); });
    });
  };

  /**
   * Shows the answers one at a time, each with its own sound: first the picks in the order they were made, then the
   * missed ones. A miss sounds only if no pick was made for it, since a wrong pick has already sounded for its own.
   * Resolves to false if the player left.
   */
  const reveal = async (given: number[], key: number[]) => {
    const missed = key.filter((i) => !given.includes(i));
    const unmade = key.length - given.length;
    const steps: { cells: number[]; sound: (() => void) | null }[] = [
      ...given.map((i) => ({ cells: [i], sound: key.includes(i) ? sfx.cleared : sfx.mistake })),
      ...missed.slice(0, unmade).map((i) => ({ cells: [i], sound: sfx.mistake })),
    ];
    if (missed.length > unmade) steps.push({ cells: missed.slice(unmade), sound: null });
    for (const [n, { cells, sound }] of steps.entries()) {
      if (n) await wait(REVEAL_MS);
      if (!alive.current) return false;
      sound?.();
      setRevealed((r) => new Set([...r, ...cells]));
    }
    return true;
  };

  const foundRight = found.filter((i) => answers.includes(i) && (phase !== 'found' || revealed.has(i))).length;
  const allShown = [...answers, ...found].every((i) => revealed.has(i));
  const { mealsRight, mealsNear } = tally([], phase === 'end' ? picks : picks.filter((i) => revealed.has(i)), picks);

  /** What stands on a square now. */
  const tileAt = (i: number) => {
    const where = `Row ${rowOf(i) + 1}, column ${colOf(i) + 1}`;
    const rock = board.scenery.get(i);
    if (rock) return { label: `${where}: ${rock}`, tile: <span class="ak-tile scenery"><Emoji e={SCENERY[rock]} /></span> };
    const animal = animalAt.get(i);
    const picked = picks.includes(i);
    const face = (a: Animal, cls = '') => <span key={`face${cls}`} class={`ak-tile face ${cls}`} style={color(a)}><Emoji e={ANIMALS[a].emoji} /></span>;
    /** Marks are colored by question: one color for the animals, another for the lion's meals. */
    const badge = (of: Question, right: boolean) => <span class={`ak-badge of-${of}`}><Mark right={right} /></span>;

    /** An answer to the first question, or a pick for it, as what it really is. */
    const marked = (cell: number) => {
      const wasPicked = found.includes(cell), right = answers.includes(cell);
      return {
        label: `${where}: ${ANIMALS[animal!].one}${wasPicked ? (right ? ', right' : ', wrong pick') : ', missed'}`,
        tile: <>{face(animal!, `turned of-animals ${right ? (wasPicked ? 'right' : 'missed') : 'wrong'}`)}{wasPicked && badge('animals', right)}</>,
      };
    };

    if (phase === 'end' || (phase === 'fed' && revealed.has(i))) {
      const meal = board.meals.includes(i);
      if (meal) {
        return {
          label: `${where}: ${ANIMALS[animal!].one}, eaten, ${picked ? 'found' : 'missed'}`,
          tile: <><span class={`ak-tile face ak-meal turned of-lion ${picked ? 'right' : 'missed'}`} style={color(animal!)}><Emoji e={LION} /></span>{picked && badge('lion', true)}</>,
        };
      }
      if (picked) {
        const way = nearMiss(i, board.meals, picks);
        return way
          ? { label: `${where}: empty, one square off, the lion ate ${WAY_WORDS[way]}`, tile: <span class="ak-tile picked of-lion"><Arrow way={way} /></span> }
          : { label: `${where}: empty, wrong pick`, tile: <><span class="ak-tile picked of-lion" />{badge('lion', false)}</> };
      }
      if (phase === 'end' && (found.includes(i) || answers.includes(i))) return marked(i);
      return animal ? { label: `${where}: ${ANIMALS[animal].one}`, tile: face(animal, hidden.has(i) ? 'turned' : '') } : { label: `${where}: empty`, tile: null };
    }
    if (!animal || !shown.has(i) || eaten.has(i)) {
      return { label: `${where}: empty${picked ? ', picked' : ''}`, tile: picked ? <span class="ak-tile picked" /> : null };
    }
    const name = ANIMALS[animal].one;
    // The first question's answers stay up: the wrong picks as what they really were, and the ones missed.
    if ((phase === 'found' && revealed.has(i)) || phase === 'meals' || phase === 'fed') {
      const wasPicked = found.includes(i), right = answers.includes(i);
      if (wasPicked || right) {
        return phase === 'found' ? marked(i) : { label: `${where}: ${name}`, tile: face(animal) };
      }
    }
    if (hidden.has(i)) {
      return {
        label: `${where}: hidden animal${picked ? ', picked' : ''}`,
        tile: <><span class={`ak-tile${picked ? ' picked' : ''}`}><Diamond /></span>{phase === 'groups' && <span class="fc-flash" aria-hidden="true" />}</>,
      };
    }
    return { label: `${where}: ${name}${picked ? ', picked' : ''}`, tile: <>{face(animal, 'pop')}{picked && <span class="ak-tile picked" style={{ background: 'transparent' }} />}</> };
  };

  const order = board.groups.map((g) => g.animal);
  /** The entry of the phase panel the game has reached: a group, then the lion, then each question. */
  const stage = phase === 'groups' ? group : kinds + (phase === 'lion' ? 0 : phase === 'find' || phase === 'found' ? 1 : 2);

  const cells = (
    <div class="hp-stage">
      <div class="ak-board">
        {walked > 0 && <Path path={board.path} walked={walked} />}
        {Array.from({ length: SIZE * SIZE }, (_, i) => {
          const { label, tile } = tileAt(i);
          return (
            <div key={i} data-cell={i} class="ak-cell">
              {asking
                ? <>{tile}<button type="button" aria-label={label} aria-pressed={picks.includes(i)} disabled={!canPick(i)} onClick={() => tap(i)} /></>
                : <span role="img" aria-label={label}>{tile}</span>}
            </div>
          );
        })}
        {lion && (
          <div class="ak-lion" aria-hidden="true" style={{ left: `${(lion.col * 100) / SIZE}%`, top: `${(lion.row * 100) / SIZE}%`, opacity: lion.visible ? 1 : 0, '--glide': `${Math.round(glideMs)}ms`, '--fade-delay': lion.visible ? '0ms' : `${Math.round(glideMs * 0.6)}ms` } as any}>
            <span ref={lionRef}><Emoji e={LION} /></span>
          </div>
        )}
      </div>
    </div>
  );

  if (phase === 'end') {
    return (
      <div class="screen activity animal-kingdom">
        <ActivityHeader title={info.title} onExit={onExit} startedAt={startedAt} stopped={endedAt} />
        <Result activity="animal-kingdom" points={kingdomPoints({ level, animalsRight: foundRight, mealsRight, mealsNear })} answers={[]}
          onAgain={onAgain} onMenu={onExit} practice={practice}
          summary={`${foundRight + mealsRight} of ${answerCount(level)} right · ${KINGDOM_LEVELS[level].name.toLowerCase()}`}>
          <p class="ak-tally">
            <span class="of-animals">{capital(asked.many)} {foundRight} of {answers.length}</span>
            <span class="of-lion">Lion's meals {mealsRight} of {kinds}{mealsNear ? ` + ${mealsNear} close` : ''}</span>
          </p>
          {cells}
          <Phases animals={order} shown={order.map(() => true)} />
          <div class="ak-key">
            <span><i><Mark right /></i>right</span>
            <span><i><Mark right={false} /></i>wrong</span>
            {mealsNear > 0 && <span><i class="of-lion"><Arrow way="right" /></i>close</span>}
            <span><i class="ak-dash" />missed</span>
            <span><i><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M1 12H24" stroke="var(--a-path)" stroke-width="4" stroke-dasharray="1 6.5" stroke-linecap="round" /></svg></i>path</span>
          </div>
        </Result>
      </div>
    );
  }

  const current = board.groups[group].animal;
  const wrong = found.filter((i) => !answers.includes(i)).map((i) => animalAt.get(i)!);
  return (
    <div class="screen activity animal-kingdom">
      <ActivityHeader title={info.title} onExit={onExit} startedAt={startedAt} stopped={endedAt} />
      <div class="fc-body">
        {phase === 'groups' && (placed
          ? <Ask animal={current} title={capital(ANIMALS[current].many)} note={`Group ${group + 1} of ${kinds}`} dots={[placed, groupSize]} />
          : <Ask title="Watch closely" note={`${kinds} groups of ${groupSize} animals`} />)}
        {phase === 'lion' && <Ask animal="lion" title="The lion is hunting" note="Watch where it stops to eat" />}
        {phase === 'find' && <Ask animal={board.asked} title={`Find the ${asked.many}`} note={`${need} are left on the board`} dots={[picks.length, need]} />}
        {phase === 'found' && <Ask animal={board.asked} title={`${foundRight} of ${answers.length} ${asked.many}`} note={allShown ? foundNote(wrong, answers.length - found.length) : '\u00a0'} />}
        {phase === 'meals' && <Ask animal="lion" title="Where did it eat?" note={`Tap ${kinds} empty squares`} dots={[picks.length, kinds]} />}
        {phase === 'fed' && <Ask animal="lion" title={`${mealsRight} of ${kinds} meals`} note={mealsNear ? `${mealsNear} more just one square off` : '\u00a0'} />}
        {/* The bar's place is always kept, so the board doesn't jump when it comes and goes. */}
        <div class="ak-timer">
          {waiting && <Countdown key={`group${group}`} ms={hideMs} label="until they hide" />}
          {asking && !full && answerMs !== null && <Countdown key={phase} ms={answerMs} label="to answer" onEnd={() => judge(picks)} />}
        </div>
        {cells}
        <Phases animals={order} shown={order.map((_, k) => showsKind(level, k, stage))} stage={stage} />
        <div class="feedback compact fc-fb">
          <span class="newfact">{phase === 'groups' ? 'Remember where each animal is' : asking ? `Tap a ${phase === 'find' ? 'tile' : 'square'} again to unselect it` : ''}</span>
        </div>
      </div>
    </div>
  );
}

/** Every phase of the round in order, with a frame around the current one. Kinds not shown are hidden like their tiles. */
function Phases({ animals, shown, stage }: { animals: Animal[]; shown: boolean[]; stage?: number }) {
  const count = animals.length + 3;
  const names = [...animals.map((a, k) => (shown[k] ? ANIMALS[a].many : `group ${k + 1}`)), 'the lion', 'animal question', 'lion question'];
  return (
    <div class="ak-phases" role="img" aria-label={stage === undefined ? `Phases: ${names.join(', ')}` : `Phase ${stage + 1} of ${count}: ${names[stage]}`} style={{ '--phases': count, '--stage': stage } as any}>
      {animals.map((a, k) => shown[k] ? <span key={k} style={color(a)}><Emoji e={ANIMALS[a].emoji} /></span> : <span key={k}><Diamond /></span>)}
      <span style={color('lion')}><Emoji e={LION} /></span>
      <span class="ak-query">?</span>
      <span><Emoji e="🍖" /></span>
      {stage !== undefined && <i class="ak-frame" />}
    </div>
  );
}

function Ask({ animal, title, note, dots }: { animal?: Animal | 'lion'; title: string; note: string; dots?: [number, number] }) {
  return (
    <div class="deco ak-ask">
      <span class="ak-big" style={animal && color(animal)} aria-hidden="true">
        {animal ? <Emoji e={animal === 'lion' ? LION : ANIMALS[animal].emoji} /> : <Diamond />}
      </span>
      <div aria-live="polite"><h2>{title}</h2><p>{note}</p></div>
      {dots && <span class={`ak-dots${dots[1] > 3 ? ' stacked' : ''}`} role="img" aria-label={`${dots[0]} of ${dots[1]}`}>{Array.from({ length: dots[1] }, (_, k) => <i key={k} class={k < dots[0] ? 'on' : ''} />)}</span>}
    </div>
  );
}

const capital = (s: string) => s[0].toUpperCase() + s.slice(1);

/** How often the bar moves, and how much of its end ticks. */
const FRAME_MS = 100, TICKING_MS = 2000;

/** Food Chain's timer bar. The last two seconds tick: a tick on each whole second and a quieter tock on each half. */
function Countdown({ ms, label, onEnd }: { ms: number; label: string; onEnd?: () => void }) {
  const [left, setLeft] = useState(ms);
  const end = useRef(onEnd);
  end.current = onEnd;
  useEffect(() => {
    const until = Date.now() + ms;
    let lastHalf = TICKING_MS / 500 + 1;
    const t = setInterval(() => {
      const now = Math.max(0, until - Date.now());
      setLeft(now);
      const half = Math.ceil(now / 500);
      if (now > 0 && half < lastHalf) {
        lastHalf = half;
        sfx.tick(half % 2 === 1);
      }
      if (now === 0) {
        clearInterval(t);
        end.current?.();
      }
    }, FRAME_MS);
    return () => clearInterval(t);
  }, []);
  return (
    <div class="meter fc-timer" role="img" aria-label={`${Math.ceil(left / 1000)} seconds ${label}`}>
      <div class="fc-countdown" style={{ width: `${(left / ms) * 100}%` }} />
    </div>
  );
}

/** What went wrong in the first question: what the wrong picks really were, or that time ran out. */
function foundNote(wrong: Animal[], unanswered: number): string {
  if (!wrong.length) return unanswered ? 'Time ran out' : 'You found them all';
  const kinds = [...new Set(wrong)].map((a) => {
    const n = wrong.filter((x) => x === a).length;
    return n > 1 ? `${n} ${ANIMALS[a].many}` : `${/^[aeiou]/.test(ANIMALS[a].one) ? 'an' : 'a'} ${ANIMALS[a].one}`;
  });
  return `You also picked ${kinds.join(' and ')}`;
}

const SHAKE: Keyframe[] = [0, -9, 8, -9, 8, -7, 6, -3, 0].map((deg, k) => ({
  transform: `translateX(${deg * 0.8}%) rotate(${deg}deg) scale(${k === 0 || k === 8 ? 1 : 1.12})`,
}));

/** The spot just off the board beside an edge square, where the lion comes from and goes to. */
function outside(cell: number): { row: number; col: number } {
  const row = rowOf(cell), col = colOf(cell);
  if (row === 0) return { row: -1, col };
  if (row === SIZE - 1) return { row: SIZE, col };
  return { row, col: col === 0 ? -1 : SIZE };
}

/** The lion's walk so far, with an arrow where it left. It runs over hidden tiles but under the ones showing. */
function Path({ path, walked }: { path: number[]; walked: number }) {
  const mid = ({ row, col }: { row: number; col: number }) => [col * 100 + 50, row * 100 + 50];
  const edge = (cell: number) => {
    const [x, y] = mid({ row: rowOf(cell), col: colOf(cell) }), [ox, oy] = mid(outside(cell));
    return [(x + ox) / 2, (y + oy) / 2];
  };
  const last = path[path.length - 1];
  const whole = walked > path.length;
  const points = [edge(path[0]), ...path.slice(0, walked).map((i) => mid({ row: rowOf(i), col: colOf(i) })), ...(whole ? [edge(last)] : [])];
  const [[ax, ay], [bx, by]] = points.slice(-2);
  const angle = (Math.atan2(by - ay, bx - ax) * 180) / Math.PI;
  return (
    <svg class="ak-path" viewBox={`0 0 ${SIZE * 100} ${SIZE * 100}`} aria-hidden="true">
      <path d={`M${points.map((p) => p.join(' ')).join('L')}`} fill="none" stroke="var(--a-path)" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="1 13" />
      {whole && <path d="M-18 -13L0 0L-18 13" transform={`translate(${bx} ${by}) rotate(${angle}) translate(20 0)`} fill="none" stroke="var(--a-path)" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" />}
    </svg>
  );
}

const WAY_WORDS: Record<Direction, string> = { up: 'above', down: 'below', left: 'to the left', right: 'to the right' };
const WAY_TURN: Record<Direction, number> = { right: 0, down: 90, left: 180, up: 270 };

/** A near miss on the lion question: an arrow to the square where it ate. */
function Arrow({ way }: { way: Direction }) {
  return (
    <svg class="ak-arrow" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3.5 12H20M13 5L20 12L13 19" transform={`rotate(${WAY_TURN[way]} 12 12)`} fill="none" stroke="var(--mark)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />
    </svg>
  );
}

/** A check or a cross on a disc, in the color of the question it belongs to. */
function Mark({ right }: { right: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="11" fill="var(--mark)" stroke="#fff" stroke-width="1.5" />
      <path d={right ? 'M7 12.5L10.5 16L17 8.5' : 'M8 8L16 16M16 8L8 16'} fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" />
    </svg>
  );
}
