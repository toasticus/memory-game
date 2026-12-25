import { useEffect, useRef, useState } from 'preact/hooks';
import { Board, NAMES, Picture } from '../components/JourneyBoard';
import { FencePicture } from '../components/Fences';
import { Clump } from '../components/Forest';
import { SIZE, isFoe, type Journey, type Tile } from '../logic/journey';
import { PALETTE, blankMap, change, isSingle, line, modern, nearestEdge, paint, planText, saveDraft, savedDraft, toggleFence, undo, type Brush, type Draft } from '../logic/journeyEditor';
import { checkAxeMap, checkMap, type MapCheck } from '../logic/journeySolver';
import { prepareJourney, takeJourney } from '../logic/journeyMaps';
import { ActivityHeader } from './Activity';

/**
 * Paint a map for Hero's Journey, or change a generated one, look for its solutions and try it out.
 * The last map is kept on the device, and every change can be undone, even swapping it for another map.
 */
export function MapEditor({ open, trail, onExit, onTest }: { /** Starts from this board instead of the last map. */ open?: Pick<Journey, 'tiles' | 'fences' | 'axe'>; /** The path he took in the test that just ended. */ trail?: number[]; onExit: () => void; onTest: (journey: Journey) => void }) {
  const [draft, setDraft] = useState(() => (open ? change(savedDraft(), { tiles: modern(open.tiles), fences: open.fences ?? [], axe: open.axe ?? false }) : savedDraft()));
  const { tiles, fences, axe, past } = draft;
  const [brush, setBrush] = useState<Brush>('rock');
  /** What Solution found. Any change to the map makes it out of date. */
  const [check, setCheck] = useState<(MapCheck & { without?: boolean }) | null>(null);
  /** Which of the solutions found is drawn on the map. */
  const [shown, setShown] = useState<number | null>(null);
  /** His path stays over the map while it is changed, to see where it went wrong. */
  const [walked, setWalked] = useState(trail && trail.length > 1 ? trail : null);
  const [copied, setCopied] = useState<'copied' | 'failed' | null>(null);
  const [making, setMaking] = useState(false);

  const complete = tiles.includes('castle');

  useEffect(() => prepareJourney(axe ? 'very-hard' : 'hard'), [axe]);
  useEffect(() => {
    saveDraft(draft);
    setCheck(null);
    setShown(null);
    setCopied(null);
  }, [draft]);

  /** The last tile painted in the drag under way. */
  const last = useRef<number | null>(null);
  /** The map before that drag, which is one change to undo. */
  const before = useRef<Draft | null>(null);
  const put = (cells: number[]) => {
    if (brush === 'fence') return;
    const base = before.current;
    setDraft((d) => change(base ?? d, { tiles: cells.reduce((map, i) => paint(map, i, brush), d.tiles) }));
  };
  /** Where a tap is, in tiles from the top left of the board. */
  const spotOf = (e: PointerEvent) => {
    const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
    return [((e.clientX - box.left) / box.width) * SIZE, ((e.clientY - box.top) / box.height) * SIZE] as const;
  };
  const cellAt = (e: PointerEvent) => {
    const [col, row] = spotOf(e).map(Math.floor);
    return row >= 0 && row < SIZE && col >= 0 && col < SIZE ? row * SIZE + col : null;
  };
  const down = (e: PointerEvent) => {
    const i = cellAt(e);
    if (i === null || e.button !== 0) return;
    if (brush === 'fence') { setDraft((d) => change(d, { fences: toggleFence(d.fences, nearestEdge(...spotOf(e))) })); return; }
    before.current = draft;
    put([i]);
    last.current = i;
  };
  const move = (e: PointerEvent) => {
    // Dragging something there is one of would wipe out everything on its way.
    if (last.current === null || isSingle(brush)) return;
    if (!e.buttons) { up(); return; }
    const i = cellAt(e);
    if (i === null || i === last.current) return;
    put(line(last.current, i));
    last.current = i;
  };
  const up = () => { last.current = before.current = null; };

  const copy = async () => {
    try { await navigator.clipboard.writeText(planText(draft)); setCopied('copied'); } catch { setCopied('failed'); }
  };

  const generate = async () => {
    setMaking(true);
    const journey = await takeJourney(axe ? 'very-hard' : 'hard', false, axe);
    setWalked(null);
    setDraft((d) => change(d, { tiles: journey.tiles, fences: journey.fences ?? [] }));
    setMaking(false);
  };

  const ways = check?.ways.length ?? 0;
  const solve = () => {
    if (!check) {
      const found = axe ? checkAxeMap(tiles, fences) : checkMap(tiles, fences);
      setCheck(found);
      setShown(found.ways.length ? 0 : null);
    } else setShown(shown === null ? 0 : shown + 1 < ways ? shown + 1 : null);
  };
  const solveLabel = !check || !ways || shown === null ? 'Solution' : shown + 1 < ways ? 'Other solution' : 'Hide solution';
  const verdict = !complete ? 'Place the castle to test the map.'
    : !check ? '\u00a0'
    : check.without ? (ways ? 'He can use the axe, but also get home without it.' : 'No way home with the axe, only without it.')
    : ways > 1 ? 'More than one solution.'
    : ways ? (check.sure ? 'Exactly one solution.' : 'At least one solution. Too open to look for others.')
    : check.sure ? 'No solution.' : 'No solution found, but the map is too open to try everything.';

  return (
    <div class="screen activity heros-journey">
      <ActivityHeader title="Map editor" onExit={onExit} />
      <div class="fc-body">
        <div class="hj-edit" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={up}>
          <Board journey={{ tiles, fences }} path={shown !== null ? check!.ways[shown] : walked ?? []} traced={shown === null} onTap={(i) => put([i])} />
        </div>
        <span class={`fc-note center hj-verdict${ways === 1 && check?.sure && !check.without ? ' good' : ''}`} role="status">{verdict}</span>
        <div class="hj-palette" role="radiogroup" aria-label="What to paint">
          {PALETTE.map((tile) => (
            <button key={tile} type="button" role="radio" aria-checked={tile === brush} aria-label={tile === 'fence' ? 'fence' : NAMES[tile]} class={`is-${tile !== 'fence' && isFoe(tile) ? 'monster' : tile}`} onClick={() => setBrush(tile)}>
              {tile === 'rock' ? <Clump /> : tile === 'fence' ? <FencePicture /> : tile === 'plain' ? null : <Picture tile={tile} monster="" />}
            </button>
          ))}
        </div>
        <button type="button" class="btn-line hj-axe" aria-pressed={axe} onClick={() => setDraft((d) => change(d, { axe: !d.axe }))}><Picture tile="axe" monster="" />Axe: {axe ? 'on' : 'off'}</button>
        <button type="button" class="btn-ink btn-wide" disabled={!complete} onClick={() => onTest({ tiles, solution: [], ...(fences.length ? { fences } : {}), ...(axe ? { axe } : {}) })}>Test the map</button>
        <div class="result-pair hj-tools">
          <button type="button" class="btn-line" disabled={!past.length} onClick={() => setDraft(undo)}>Undo</button>
          <button type="button" class="btn-line" onClick={() => { setWalked(null); setDraft((d) => change(d, { tiles: blankMap(), fences: [] })); }}>Clear</button>
          <button type="button" class="btn-line" disabled={making} onClick={generate}>Generate</button>
        </div>
        <div class="result-pair hj-tools">
          <button type="button" class="btn-line" onClick={copy}>{copied === 'copied' ? 'Copied' : copied ? "Can't copy" : 'Copy map'}</button>
          <button type="button" class="btn-line" disabled={!complete} onClick={solve}>{solveLabel}</button>
          {walked && <button type="button" class="btn-line" onClick={() => setWalked(null)}>Hide path</button>}
        </div>
      </div>
    </div>
  );
}
