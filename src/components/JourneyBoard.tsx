import { useMemo } from 'preact/hooks';
import { FOOD, SIZE, isFoe, isRoundTrip, type Item, type Journey, type Tile } from '../logic/journey';
import { Fences } from './Fences';
import { Forest } from './Forest';
import { Axe, Candle, KnightFigure, Shovel, Stump } from './Knight';

const EMOJI: Partial<Record<Tile, string>> = {
  zombie: '🧟', ghost: '👻', vampire: '🧛', ham: '🍖', hole: '🕳️', key: '🗝️', lock: '🔒', sword: '🗡️', shield: '🛡️', garlic: '🧄', church: '⛪', castle: '🏰',
};
export const NAMES: Record<Tile | Item, string> = {
  axe: 'axe', church: 'church',
  plain: 'empty', rock: 'trees', start: 'start', castle: 'castle', ham: 'ham bone', shovel: 'shovel', hole: 'hole', key: 'key', lock: 'lock', sword: 'sword', shield: 'shield', candle: 'candle', garlic: 'garlic', monster: 'monster', zombie: 'zombie', ghost: 'ghost', vampire: 'vampire',
};

export function Picture({ tile, monster }: { tile: Tile | Item; monster?: string }) {
  const drawn = tile === 'shovel' ? <Shovel /> : tile === 'axe' ? <Axe /> : tile === 'candle' ? <Candle /> : null;
  return <span class={`hj-pic${drawn ? ' is-drawn' : ''}`}>{drawn ?? (tile === 'monster' ? monster : EMOJI[tile as Tile])}</span>;
}

export function TileFace({ tile, monster, cut }: { tile: Tile; monster?: string; cut?: boolean }) {
  if (tile === 'plain' || tile === 'start') return null;
  if (cut) return <Stump />;
  if (tile === 'rock') return <span class="hj-tile is-rock" />;
  return (
    <span class={`hj-tile is-${isFoe(tile) ? 'monster' : tile}`}>
      <Picture tile={tile} monster={monster} />
      {tile === 'ham' && <b>+{FOOD}</b>}
    </span>
  );
}

/** How dark the grass of a tile is, from 0 to 100. It looks random but is always the same for a tile. */
const shadeOf = (i: number) => (Math.imul(i + 11, 2654435761) >>> 16) % 101;
/** Whether no trees stand on the eight tiles around a tile, where the grass turns yellow like wheat. The border doesn't count as trees. */
const isWheat = (tiles: Tile[], i: number) =>
  tiles.every((t, j) => t !== 'rock' || Math.max(Math.abs((i % SIZE) - (j % SIZE)), Math.abs(Math.floor(i / SIZE) - Math.floor(j / SIZE))) > 1);

const WEAPON_TILES: Tile[] = ['sword', 'shield', 'candle', 'garlic'];

const x = (i: number) => (i % SIZE) * 100 + 50;
const y = (i: number) => Math.floor(i / SIZE) * 100 + 50;

