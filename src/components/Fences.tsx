import { SIZE } from '../logic/journey';
import { endsOf, isUpright } from '../logic/journeyFences';

const DARK = '#4A2F16', LIGHT = '#C08A50', POST = '#A8743F';

function Post({ x, y, height }: { x: number; y: number; height: number }) {
  return <path d={`M${x - 6} ${y}V${y - height}L${x} ${y - height - 7}L${x + 6} ${y - height}V${y}Z`} fill={POST} stroke={DARK} stroke-width="3" stroke-linejoin="round" />;
}

/** One fence as long as a tile, 100 wide. It starts at 0, 0 and runs down when `upright`, seen from its end, or else to the right. */
function FenceShape({ upright }: { upright: boolean }) {
  return upright ? (
    <>
      <path d="M0 -4V96" stroke={DARK} stroke-width="10" />
      <path d="M0 -3V95" stroke={LIGHT} stroke-width="5" />
      {[14, 41, 68, 97].map((y) => <Post key={y} x={0} y={y} height={19} />)}
    </>
  ) : (
    <g transform="translate(0 13)">
      <path d="M2 -9H98M2 -22H98" stroke={DARK} stroke-width="10" />
      <path d="M3 -9H97M3 -22H97" stroke={LIGHT} stroke-width="5" />
      {[8, 36, 64, 92].map((x) => <Post key={x} x={x} y={0} height={29} />)}
    </g>
  );
}

/** The fences on the edges between the tiles of a board. */
export function Fences({ fences }: { fences: number[] }) {
  return (
    <svg class="hj-fences" viewBox={`0 0 ${SIZE * 100} ${SIZE * 100}`} aria-hidden="true">
      {fences.map((fence) => {
        const [[col, row]] = endsOf(fence);
        return <g key={fence} transform={`translate(${col * 100} ${row * 100})`}><FenceShape upright={isUpright(fence)} /></g>;
      })}
    </svg>
  );
}

/** A fence on its own, for the rules. */
export function FencePicture() {
  return <svg class="hj-fence-picture" viewBox="-4 -30 108 50" aria-hidden="true"><FenceShape upright={false} /></svg>;
}
