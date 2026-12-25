import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { SIZE } from '../logic/journey';
import type { Lesson, Tip } from '../logic/journeyLessons';

/** The window before a tutorial. Only its button closes it. */
export function LessonWindow({ lesson: { title, about }, onStart }: { lesson: Lesson; onStart: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialog.current!.showModal(); }, []);
  const start = () => { dialog.current!.close(); onStart(); };
  return (
    <dialog ref={dialog} class="hj-feedback hj-lesson" aria-label={title} onCancel={(e) => e.preventDefault()}>
      <div class="deco">
        <h2>{title}</h2>
        <p>{about}</p>
        <button type="button" class="btn-ink" onClick={start}>Start walking</button>
      </div>
    </dialog>
  );
}

/** How far a caption can reach over the board's edges, in tiles, and how far apart the places are where it could go. */
const ABOVE = 1.4, BELOW = 1.6, STEP = 0.25;
interface Box { x: number; y: number; w: number; h: number }
const overlap = (a: Box, b: Box) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
/** The gap between two boxes. */
const gap = (a: Box, b: Box) => Math.hypot(Math.max(0, a.x - b.x - b.w, b.x - a.x - a.w), Math.max(0, a.y - b.y - b.h, b.y - a.y - a.h));

const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n));
/** The line from a caption to what it points at, between the places where they are nearest. */
function lineOf(b: Box, t: Box) {
  const x1 = clamp(t.x + t.w / 2, b.x + 0.25, b.x + b.w - 0.25), y1 = clamp(t.y + t.h / 2, b.y, b.y + b.h);
  return { x1, y1, x2: clamp(x1, t.x, t.x + t.w), y2: clamp(y1, t.y, t.y + t.h) };
}

/**
 * Where a caption covers the least that he needs to see, as near as it can be to what it points at. Everything is
 * measured in tiles. `worth` is how bad it is to cover each tile of the board.
 */
export function placeTip(size: { w: number; h: number }, target: Box, worth: number[]): { x: number; y: number } {
  let best = { x: 0, y: 0 }, least = Infinity;
  for (let y = -ABOVE; y + size.h <= SIZE + BELOW; y += STEP) for (let x = 0; x + size.w <= SIZE + 0.001; x += STEP) {
    const box = { x, y, ...size };
    let cost = overlap(box, target) * 1000 + Math.abs(gap(box, target) - 0.3) * 2;
    // Over the edge it hides the panels.
    cost += (Math.max(0, -y) + Math.max(0, y + size.h - SIZE)) * 6;
    worth.forEach((w, i) => { if (w) cost += w * overlap(box, { x: i % SIZE, y: Math.floor(i / SIZE), w: 1, h: 1 }); });
    const { x1, y1, x2, y2 } = lineOf(box, target);
    for (let n = 1; n < 24; n++) {
      const col = Math.floor(x1 + ((x2 - x1) * n) / 24), row = Math.floor(y1 + ((y2 - y1) * n) / 24);
      if (col >= 0 && col < SIZE && row >= 0 && row < SIZE && !overlap({ x: col, y: row, w: 1, h: 1 }, target)) cost += (worth[row * SIZE + col] * Math.hypot(x2 - x1, y2 - y1)) / 24 / 8;
    }
    if (cost < least) { least = cost; best = { x, y }; }
  }
  return best;
}

/** A caption with a line to what it is about. It lies over the board, but touches go through it. */
export function LessonTip({ tip, worth }: { tip: Tip; worth: number[] }) {
  const layer = useRef<HTMLDivElement>(null), bubble = useRef<HTMLParagraphElement>(null);
  const [at, setAt] = useState<{ target: Box; tile: number; box: Box } | null>(null);
  useLayoutEffect(() => {
    const measure = () => {
      const board = layer.current!.getBoundingClientRect(), tile = board.width / SIZE;
      const panel = typeof tip.at === 'number' ? null : document.querySelector(tip.at === 'axe' ? '[data-slot="axe"]' : '.hj-hunt')?.getBoundingClientRect();
      const target = typeof tip.at === 'number' ? { x: tip.at % SIZE, y: Math.floor(tip.at / SIZE), w: 1, h: 1 }
        : panel ? { x: (panel.x - board.x) / tile, y: (panel.y - board.y) / tile, w: panel.width / tile, h: panel.height / tile } : { x: 4, y: 4, w: 0, h: 0 };
      const size = { w: bubble.current!.offsetWidth / tile, h: bubble.current!.offsetHeight / tile };
      setAt({ target, tile, box: { ...placeTip(size, target, worth), ...size } });
    };
    measure();
    addEventListener('resize', measure);
    return () => removeEventListener('resize', measure);
  }, [tip]);
  const px = (n: number) => `${n * (at?.tile ?? 0)}px`;
  let line = null;
  if (at) {
    const ends = lineOf(at.box, at.target);
    line = <svg class="hj-tip-line" viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden="true"><line {...ends} /><circle cx={ends.x2} cy={ends.y2} r=".09" /></svg>;
  }
  return (
    <div ref={layer} class="hj-tips">
      {at && <span key={`ring ${tip.id} ${tip.at}`} class={`hj-tip-ring${tip.no ? ' no' : ''}`} style={{ left: px(at.target.x), top: px(at.target.y), width: px(at.target.w), height: px(at.target.h) }} />}
      {line}
      <p key={`${tip.id} ${tip.at}`} ref={bubble} class={`hj-tip${at ? ' placed' : ''}`} style={at ? { left: px(at.box.x), top: px(at.box.y) } : undefined}>{tip.text}</p>
    </div>
  );
}