/** The board with his path so far. He stands at the end of it. */
export function Board({ journey, path, clues, traced, shine, pings, next, refused, cheer, onTap }: {
  journey: Pick<Journey, 'tiles' | 'monster' | 'fences'>; path: number[]; /** Pieces of the right path to draw under his own. */ clues?: number[][]; /** Only draws the line of his path over the map, with a ring where it ends. */ traced?: boolean; /** Rays under the weapons he hasn't picked up yet. */ shine?: boolean; /** Tiles whose items grow for a moment to catch his eye. */ pings?: number[]; next?: Set<number>; refused?: number; cheer?: { id: number; at: number; text: string } | null; onTap?: (i: number) => void;
}) {
  const { tiles, monster, fences } = journey;
  const at: number | undefined = path[path.length - 1], round = isRoundTrip(tiles);
  // The castle stays as it is, since he comes back to it.
  const been = new Set(traced ? [] : round ? path.slice(1).filter((i) => i !== path[0]) : path);
  /** Churches he can walk over once more. */
  const again = (i: number) => !traced && tiles[i] === 'church' && path.filter((p) => p === i).length === 1;
  /** The tile whose trees he cut down, which the forest grows without. */
  const cut = traced ? undefined : path.find((i) => tiles[i] === 'rock');
  const wooded = useMemo(() => (cut === undefined ? tiles : tiles.map((t, i): Tile => (i === cut ? 'plain' : t))), [tiles, cut]);
  const wheat = useMemo(() => tiles.map((_, i) => isWheat(tiles, i)), [tiles]);
  /** Where a trail begins: the start tile, or the edge of the castle that he left by. */
  const startOfTrail = (trail: number[]) => (trail.length < 2 || !round ? [x(trail[0]), y(trail[0])] : [(x(trail[0]) + x(trail[1])) / 2, (y(trail[0]) + y(trail[1])) / 2]);
  const [x0, y0] = startOfTrail(path);
  const line = (tiles: number[]) => tiles.map((i) => `${x(i)},${y(i)}`);
  const clueLine = (clue: number[]) => (tiles[clue[0]] === 'castle' ? [startOfTrail(clue).join(), ...line(clue.slice(1))] : line(clue)).join(' ');
  const hinted = new Set(clues?.flat());
  return (
    <div class={`hj-board${traced ? ' traced' : ''}`}>
      {tiles.map((tile, i) => {
        const open = next?.has(i);
        const label = `Row ${Math.floor(i / SIZE) + 1}, column ${(i % SIZE) + 1}: ${i === at && !traced ? 'the knight' : NAMES[tile]}${hinted.has(i) && tile !== 'castle' ? ', part of a clue' : ''}${
          i !== at && been.has(i) && !open ? ', visited, tap to go back here' : open ? ', can enter' : ''}`;
        return (
          <div key={i} style={tile === 'rock' ? { '--hj-down': `${Math.floor(i / SIZE) * 14}%` } : { '--hj-shade': `${shadeOf(i)}%` }} class={`hj-cell${wheat[i] ? ' wheat' : ''}${i === at ? ' here' : ''}${pings?.includes(i) ? ' ping' : ''}${again(i) ? ' once' : been.has(i) ? ' been' : ''}${open ? ' open' : ''}${i === refused ? ' refused' : ''}`}>
            <TileFace tile={tile} monster={monster} cut={i === cut} />
            {shine && WEAPON_TILES.includes(tile) && !been.has(i) && <span class="hj-shine" style={{ '--hj-late': `${-(i % 7) * 0.45}s` }}><i /></span>}
            {onTap && <button type="button" data-cell={i} aria-label={label} onClick={() => onTap(i)} />}
          </div>
        );
      })}
      <Forest tiles={wooded} />
      {fences && <Fences fences={fences} />}
      {!!clues?.length && (
        <svg class="hj-clues" viewBox={`0 0 ${SIZE * 100} ${SIZE * 100}`} aria-hidden="true">
          {clues.map((clue) => <g key={clue[0]}><polyline class="edge" points={clueLine(clue)} /><polyline points={clueLine(clue)} /></g>)}
        </svg>
      )}
      <svg class="hj-trail" viewBox={`0 0 ${SIZE * 100} ${SIZE * 100}`} aria-hidden="true">
        {at !== undefined && <circle cx={x0} cy={y0} r="13" />}
        {at !== undefined && <polyline points={[`${x0},${y0}`, ...line(path.slice(1))].join(' ')} />}
        {traced && at !== undefined && <circle class="end" cx={x(at)} cy={y(at)} r="20" />}
      </svg>
      {at !== undefined && !traced && (
        <div class="hj-knight" style={{ left: `${((at % SIZE) * 100) / SIZE}%`, top: `${(Math.floor(at / SIZE) * 100) / SIZE}%` }}>
          <KnightFigure />
        </div>
      )}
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
