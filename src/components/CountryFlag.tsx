import type { ComponentChildren } from 'preact';
import type { RegionId } from '../model/types';

/** Points of a five-pointed star, tip up unless turned. */
const star = (cx: number, cy: number, r: number, turn = 0) => Array.from({ length: 10 }, (_, i) => {
  const a = (i * Math.PI) / 5 - Math.PI / 2 + turn;
  const q = i % 2 ? r * 0.382 : r;
  return `${(cx + q * Math.cos(a)).toFixed(2)},${(cy + q * Math.sin(a)).toFixed(2)}`;
}).join(' ');

/** Every flag is drawn at 60 x 40, so they share one shape. Fine detail is simplified to read at small sizes. */
const ART: Record<RegionId, ComponentChildren> = {
  usa: (
    <>
      <rect width="60" height="40" fill="#fff" />
      {Array.from({ length: 7 }, (_, i) => <rect y={(i * 80) / 13} width="60" height={40 / 13} fill="#B22234" />)}
      <rect width="27" height={(40 * 7) / 13} fill="#3C3B6E" />
      {Array.from({ length: 5 }, (_, row) => Array.from({ length: row % 2 ? 4 : 5 }, (_, col) => (
        <polygon points={star((row % 2 ? 6 : 3.5) + col * 5, 3 + row * 3.9, 1.7)} fill="#fff" />
      )))}
    </>
  ),
  philippines: (
    <>
      <rect width="60" height="20" fill="#0038A8" />
      <rect y="20" width="60" height="20" fill="#CE1126" />
      <polygon points="0,0 34.64,20 0,40" fill="#fff" />
      <circle cx="11.5" cy="20" r="3.6" fill="#FCD116" />
      {Array.from({ length: 8 }, (_, i) => <polygon points="10.4,15.6 11.5,12.4 12.6,15.6" fill="#FCD116" transform={`rotate(${i * 45} 11.5 20)`} />)}
      <polygon points={star(3.6, 6.4, 2.3)} fill="#FCD116" />
      <polygon points={star(3.6, 33.6, 2.3)} fill="#FCD116" />
      <polygon points={star(28.6, 20, 2.3, Math.PI / 2)} fill="#FCD116" />
    </>
  ),
  vietnam: (
    <>
      <rect width="60" height="40" fill="#DA251D" />
      <polygon points={star(30, 21, 12)} fill="#FFFF00" />
    </>
  ),
  france: (
    <>
      <rect width="60" height="40" fill="#fff" />
      <rect width="20" height="40" fill="#000091" />
      <rect x="40" width="20" height="40" fill="#E1000F" />
    </>
  ),
  egypt: (
    <>
      <rect width="60" height="40" fill="#fff" />
      <rect width="60" height="13.33" fill="#CE1126" />
      <rect y="26.67" width="60" height="13.33" fill="#000" />
      <path d="M30 14.3C31 14.3 31.7 15 31.6 15.9L31.2 16.7C32.6 16.5 34 15.9 35.2 15.2L34.7 22.6L32.6 20.6L32.2 23.2L33.8 25.4H26.2L27.8 23.2L27.4 20.6L25.3 22.6L24.8 15.2C26 15.9 27.4 16.5 28.8 16.7L28.6 16.1L27.7 15.7L28.7 15C29 14.5 29.5 14.3 30 14.3Z" fill="#C09300" />
      <rect x="28.9" y="18" width="2.2" height="3.6" fill="#fff" stroke="#C09300" stroke-width=".5" />
    </>
  ),
};

/**
 * A region's flag. Drawn rather than an emoji, because Windows shows flag emoji as two letters.
 * With `label` it's read out as that name; leave it off when the name is written beside it.
 */
export function CountryFlag({ region, width, label }: { region: RegionId; width: number; label?: string }) {
  return (
    <svg class="country-flag" viewBox="0 0 60 40" width={width} height={(width * 2) / 3}
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': 'true' })}>
      {ART[region]}
      <rect x=".5" y=".5" width="59" height="39" fill="none" stroke="var(--ink)" stroke-opacity=".45" />
    </svg>
  );
}
