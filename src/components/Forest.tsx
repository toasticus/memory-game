import { useMemo } from 'preact/hooks';
import { TILE, growForest, type Tree } from '../logic/forest';
import { SIZE, type Tile } from '../logic/journey';

const EVERGREEN = ['#2C5B4B', '#356854', '#3F745B'], LEAFY = ['#5F8A3E', '#6F9A45', '#82A84E'];
const pick = (colors: string[], tone: number) => colors[Math.min(colors.length - 1, Math.floor(tone * colors.length))];

/** Both kinds are drawn 100 high and wide, with the trunk's foot at the origin. */
function TreeShape({ x, y, width, height, leafy, tone }: Tree) {
  return (
    <g transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${(width / 100).toFixed(3)} ${(height / 100).toFixed(3)})`}>
      {leafy ? (
        <>
          <path d="M-7 0L-5 -40H5L7 0Z" fill="#7A5A3C" stroke="#4B3826" />
          <path d="M-26 -24C-46 -22 -54 -44 -42 -56C-50 -76 -28 -92 -14 -86C-4 -102 22 -100 27 -84C45 -82 52 -62 43 -50C52 -34 36 -20 21 -25C10 -15 -14 -15 -26 -24Z" fill={pick(LEAFY, tone)} stroke="#34522A" />
          <path d="M-31 -56C-36 -70 -22 -80 -11 -75C-4 -86 10 -86 15 -78C2 -76 -2 -68 -5 -62C-16 -66 -26 -64 -31 -56Z" fill="#FFF9DC" fill-opacity=".24" stroke="none" />
        </>
      ) : (
        <>
          <path d="M-6 0V-16H6V0Z" fill="#6B4F38" stroke="#3B2C20" />
          <path d="M0 -100L23 -66H14L36 -39H24L48 -11C20 -5 -20 -5 -48 -11L-24 -39H-36L-14 -66H-23Z" fill={pick(EVERGREEN, tone)} stroke="#1B3A30" />
          <path d="M0 -94L-17 -69H-8L-29 -42H-17L-38 -15C-26 -12 -16 -11 -8 -11C-15 -30 -9 -62 0 -94Z" fill="#E9FFF0" fill-opacity=".16" stroke="none" />
        </>
      )}
    </g>
  );
}

/** The trees on all blocked tiles of a board. */
export function Forest({ tiles }: { tiles: Tile[] }) {
  return useMemo(() => (
    <svg class="hj-forest" viewBox={`0 0 ${SIZE * TILE} ${SIZE * TILE}`} aria-hidden="true">
      {growForest(tiles).map((tree, n) => <TreeShape key={n} {...tree} />)}
    </svg>
  ), [tiles]);
}

/** A small clump for the editor's palette. */
export function Clump() {
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <g class="hj-forest"><TreeShape x={64} y={60} width={40} height={54} leafy={false} tone={0.2} /><TreeShape x={30} y={76} width={42} height={62} leafy={false} tone={0.7} /><TreeShape x={66} y={95} width={46} height={56} leafy tone={0.6} /></g>
    </svg>
  );
}
