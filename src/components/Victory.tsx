import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { BURSTS } from '../logic/fanfare';
import * as sfx from '../logic/sfx';
import { Fireworks } from './Fireworks';

/** The letters come so long after the last firework bursts, when its sparks have almost gone out. */
const LETTERS_AFTER = 1.6;

/** The end of a map: it grows dark over the board, three fireworks go up with a fanfare, and then his time appears. */
export function Victory({ time, children }: { time: string; /** The board. */ children: ComponentChildren }) {
  const [still] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [over, setOver] = useState(still);
  /** Whether the letters are out of the way. Null until the switch is used. */
  const [map, setMap] = useState<boolean | null>(null);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    box.current!.scrollIntoView({ block: 'nearest' });
    const hush = sfx.fanfare();
    const later = setTimeout(() => setOver(true), (BURSTS[BURSTS.length - 1] + LETTERS_AFTER) * 1000);
    return () => { clearTimeout(later); hush(); };
  }, []);
  return (
    <div ref={box} class={`hj-show${over ? ' over' : ''}${map !== null ? ' switched' : ''}${map ? ' map' : ''}`}>
      {children}
      <div class="hj-dusk" />
      {!still && <Fireworks bursts={BURSTS} onBurst={sfx.bang} />}
      {over && <div class="hj-success">
        <b data-text="SUCCESS">SUCCESS</b>
        <span class="hj-time">Your time: {time}</span>
        <label><input type="checkbox" checked={map ?? false} onChange={(e) => setMap(e.currentTarget.checked)} />Show Map</label>
      </div>}
    </div>
  );
}
