import { useEffect, useRef, useState } from 'preact/hooks';
import { Board, NAMES, Picture } from '../components/JourneyBoard';
import { KnightFigure } from '../components/Knight';
import { MONSTERS, SIZE, isFoe, type Journey, type Tile } from '../logic/journey';
import { PALETTE, blankMap, isSingle, line, mapText, paint, saveMap, savedMap } from '../logic/journeyEditor';
import { checkMap, type MapCheck } from '../logic/journeyMaps';
import { ActivityHeader } from './Activity';

/** Paint a map for Hero's Journey, see how many solutions it has, and try it out. The last map is kept on the device. */
export function MapEditor({ onExit, onTest }: { onExit: () => void; onTest: (journey: Journey) => void }) {
  const [tiles, setTiles] = useState(savedMap);
  const [brush, setBrush] = useState<Tile>('rock');
  const [check, setCheck] = useState<MapCheck | null>(null);
  /** Which of the solutions found is drawn on the map. */
  const [shown, setShown] = useState<number | null>(null);
  /** Clearing can't be undone, so it takes a second tap. */
  const [clearing, setClearing] = useState(false);
  const [copied, setCopied] = useState<'copied' | 'failed' | null>(null);

  const start = tiles.indexOf('start'), castle = tiles.indexOf('castle');
  const complete = start >= 0 && castle >= 0;

  useEffect(() => {
    saveMap(tiles);
    setCheck(null);
    setShown(null);
    setClearing(false);
    setCopied(null);
    if (!complete) return;
    const wait = setTimeout(() => setCheck(checkMap(tiles)), 250);
    return () => clearTimeout(wait);
  }, [tiles]);

  /** The last tile painted in the drag under way. */
  const last = useRef<number | null>(null);
  const put = (cells: number[]) => setTiles((t) => cells.reduce((map, i) => paint(map, i, brush), t));
  const cellAt = (e: PointerEvent) => {
    const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const col = Math.floor(((e.clientX - box.left) / box.width) * SIZE), row = Math.floor(((e.clientY - box.top) / box.height) * SIZE);
    return row >= 0 && row < SIZE && col >= 0 && col < SIZE ? row * SIZE + col : null;
  };
  const down = (e: PointerEvent) => {
    const i = cellAt(e);
    if (i === null || e.button !== 0) return;
    put([i]);
    last.current = i;
  };
  const move = (e: PointerEvent) => {
    // Dragging something there is one of would wipe out everything on its way.
    if (last.current === null || isSingle(brush)) return;
    if (!e.buttons) { last.current = null; return; }
    const i = cellAt(e);
    if (i === null || i === last.current) return;
    put(line(last.current, i));
    last.current = i;
  };
  const up = () => { last.current = null; };

  const copy = async () => {
    try { await navigator.clipboard.writeText(mapText(tiles)); setCopied('copied'); } catch { setCopied('failed'); }
  };

  const ways = check?.ways.length ?? 0;
  const verdict = !complete ? `Place the ${start < 0 ? 'hero' : 'castle'} to test the map.`
    : !check ? 'Counting solutions…'
    : ways > 1 ? 'More than one solution.'
    : ways ? (check.sure ? 'Exactly one solution.' : 'At least one solution. Too open to look for others.')
    : check.sure ? 'No solution yet.' : 'No solution found yet. Too open to try everything.';
  const nextShown = shown === null ? 0 : shown + 1 < ways ? shown + 1 : null;

  return (
    <div class="screen activity heros-journey">
      <ActivityHeader title="Map editor" onExit={onExit} />
      <div class="fc-body">
        <div class="hj-edit" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={up}>
          <Board journey={{ tiles, monster: MONSTERS[0] }} path={shown !== null ? check!.ways[shown] : start >= 0 ? [start] : []} onTap={(i) => put([i])} />
        </div>
        <span class={`fc-note center hj-verdict${ways === 1 && check?.sure ? ' good' : ''}`} role="status">{verdict}</span>
        <div class="hj-palette" role="radiogroup" aria-label="Tile to paint">
          {PALETTE.map((tile) => (
            <button key={tile} type="button" role="radio" aria-checked={tile === brush} aria-label={tile === 'start' ? 'hero' : NAMES[tile]} class={`is-${isFoe(tile) ? 'monster' : tile}`} onClick={() => setBrush(tile)}>
              {tile === 'start' ? <KnightFigure /> : tile === 'plain' || tile === 'rock' ? null : <Picture tile={tile} monster="" />}
            </button>
          ))}
        </div>
        <button type="button" class="btn-ink btn-wide" disabled={!complete} onClick={() => onTest({ tiles, solution: [], monster: MONSTERS[0] })}>Test the map</button>
        <div class="result-pair hj-tools">
          <button type="button" class="btn-line" onClick={() => { if (clearing) setTiles(blankMap()); else setClearing(true); }}>{clearing ? 'Tap again' : 'Clear'}</button>
          <button type="button" class="btn-line" onClick={copy}>{copied === 'copied' ? 'Copied' : copied ? "Can't copy" : 'Copy map'}</button>
          <button type="button" class="btn-line" disabled={!ways} onClick={() => setShown(nextShown)}>{nextShown === null ? 'Hide' : nextShown ? 'Other one' : 'Solution'}</button>
        </div>
      </div>
    </div>
  );
}
