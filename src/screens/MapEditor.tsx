import { useEffect, useRef, useState } from 'preact/hooks';
import { Board, NAMES, Picture } from '../components/JourneyBoard';
import { Clump } from '../components/Forest';
import { KnightFigure } from '../components/Knight';
import { SIZE, isFoe, type Journey, type Tile } from '../logic/journey';
import { PALETTE, blankMap, change, isSingle, line, mapText, modern, paint, saveDraft, savedDraft, undo, type Draft } from '../logic/journeyEditor';
import { checkMap, type MapCheck } from '../logic/journeySolver';
import { prepareJourney, takeJourney } from '../logic/journeyMaps';
import { ActivityHeader } from './Activity';

/**
 * Paint a map for Hero's Journey, or change a generated one, look for its solutions and try it out.
 * The last map is kept on the device, and every change can be undone, even swapping it for another map.
 */
export function MapEditor({ open, onExit, onTest }: { /** Starts from this board instead of the last map. */ open?: Tile[]; onExit: () => void; onTest: (journey: Journey) => void }) {
  const [draft, setDraft] = useState(() => (open ? change(savedDraft(), modern(open)) : savedDraft()));
  const { tiles, past } = draft;
  const [brush, setBrush] = useState<Tile>('rock');
  /** What Solution found. Any change to the map makes it out of date. */
  const [check, setCheck] = useState<MapCheck | null>(null);
  /** Which of the solutions found is drawn on the map. */
  const [shown, setShown] = useState<number | null>(null);
  const [copied, setCopied] = useState<'copied' | 'failed' | null>(null);
  const [making, setMaking] = useState(false);

  const start = tiles.indexOf('start'), castle = tiles.indexOf('castle');
  const complete = start >= 0 && castle >= 0;

  useEffect(prepareJourney, []);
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
    const base = before.current;
    setDraft((d) => change(base ?? d, cells.reduce((map, i) => paint(map, i, brush), d.tiles)));
  };
  const cellAt = (e: PointerEvent) => {
    const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const col = Math.floor(((e.clientX - box.left) / box.width) * SIZE), row = Math.floor(((e.clientY - box.top) / box.height) * SIZE);
    return row >= 0 && row < SIZE && col >= 0 && col < SIZE ? row * SIZE + col : null;
  };
  const down = (e: PointerEvent) => {
    const i = cellAt(e);
    if (i === null || e.button !== 0) return;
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
    try { await navigator.clipboard.writeText(mapText(tiles)); setCopied('copied'); } catch { setCopied('failed'); }
  };

  const generate = async () => {
    setMaking(true);
    const journey = await takeJourney();
    setDraft((d) => change(d, journey.tiles));
    setMaking(false);
  };

  const ways = check?.ways.length ?? 0;
  const solve = () => {
    if (!check) {
      const found = checkMap(tiles);
      setCheck(found);
      setShown(found.ways.length ? 0 : null);
    } else setShown(shown === null ? 0 : shown + 1 < ways ? shown + 1 : null);
  };
  const solveLabel = !check || !ways || shown === null ? 'Solution' : shown + 1 < ways ? 'Other solution' : 'Hide solution';
  const verdict = !complete ? `Place the ${start < 0 ? 'hero' : 'castle'} to test the map.`
    : !check ? '\u00a0'
    : ways > 1 ? 'More than one solution.'
    : ways ? (check.sure ? 'Exactly one solution.' : 'At least one solution. Too open to look for others.')
    : check.sure ? 'No solution.' : 'No solution found, but the map is too open to try everything.';

  return (
    <div class="screen activity heros-journey">
      <ActivityHeader title="Map editor" onExit={onExit} />
      <div class="fc-body">
        <div class="hj-edit" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={up}>
          <Board journey={{ tiles }} path={shown !== null ? check!.ways[shown] : start >= 0 ? [start] : []} onTap={(i) => put([i])} />
        </div>
        <span class={`fc-note center hj-verdict${ways === 1 && check?.sure ? ' good' : ''}`} role="status">{verdict}</span>
        <div class="hj-palette" role="radiogroup" aria-label="Tile to paint">
          {PALETTE.map((tile) => (
            <button key={tile} type="button" role="radio" aria-checked={tile === brush} aria-label={tile === 'start' ? 'hero' : NAMES[tile]} class={`is-${isFoe(tile) ? 'monster' : tile}`} onClick={() => setBrush(tile)}>
              {tile === 'start' ? <KnightFigure /> : tile === 'rock' ? <Clump /> : tile === 'plain' ? null : <Picture tile={tile} monster="" />}
            </button>
          ))}
        </div>
        <button type="button" class="btn-ink btn-wide" disabled={!complete} onClick={() => onTest({ tiles, solution: [] })}>Test the map</button>
        <div class="result-pair hj-tools">
          <button type="button" class="btn-line" disabled={!past.length} onClick={() => setDraft(undo)}>Undo</button>
          <button type="button" class="btn-line" onClick={() => setDraft((d) => change(d, blankMap()))}>Clear</button>
          <button type="button" class="btn-line" disabled={making} onClick={generate}>Generate</button>
        </div>
        <div class="result-pair hj-tools">
          <button type="button" class="btn-line" onClick={copy}>{copied === 'copied' ? 'Copied' : copied ? "Can't copy" : 'Copy map'}</button>
          <button type="button" class="btn-line" disabled={!complete} onClick={solve}>{solveLabel}</button>
        </div>
      </div>
    </div>
  );
}
